<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\TrainerInsights;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ClientController extends Controller
{
    /** GET /api/v1/trainer/clients?search=… — clientes del entrenador autenticado con su estado. */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate(['search' => ['nullable', 'string', 'max:100']]);

        return response()->json([
            'data' => (new TrainerInsights($request->user()))->clients($validated['search'] ?? null),
        ]);
    }

    /**
     * POST /api/v1/trainer/clients — da de alta un cliente nuevo.
     * Se crea con una contraseña aleatoria que nadie conoce: el cliente entrará cuando
     * reciba la invitación de la app de clientes (no se envían contraseñas por correo).
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email:rfc', 'max:150', Rule::unique('users', 'email')],
            'plan_label' => ['nullable', Rule::in(['Online', 'Presencial', 'Híbrido'])],
            'monthly_fee_cents' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ]);

        $client = User::create([
            ...$data,
            'email' => Str::lower($data['email']),
            'password' => Hash::make(Str::random(40)),
            'role' => Role::Client->value,
            'trainer_id' => $request->user()->id,
        ]);

        return response()->json(['data' => [
            'id' => $client->id,
            'name' => $client->name,
            'email' => $client->email,
            'planLabel' => $client->plan_label,
            'monthlyFeeCents' => $client->monthly_fee_cents,
        ]], 201);
    }
}
