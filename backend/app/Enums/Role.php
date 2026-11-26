<?php

namespace App\Enums;

/**
 * Roles de la plataforma.
 * - user / premium: cuentas de la app original (PulseFit TFG), se mantienen por compatibilidad.
 * - trainer: entrenador personal; es quien paga y gestiona a sus clientes.
 * - client: cliente de un entrenador (users.trainer_id apunta a él).
 * - admin: administración de la plataforma.
 */
enum Role: string
{
    case User = 'user';
    case Premium = 'premium';
    case Trainer = 'trainer';
    case Client = 'client';
    case Admin = 'admin';
}
