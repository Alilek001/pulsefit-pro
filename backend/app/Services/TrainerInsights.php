<?php

namespace App\Services;

use App\Models\CheckIn;
use App\Models\Payment;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use App\Models\WorkoutLog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Datos de las pantallas del entrenador: "Hoy" (today) y "Clientes" (clients).
 *
 * Todo se calcula SOLO con los clientes de ese entrenador (users.trainer_id = $trainer->id):
 * un entrenador nunca puede ver datos de clientes de otro.
 * Las dos pantallas usan las mismas reglas de avisos (alertFor), así nunca se contradicen.
 */
class TrainerInsights
{
    /** Días sin entrenar a partir de los cuales avisamos al entrenador. */
    public const INACTIVE_DAYS = 5;

    /** Agujetas/molestias (0–10) a partir de las que se considera posible lesión. */
    public const SORENESS_ALERT = 7;

    /** Preparación por debajo de la cual se sugiere bajar la carga. */
    public const LOW_READINESS = 50;

    private Carbon $today;

    /** @var Collection<int, User> */
    private Collection $clients;

    public function __construct(private readonly User $trainer, ?Carbon $today = null)
    {
        $this->today = ($today ?? now())->copy()->startOfDay();
        $this->clients = $trainer->clients()->orderBy('name')->get()->keyBy('id');
    }

    private Collection $plans;
    private Collection $logs;
    private Collection $checkIns;
    private Collection $payments;
    private bool $loaded = false;

    /** Carga en 4 consultas todo lo necesario (sin una consulta por cliente). */
    private function load(): void
    {
        if ($this->loaded) {
            return;
        }
        $ids = $this->clients->keys();

        $this->plans = WeeklyPlanItem::whereIn('user_id', $ids)->get()->groupBy('user_id');
        $this->logs = WorkoutLog::whereIn('user_id', $ids)
            ->where('logged_at', '>=', $this->today->copy()->subDays(30))
            ->orderByDesc('logged_at')->orderByDesc('id')
            ->get();
        $this->checkIns = CheckIn::whereIn('client_id', $ids)
            ->where('created_at', '>=', $this->today->copy()->subDays(30))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->get();
        $this->payments = Payment::where('trainer_id', $this->trainer->id)
            ->where(fn ($q) => $q
                ->where('due_on', '>=', $this->today->copy()->subMonths(5)->startOfMonth())
                ->orWhereNull('paid_at'))
            ->get();
        $this->loaded = true;
    }

    /** Pantalla "Hoy". */
    public function today(): array
    {
        $this->load();

        return [
            'summary' => $this->summary($this->plans, $this->logs, $this->checkIns),
            'attention' => $this->attention(),
            'income' => $this->income($this->payments),
            'checkins' => $this->recentCheckIns($this->checkIns),
            'activity' => $this->activity($this->logs),
        ];
    }

