<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Services\TrainerInsights;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
}
