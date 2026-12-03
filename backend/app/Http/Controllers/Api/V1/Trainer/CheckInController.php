<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Models\CheckIn;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CheckInController extends Controller
{
    /** GET /api/v1/trainer/check-ins?status=pending|reviewed|all — check-ins de los clientes (últimos 60 días). */
    public function index(Request $request): JsonResponse
    {
        $status = $request->validate(['status' => ['nullable', Rule::in(['pending', 'reviewed', 'all'])]])['status'] ?? 'pending';
        $clientIds = $request->user()->clients()->pluck('id');

        $all = CheckIn::with('client:id,name')
            ->whereIn('client_id', $clientIds)
            ->where('created_at', '>=', now()->subDays(60))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->get();

        $rows = $all
            ->filter(fn (CheckIn $c) => match ($status) {
                'pending' => $c->reviewed_at === null,
                'reviewed' => $c->reviewed_at !== null,
                default => true,
            })
            ->map(function (CheckIn $c) use ($all) {
                // Peso del check-in anterior de ese mismo cliente, para enseñar la diferencia
                $previous = $all->first(fn (CheckIn $o) => $o->client_id === $c->client_id
                    && $o->created_at->lt($c->created_at) && $o->weight !== null);

                return [
                    'id' => $c->id,
                    'clientId' => $c->client_id,
                    'name' => $c->client->name,
                    'createdAt' => $c->created_at->toIso8601String(),
                    'weight' => $c->weight,
                    'weightDelta' => $c->weight !== null && $previous ? round($c->weight - $previous->weight, 1) : null,
                    'sleep' => $c->sleep,
                    'energy' => $c->energy,
                    'soreness' => $c->soreness,
                    'readiness' => $c->readiness(),
                    'note' => $c->note,
                    'reviewedAt' => $c->reviewed_at?->toIso8601String(),
                ];
            })
            ->values();

        return response()->json(['data' => $rows]);
    }

    /** POST /api/v1/trainer/check-ins/{id}/review — marca el check-in como revisado. */
    public function review(Request $request, int $checkIn): JsonResponse
    {
        $model = CheckIn::whereKey($checkIn)
            ->whereIn('client_id', $request->user()->clients()->select('id'))
            ->firstOrFail();

        $model->update(['reviewed_at' => $model->reviewed_at ?? now()]);

        return response()->json(['data' => ['id' => $model->id, 'reviewedAt' => $model->reviewed_at->toIso8601String()]]);
    }
}