    /**
     * Pantalla "Clientes": todos los clientes con su estado, para buscar y filtrar.
     * $search filtra por nombre o email (sin distinguir mayúsculas).
     */
    public function clients(?string $search = null): array
    {
        $this->load();
        $needle = $search !== null ? mb_strtolower(trim($search)) : '';
        $from = $this->today->copy()->subDays(28);

        return $this->clients
            ->filter(fn (User $c) => $needle === ''
                || str_contains(mb_strtolower($c->name), $needle)
                || str_contains(mb_strtolower($c->email), $needle))
            ->map(function (User $c) use ($from) {
                $alert = $this->alertFor($c);
                $lastLog = $this->logs->firstWhere('user_id', $c->id);
                $recentLogs = $this->logs->where('user_id', $c->id)->filter(fn (WorkoutLog $l) => $l->logged_at->gte($from));
                $planned = ($this->plans[$c->id] ?? collect())->count() * 4; // sesiones planificadas en 4 semanas
                $weights = $this->checkIns->where('client_id', $c->id)->whereNotNull('weight')->values();
                $myPayments = $this->payments->where('client_id', $c->id);

                return [
                    'id' => $c->id,
                    'name' => $c->name,
                    'email' => $c->email,
                    'planLabel' => $c->plan_label,
                    'monthlyFeeCents' => $c->monthly_fee_cents,
                    'state' => $alert['state'] ?? 'ok',
                    'alert' => $alert['kind'] ?? null,
                    'readiness' => $alert['readiness'] ?? $this->readinessOf($c),
                    'lastWorkoutOn' => $lastLog?->logged_at->toDateString(),
                    'sessionsLast4Weeks' => $recentLogs->count(),
                    'compliance' => $planned > 0 ? (int) min(100, round($recentLogs->count() / $planned * 100)) : null,
                    // Pesos ordenados del más reciente al más antiguo: último menos primero
                    'weightChange' => $weights->count() >= 2 ? round($weights->first()->weight - $weights->last()->weight, 1) : null,
                    'payment' => match (true) {
                        $myPayments->contains(fn (Payment $p) => $p->isOverdue()) => 'overdue',
                        $myPayments->contains(fn (Payment $p) => $p->paid_at === null) => 'pending',
                        default => 'paid',
                    },
                ];
            })
            ->values()
            ->all();
    }

    private function readinessOf(User $client): ?int
    {
        $latest = $this->checkIns->firstWhere('client_id', $client->id);

        return $latest && $latest->created_at->gte($this->today->copy()->subDays(2)) ? $latest->readiness() : null;
    }

    /**
     * El aviso más urgente de un cliente, o null si todo está en orden.
     * Prioridad: 0 inactivo · 1 cuota vencida · 2 posible lesión · 3 preparación baja.
     */
    private function alertFor(User $client): ?array
    {
        $latest = $this->checkIns->firstWhere('client_id', $client->id);
        $readiness = $this->readinessOf($client);
        $base = ['clientId' => $client->id, 'name' => $client->name, 'readiness' => $readiness];

        $lastLog = $this->logs->firstWhere('user_id', $client->id);
        $hasPlan = isset($this->plans[$client->id]);
        $daysInactive = $lastLog ? (int) $lastLog->logged_at->diffInDays($this->today) : null;
        if ($hasPlan && ($lastLog === null || $daysInactive >= self::INACTIVE_DAYS)) {
            return $base + ['state' => 'risk', 'kind' => 'inactive', 'priority' => 0, 'daysInactive' => $daysInactive];
        }

        $overdue = $this->payments->where('client_id', $client->id)->first(fn (Payment $p) => $p->isOverdue());
        if ($overdue) {
            return $base + ['state' => 'risk', 'kind' => 'payment', 'priority' => 1,
                'amountCents' => $overdue->amount_cents, 'dueOn' => $overdue->due_on->toDateString()];
        }

        if ($latest && $latest->created_at->gte($this->today->copy()->subDays(7)) && $latest->soreness >= self::SORENESS_ALERT) {
            return $base + ['state' => 'warn', 'kind' => 'injury', 'priority' => 2,
                'soreness' => $latest->soreness, 'note' => $latest->note];
        }

        if ($readiness !== null && $readiness < self::LOW_READINESS) {
            return $base + ['state' => 'warn', 'kind' => 'readiness', 'priority' => 3];
        }

        return null;
    }

    private function summary(Collection $plans, Collection $logs, Collection $checkIns): array
    {
        $todayIndex = $this->today->dayOfWeekIso - 1; // 0 = lunes, como weekly_plan_items.day_of_week
        $monday = $this->today->copy()->startOfWeek();

        $planned = 0;
        $done = 0;
        foreach ($this->clients as $client) {
            $plannedSoFar = ($plans[$client->id] ?? collect())->where('day_of_week', '<=', $todayIndex)->count();
            $doneThisWeek = $logs->where('user_id', $client->id)
                ->filter(fn (WorkoutLog $l) => $l->logged_at->gte($monday))->count();
            $planned += $plannedSoFar;
            $done += min($doneThisWeek, $plannedSoFar);
        }

        return [
            'activeClients' => $this->clients->count(),
            'trainingToday' => $plans->filter(fn ($items) => $items->contains('day_of_week', $todayIndex))->count(),
            'pendingCheckins' => $this->pendingCheckIns($checkIns)->count(),
            'weeklyCompliance' => $planned > 0 ? (int) round($done / $planned * 100) : null,
        ];
    }

