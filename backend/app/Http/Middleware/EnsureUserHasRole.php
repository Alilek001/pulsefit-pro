<?php

namespace App\Http\Middleware;

use App\Enums\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Uso en rutas: ->middleware('role:trainer') o 'role:trainer,admin'. */
class EnsureUserHasRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        $allowed = array_map(fn (string $r) => Role::from($r), $roles);

        if (!$user || !$user->hasRole(...$allowed)) {
            return response()->json(['message' => 'No tienes permiso para acceder a esta sección.'], 403);
        }

        return $next($request);
    }
}
