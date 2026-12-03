<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\Routine;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Programas de entrenamiento del entrenador (tabla routines con user_id = entrenador)
 * y su asignación a clientes por días de la semana (tabla weekly_plan_items).
 */
class ProgramController extends Controller
{
    use OwnsClients;

    /** GET /api/v1/trainer/exercises — catálogo de ejercicios para montar programas. */
    public function exercises(): JsonResponse
    {
        return response()->json(['data' => Exercise::orderBy('muscle_group')->orderBy('name')
            ->get(['id', 'name', 'muscle_group'])
            ->map(fn (Exercise $e) => ['id' => $e->id, 'name' => $e->name, 'muscleGroup' => $e->muscle_group])]);
    }

    /** GET /api/v1/trainer/programs */
    public function index(Request $request): JsonResponse
    {
        $programs = Routine::where('user_id', $request->user()->id)
            ->with(['exercises', 'planItems'])
            ->orderBy('name')
            ->get();
        $names = $request->user()->clients()->pluck('name', 'id');

        return response()->json(['data' => $programs->map(fn (Routine $r) => $this->present($r, $names))]);
    }

    /** POST /api/v1/trainer/programs */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $program = DB::transaction(function () use ($data, $request) {
            $program = Routine::create([
                'user_id' => $request->user()->id,
                'name' => $data['name'],
                'goal' => $data['goal'] ?? null,
                'description' => $data['description'] ?? null,
                'tier' => 'basic',
                'training_days' => '0',
            ]);
            $this->syncExercises($program, $data['exercises']);

            return $program;
        });

        return response()->json(['data' => $this->present($program->load(['exercises', 'planItems']), collect())], 201);
    }

    /** PUT /api/v1/trainer/programs/{id} */
    public function update(Request $request, int $program): JsonResponse
    {
        $model = $this->owned($request->user(), $program);
        $data = $this->validated($request);

        DB::transaction(function () use ($model, $data) {
            $model->update(['name' => $data['name'], 'goal' => $data['goal'] ?? null, 'description' => $data['description'] ?? null]);
            $this->syncExercises($model, $data['exercises']);
        });

        $names = $request->user()->clients()->pluck('name', 'id');

        return response()->json(['data' => $this->present($model->fresh(['exercises', 'planItems']), $names)]);
    }

    /** DELETE /api/v1/trainer/programs/{id} — también quita el programa de la semana de sus clientes. */
    public function destroy(Request $request, int $program): JsonResponse
    {
        $this->owned($request->user(), $program)->delete();

        return response()->json(null, 204);
    }

    /**
     * PUT /api/v1/trainer/programs/{id}/assignment — qué días hace este programa un cliente.
     * days = [] lo quita. Si ese día el cliente tenía otro programa, se sustituye (un programa por día).
     */
    public function assign(Request $request, int $program): JsonResponse
    {
        $model = $this->owned($request->user(), $program);
        $data = $request->validate([
            'client_id' => ['required', 'integer'],
            'days' => ['present', 'array', 'max:7'],
            'days.*' => ['integer', 'between:0,6', 'distinct'],
        ]);
        $client = $this->ownedClient($request->user(), $data['client_id']);

        DB::transaction(function () use ($model, $client, $data) {
            WeeklyPlanItem::where('user_id', $client->id)
                ->where(fn ($q) => $q->where('routine_id', $model->id)->orWhereIn('day_of_week', $data['days']))
                ->delete();
            foreach ($data['days'] as $day) {
                WeeklyPlanItem::create(['user_id' => $client->id, 'routine_id' => $model->id, 'day_of_week' => $day]);
            }
        });

        $names = $request->user()->clients()->pluck('name', 'id');

        return response()->json(['data' => $this->present($model->fresh(['exercises', 'planItems']), $names)]);
    }

    private function owned(User $trainer, int $id): Routine
    {
        return Routine::where('user_id', $trainer->id)->whereKey($id)->firstOrFail();
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'goal' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:1000'],
            'exercises' => ['required', 'array', 'min:1', 'max:20'],
            'exercises.*.exercise_id' => ['required', 'integer', Rule::exists('exercises', 'id')],
            'exercises.*.sets' => ['required', 'integer', 'between:1,10'],
            'exercises.*.reps' => ['required', 'integer', 'between:1,50'],
            'exercises.*.notes' => ['nullable', 'string', 'max:120'],
        ]);
    }

    private function syncExercises(Routine $program, array $exercises): void
    {
        $program->exercises()->detach();
        foreach ($exercises as $e) {
            $program->exercises()->attach($e['exercise_id'], [
                'sets' => $e['sets'], 'reps' => $e['reps'], 'notes' => $e['notes'] ?? null,
            ]);
        }
    }

    private function present(Routine $r, $clientNames): array
    {
        return [
            'id' => $r->id,
            'name' => $r->name,
            'goal' => $r->goal,
            'description' => $r->description,
            'exercises' => $r->exercises->map(fn (Exercise $e) => [
                'exerciseId' => $e->id,
                'name' => $e->name,
                'muscleGroup' => $e->muscle_group,
                'sets' => $e->pivot->sets,
                'reps' => $e->pivot->reps,
                'notes' => $e->pivot->notes,
            ])->values(),
            // Clientes que lo tienen asignado y en qué días
            'assignments' => $r->planItems
                ->filter(fn (WeeklyPlanItem $i) => isset($clientNames[$i->user_id]))
                ->groupBy('user_id')
                ->map(fn ($items, $clientId) => [
                    'clientId' => (int) $clientId,
                    'name' => $clientNames[$clientId],
                    'days' => $items->pluck('day_of_week')->map(fn ($d) => (int) $d)->sort()->values(),
                ])
                ->values(),
        ];
    }
}