    /** Un aviso por cliente como máximo (el más urgente), ordenados por gravedad. */
    private function attention(): array
    {
        $items = $this->clients->map(fn (User $c) => $this->alertFor($c))->filter()->values()->all();
        usort($items, fn ($a, $b) => [$a['priority'], $a['name']] <=> [$b['priority'], $b['name']]);

        return array_map(function (array $item) {
            unset($item['priority']);
            return $item;
        }, array_slice($items, 0, 6));
    }

    private function income(Collection $payments): array
    {
        $monthStart = $this->today->copy()->startOfMonth();
        $monthEnd = $this->today->copy()->endOfMonth();
        $inMonth = fn (?Carbon $d, Carbon $from, Carbon $to) => $d && $d->between($from, $to);

        $months = [];
        for ($i = 5; $i >= 0; $i--) {
            $from = $monthStart->copy()->subMonthsNoOverflow($i);
            $to = $from->copy()->endOfMonth();
            $months[] = [
                'month' => $from->format('Y-m'),
                'amountCents' => $payments->filter(fn (Payment $p) => $inMonth($p->paid_at, $from, $to))->sum('amount_cents'),
            ];
        }

        $dueThisMonth = $payments->filter(fn (Payment $p) => $inMonth($p->due_on, $monthStart, $monthEnd));

        return [
            'collectedCents' => $months[5]['amountCents'],
            'expectedCents' => $dueThisMonth->sum('amount_cents'),
            // Pendientes = aún en plazo. Las ya vencidas se cuentan aparte, para no contar dos veces la misma cuota.
            'pendingCount' => $dueThisMonth->filter(fn (Payment $p) => $p->paid_at === null && !$p->isOverdue())->count(),
            'overdueCount' => $payments->filter(fn (Payment $p) => $p->isOverdue())->count(),
            'months' => $months,
        ];
    }

    private function pendingCheckIns(Collection $checkIns): Collection
    {
        return $checkIns->whereNull('reviewed_at')
            ->filter(fn (CheckIn $c) => $c->created_at->gte($this->today->copy()->subDays(7)));
    }

    private function recentCheckIns(Collection $checkIns): array
    {
        return $this->pendingCheckIns($checkIns)->take(4)->map(function (CheckIn $c) use ($checkIns) {
            // Diferencia de peso respecto al check-in anterior de ese cliente que tenga peso
            $previous = $checkIns->first(fn (CheckIn $o) => $o->client_id === $c->client_id
                && $o->id !== $c->id && $o->created_at->lte($c->created_at) && $o->weight !== null);
            $delta = ($c->weight !== null && $previous) ? round($c->weight - $previous->weight, 1) : null;

            return [
                'id' => $c->id,
                'clientId' => $c->client_id,
                'name' => $this->clients[$c->client_id]->name,
                'weightDelta' => $delta,
                'note' => $c->note,
                'createdAt' => $c->created_at->toIso8601String(),
            ];
        })->values()->all();
    }

    private function activity(Collection $logs): array
    {
        return $logs->take(5)->map(fn (WorkoutLog $l) => [
            'id' => $l->id,
            'clientId' => $l->user_id,
            'name' => $this->clients[$l->user_id]->name,
            'title' => $l->routine_name,
            'loggedOn' => $l->logged_at->toDateString(),
            'durationMinutes' => $l->duration_minutes,
            'volumeKg' => $l->volume_kg,
        ])->values()->all();
    }
}
