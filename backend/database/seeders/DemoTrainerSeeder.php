<?php

namespace Database\Seeders;

use App\Models\CheckIn;
use App\Models\Payment;
use App\Models\Routine;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use App\Models\WorkoutLog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Entrenadores de demo con sus clientes y datos de los últimos meses.
 * Las fechas son relativas a hoy, así la demo siempre parece "viva".
 * Se puede ejecutar varias veces: borra y regenera los datos de sus clientes.
 *
 * Acceso: marta@ / javier@ / laura@pulsefit.app con DEMO_TRAINER_PASSWORD (por defecto "demo1234").
 */
class DemoTrainerSeeder extends Seeder
{
    /**
     * Entrenadores de demo. Todos usan la contraseña DEMO_TRAINER_PASSWORD.
     * - Marta: estudio con 8 clientes y varios avisos (el caso completo).
     * - Javier: entrenador online con 4 clientes, para comprobar que no ve los de Marta.
     * - Laura: recién registrada, sin clientes, para ver la pantalla vacía.
     */
    private const TRAINERS = [
        'marta@pulsefit.app' => ['Marta Ruiz', [
            // nombre, email, modalidad, cuota (céntimos), días planificados (0 = lunes)
            ['Lucía Martín', 'lucia', 'Presencial', 12000, [0, 2, 4]],
            ['Pablo Sanz', 'pablo', 'Online', 7900, [1, 3]],
            ['Iván Torres', 'ivan', 'Híbrido', 9900, [0, 3, 5]],
            ['Carmen Ortega', 'carmen', 'Presencial', 12000, [1, 3]],
            ['Nerea Gil', 'nerea', 'Online', 7900, [0, 2, 4]],
            ['Daniel Ferrer', 'daniel', 'Online', 5900, [1, 3, 5]],
            ['Sara Llopis', 'sara', 'Híbrido', 9900, [0, 2, 4]],
            ['Jorge Navarro', 'jorge', 'Presencial', 12000, [1, 4]],
        ]],
        'javier@pulsefit.app' => ['Javier Soler', [
            ['Andrea Vidal', 'andrea', 'Online', 6900, [0, 2, 4]],
            ['Marcos Peña', 'marcos', 'Online', 6900, [1, 3, 5]],
            ['Elena Castro', 'elena', 'Online', 6900, [0, 3]],
            ['Rubén Molina', 'ruben', 'Online', 6900, [1, 4]],
        ]],
        'laura@pulsefit.app' => ['Laura Pérez', []],
    ];

    public function run(): void
    {
        $routineId = Routine::whereNull('user_id')->value('id');

        foreach (self::TRAINERS as $email => [$trainerName, $clients]) {
            $trainer = User::updateOrCreate(['email' => $email], [
                'name' => $trainerName,
                'password' => Hash::make(config('app.demo_trainer_password')),
                'role' => 'trainer',
            ]);

            foreach ($clients as [$name, $slug, $plan, $fee, $days]) {
                $client = User::updateOrCreate(['email' => "{$slug}@demo.pulsefit.app"], [
                    'name' => $name,
                    'password' => Hash::make(str()->random(32)), // los clientes demo no inician sesión
                    'role' => 'client',
                    'trainer_id' => $trainer->id,
                    'plan_label' => $plan,
                    'monthly_fee_cents' => $fee,
                ]);

                // Empezamos de cero con los datos de este cliente
                $client->checkIns()->delete();
                $client->workoutLogs()->delete();
                $client->weeklyPlanItems()->delete();
                Payment::where('client_id', $client->id)->delete();

                if ($routineId) {
                    foreach ($days as $day) {
                        WeeklyPlanItem::create(['user_id' => $client->id, 'routine_id' => $routineId, 'day_of_week' => $day]);
                    }
                }

                $this->payments($trainer, $client, $fee, $slug);
                $this->history($client, $days, $slug);
            }
        }
    }

    /** Cuotas de los últimos 6 meses pagadas, salvo los casos que queremos enseñar. */
    private function payments(User $trainer, User $client, int $fee, string $slug): void
    {
        // Meses que lleva cada cliente (así los ingresos crecen con el tiempo, como en un negocio real)
        $monthsAsClient = ['daniel' => 3, 'sara' => 2, 'jorge' => 1, 'ruben' => 0][$slug] ?? 5;
        for ($i = $monthsAsClient; $i >= 0; $i--) {
            $due = today()->startOfMonth()->subMonthsNoOverflow($i)->addDays(13); // día 14
            $paid = $due->copy()->addDays(rand(0, 3));
            $unpaid = $i === 0 && ($slug === 'ivan' || $due->isFuture());
            Payment::create([
                'trainer_id' => $trainer->id,
                'client_id' => $client->id,
                'amount_cents' => $fee,
                'due_on' => $due,
                'paid_at' => $unpaid || $paid->isFuture() ? null : $paid,
            ]);
        }
    }

    /** Entrenos y check-ins de las últimas semanas. */
    private function history(User $client, array $days, string $slug): void
    {
        $weight = ['lucia' => 66.8, 'pablo' => 86.0, 'ivan' => 74.9, 'carmen' => 61.0, 'nerea' => 71.2,
            'daniel' => 73.4, 'sara' => 57.6, 'jorge' => 80.5][$slug] ?? rand(580, 900) / 10;
        $trend = in_array($slug, ['ivan', 'sara']) ? 0.25 : -0.2; // ganar músculo vs. perder grasa

        for ($d = 28; $d >= 1; $d--) {
            $date = today()->subDays($d);
            $planned = in_array($date->dayOfWeekIso - 1, $days, true);
            $skip = ($slug === 'pablo' && $d < 7) || rand(1, 100) <= 12;
            if ($planned && !$skip) {
                $session = ['Pierna · Fuerza', 'Torso · Hipertrofia', 'Rodaje suave', 'Full body'][rand(0, 3)];
                WorkoutLog::create([
                    'user_id' => $client->id,
                    'routine_name' => $session,
                    'duration_minutes' => rand(40, 65),
                    'volume_kg' => $session === 'Rodaje suave' ? null : rand(55, 120) * 100, // correr no mueve kilos
                    'logged_at' => $date,
                ]);
            }
        }

        // Un check-in por semana (4 semanas). El último está sin revisar.
        for ($w = 3; $w >= 0; $w--) {
            $weight += $trend + rand(-2, 2) / 10;
            $checkIn = CheckIn::create([
                'client_id' => $client->id,
                'weight' => round($weight, 1),
                'sleep' => 7, 'energy' => 7, 'soreness' => 3,
                'note' => null,
                'reviewed_at' => $w > 0 ? now()->subDays($w * 7 - 1) : null,
            ]);
            $checkIn->forceFill(['created_at' => now()->subDays($w * 7 + 1)])->save();
        }

        // Casos concretos que el entrenador debería ver en "Hoy"
        $latest = $client->checkIns()->latest('created_at')->first();
        match ($slug) {
            'carmen' => $latest->update(['soreness' => 8, 'note' => 'Me molesta la rodilla derecha al bajar en sentadilla.']),
            'nerea' => $latest->forceFill(['sleep' => 4, 'energy' => 4, 'soreness' => 5, 'created_at' => now()->subHours(3),
                'note' => 'Semana de turnos de noche, he dormido 5 horas.'])->save(),
            'lucia' => $latest->update(['sleep' => 9, 'energy' => 9, 'soreness' => 2, 'note' => 'Me noto más fuerte en pierna.']),
            'sara' => $latest->update(['note' => 'Feliz con el torso, el remo me sigue costando.']),
            default => null,
        };
    }
}
