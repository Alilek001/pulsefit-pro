<?php

namespace Database\Seeders;

use App\Models\CheckIn;
use App\Models\Exercise;
use App\Models\Message;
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

    /**
     * Programas de cada entrenador: nombre, objetivo, ejercicios [nombre, series, repeticiones, nota]
     * y los clientes (slug) que lo siguen en sus días planificados.
     */
    private const PROGRAMS = [
        'marta@pulsefit.app' => [
            ['Fuerza base', 'Fuerza', [['Sentadillas', 5, 5, 'Descanso 3 min'], ['Press de Banca', 5, 5, null], ['Dominadas', 4, 6, 'Con lastre si pasa de 8'], ['Plancha', 3, 40, 'Segundos']],
                ['lucia', 'carmen', 'jorge']],
            ['Hipertrofia torso-pierna', 'Ganar músculo', [['Press de Banca', 4, 10, null], ['Prensa de Piernas', 4, 12, null], ['Press Militar', 3, 10, null], ['Curl de Bíceps', 3, 12, null], ['Elevaciones Laterales', 3, 15, 'Controlando la bajada']],
                ['ivan', 'sara']],
            ['Recomposición online', 'Perder grasa', [['Sentadillas', 3, 15, null], ['Dominadas', 3, 8, 'Con goma si hace falta'], ['Cuerda de Saltar', 5, 1, 'Series de 1 minuto'], ['Crunch Abdominal', 3, 20, null]],
                ['pablo', 'nerea', 'daniel']],
        ],
        'javier@pulsefit.app' => [
            ['Online 3 días', 'Salud general', [['Sentadillas', 3, 12, null], ['Press de Banca', 3, 10, null], ['Carrera Continua', 1, 30, 'Minutos a ritmo suave']],
                ['andrea', 'marcos', 'elena', 'ruben']],
        ],
    ];

    /** Conversaciones de ejemplo: [slug, [quién escribe ('c' cliente / 't' entrenador), texto, horas atrás]] */
    private const MESSAGES = [
        'carmen' => [['c', 'Me molesta la rodilla derecha al bajar en sentadilla, ¿hago la sesión igual?', 20], ['t', 'Hoy cambia la sentadilla por prensa con poco rango y me cuentas cómo va.', 18], ['c', 'Vale, con la prensa no me ha dolido 👍', 2]],
        'lucia' => [['t', '¡Buen check-in, Lucía! Esta semana subimos 2,5 kg en sentadilla.', 30], ['c', '¡Genial! Gracias Marta', 29]],
        'pablo' => [['t', 'Hola Pablo, llevo unos días sin verte entrenar. ¿Todo bien?', 50]],
        'nerea' => [['c', 'Esta semana tengo turnos de noche, igual no llego a las tres sesiones.', 6]],
    ];

    public function run(): void
    {
        foreach (self::TRAINERS as $email => [$trainerName, $clients]) {
            $trainer = User::updateOrCreate(['email' => $email], [
                'name' => $trainerName,
                'password' => Hash::make(config('app.demo_trainer_password')),
                'role' => 'trainer',
            ]);
            Routine::where('user_id', $trainer->id)->delete(); // sus programas se vuelven a crear abajo
            Message::where('trainer_id', $trainer->id)->delete();
            $programFor = $this->programs($trainer, self::PROGRAMS[$email] ?? []);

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

                if (isset($programFor[$slug])) {
                    foreach ($days as $day) {
                        WeeklyPlanItem::create(['user_id' => $client->id, 'routine_id' => $programFor[$slug], 'day_of_week' => $day]);
                    }
                }
                $this->messages($trainer, $client, self::MESSAGES[$slug] ?? []);

                $this->payments($trainer, $client, $fee, $slug);
                $this->history($client, $days, $slug);
            }
        }
    }

    /** Crea los programas y devuelve [slug del cliente => id del programa]. */
    private function programs(User $trainer, array $programs): array
    {
        $map = [];
        foreach ($programs as [$name, $goal, $exercises, $slugs]) {
            $program = Routine::create(['user_id' => $trainer->id, 'name' => $name, 'goal' => $goal, 'tier' => 'basic', 'training_days' => '0']);
            foreach ($exercises as [$exercise, $sets, $reps, $notes]) {
                $id = Exercise::where('name', $exercise)->value('id');
                if ($id) {
                    $program->exercises()->attach($id, ['sets' => $sets, 'reps' => $reps, 'notes' => $notes]);
                }
            }
            foreach ($slugs as $slug) {
                $map[$slug] = $program->id;
            }
        }

        return $map;
    }

    private function messages(User $trainer, User $client, array $thread): void
    {
        foreach ($thread as [$who, $body, $hoursAgo]) {
            $message = Message::create([
                'trainer_id' => $trainer->id, 'client_id' => $client->id,
                'sender_id' => $who === 't' ? $trainer->id : $client->id, 'body' => $body,
                // Lo que escribió el cliente hace más de un día ya está leído
                'read_at' => $who === 'c' && $hoursAgo > 24 ? now()->subHours($hoursAgo - 1) : null,
            ]);
            $message->forceFill(['created_at' => now()->subHours($hoursAgo)])->save();
        }
    }

    /** Cuotas de los últimos 6 meses pagadas, salvo los casos que queremos enseñar. */
    private function payments(User $trainer, User $client, int $fee, string $slug): void
    {
        // Meses que lleva cada cliente (así los ingresos crecen con el tiempo, como en un negocio real)
        $monthsAsClient = ['daniel' => 3, 'sara' => 2, 'jorge' => 1, 'ruben' => 0][$slug] ?? 5;
        for ($i = $monthsAsClient; $i >= 0; $i--) {
            $due = today()->startOfMonth()->subMonthsNoOverflow($i); // se cobran el día 1
            $paid = $due->copy()->addDays(rand(0, 3));
            $unpaid = $i === 0 && ($slug === 'ivan' || $due->isFuture());
            Payment::create([
                'trainer_id' => $trainer->id,
                'client_id' => $client->id,
                'amount_cents' => $fee,
                'due_on' => $due,
                'paid_at' => $unpaid ? null : ($paid->isFuture() ? now()->subHour() : $paid),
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
            // Los clientes que ilustran un aviso concreto no faltan al azar, para que cada aviso salga siempre
            $steady = in_array($slug, ['ivan', 'carmen', 'nerea', 'lucia'], true);
            $skip = ($slug === 'pablo' && $d < 7) || (!$steady && rand(1, 100) <= 12);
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
