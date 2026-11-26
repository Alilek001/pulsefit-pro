<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Services\TrainerInsights;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TodayController extends Controller
{
    /** GET /api/v1/trainer/today — datos de la pantalla "Hoy" del entrenador autenticado. */
    public function __invoke(Request $request): JsonResponse
    {
        return response()->json((new TrainerInsights($request->user()))->today());
    }
}
