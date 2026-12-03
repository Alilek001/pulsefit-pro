<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Models\User;

/**
 * Busca un cliente SOLO entre los del entrenador autenticado.
 * Si el cliente es de otro entrenador responde 404 (no 403): así no se revela que ese id existe.
 */
trait OwnsClients
{
    protected function ownedClient(User $trainer, int|string $clientId): User
    {
        return $trainer->clients()->whereKey($clientId)->firstOrFail();
    }
}
