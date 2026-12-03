<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\RoutineController;
use App\Http\Controllers\RecipeController;
use App\Http\Controllers\FoodLogController;
use App\Http\Controllers\UpgradeController;
use App\Http\Controllers\WorkoutLogController;
use App\Http\Controllers\AdminController;
use App\Models\Exercise;

Route::middleware(['auth:sanctum'])->group(function () {
    Route::get('/user', fn(Request $r) => $r->user());

    // Dashboard & Profile
    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::post('/progress', [DashboardController::class, 'addProgress']);
    Route::post('/profile', [DashboardController::class, 'updateProfile']);

    // Routines (crear y borrar rutinas globales es solo para admin)
    Route::get('/routines', [RoutineController::class, 'index']);
    Route::middleware('admin')->group(function () {
        Route::post('/routines', [RoutineController::class, 'store']);
        Route::delete('/routines/{id}', [RoutineController::class, 'destroy']);
    });

    // Weekly plan
    Route::get('/weekly-plan', [RoutineController::class, 'getWeeklyPlan']);
    Route::post('/weekly-plan', [RoutineController::class, 'setWeeklyPlanDay']);
    Route::delete('/weekly-plan/{day}', [RoutineController::class, 'removeWeeklyPlanDay']);

    // Recipes
    Route::get('/recipes', [RecipeController::class, 'index']);
    Route::post('/recipes', [RecipeController::class, 'store']);
    Route::put('/recipes/{id}', [RecipeController::class, 'update']);

    // Food log
    Route::get('/food-log', [FoodLogController::class, 'index']);
    Route::post('/food-log', [FoodLogController::class, 'store']);
    Route::delete('/food-log/{id}', [FoodLogController::class, 'destroy']);

    // Workout log
    Route::get('/workout-logs', [WorkoutLogController::class, 'index']);
    Route::post('/workout-logs', [WorkoutLogController::class, 'store']);

    // Upgrade to Elite
    Route::post('/upgrade/request', [UpgradeController::class, 'request']);
    Route::get('/upgrade/status', [UpgradeController::class, 'myStatus']);

    // Admin
    Route::prefix('admin')->middleware('admin')->group(function () {
        Route::get('/stats', [AdminController::class, 'stats']);
        Route::post('/users/{id}/role', [AdminController::class, 'updateUserRole']);
        Route::get('/upgrade-requests', [UpgradeController::class, 'list']);
        Route::post('/upgrade-requests/{id}/approve', [UpgradeController::class, 'approve']);
        Route::post('/upgrade-requests/{id}/reject', [UpgradeController::class, 'reject']);
        Route::get('/exercises', fn () => response()->json(Exercise::orderBy('name')->get()));
    });
});

require __DIR__.'/auth.php';

/*
| API v1 · Entrenador
| Todo lo que hay aquí trabaja solo con los clientes del entrenador autenticado.
*/
Route::prefix('v1/trainer')
    ->middleware(['auth:sanctum', 'role:trainer', 'throttle:120,1'])
    ->group(function () {
        Route::get('/today', \App\Http\Controllers\Api\V1\Trainer\TodayController::class);

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\ClientController::class)->group(function () {
            Route::get('/clients', 'index');
            Route::post('/clients', 'store');
        });

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\CheckInController::class)->group(function () {
            Route::get('/check-ins', 'index');
            Route::post('/check-ins/{checkIn}/review', 'review')->whereNumber('checkIn');
        });

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\ProgramController::class)->group(function () {
            Route::get('/exercises', 'exercises');
            Route::get('/programs', 'index');
            Route::post('/programs', 'store');
            Route::put('/programs/{program}', 'update')->whereNumber('program');
            Route::delete('/programs/{program}', 'destroy')->whereNumber('program');
            Route::put('/programs/{program}/assignment', 'assign')->whereNumber('program');
        });

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\MessageController::class)->group(function () {
            Route::get('/conversations', 'index');
            Route::get('/conversations/{client}', 'show')->whereNumber('client');
            Route::post('/conversations/{client}', 'store')->whereNumber('client')->middleware('throttle:30,1,messages');
        });

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\PaymentController::class)->group(function () {
            Route::get('/payments', 'index');
            Route::post('/payments/generate', 'generate');
            Route::post('/payments/{payment}/paid', 'markPaid')->whereNumber('payment');
            Route::delete('/payments/{payment}/paid', 'markUnpaid')->whereNumber('payment');
        });

        Route::controller(\App\Http\Controllers\Api\V1\Trainer\SettingsController::class)->group(function () {
            Route::put('/settings/profile', 'profile');
            Route::put('/settings/password', 'password')->middleware('throttle:6,1,password');
        });
    });
