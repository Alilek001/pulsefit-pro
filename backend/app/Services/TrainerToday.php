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
 * Construye los datos de la pantalla "Hoy" de un entrenador.
 *
 * Todo se calcula SOLO con los clientes de ese entrenador (users.trainer_id = $trainer->id):
 * un entrenador nunca puede ver datos de clientes de otro.
 */
class TrainerToday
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

    public function toArray(): array
    {
        $ids = $this->clients->keys();

        $plans = WeeklyPlanItem::whereIn('user_id', $ids)->get()->groupBy('user_id');
        $logs = WorkoutLog::whereIn('user_id', $ids)
            ->where('logged_at', '>=', $this->today->copy()->subDays(30))
            ->orderByDesc('logged_at')->orderByDesc('id')
            ->get();
        $checkIns = CheckIn::whereIn('client_id', $ids)
            ->where('created_at', '>=', $this->today->copy()->subDays(30))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->get();
        $payments = Payment::where('trainer_id', $this->trainer->id)
            ->where(fn ($q) => $q
                ->where('due_on', '>=', $this->today->copy()->subMonths(5)->startOfMonth())
                ->orWhereNull('paid_at'))
            ->get();

        return [
            'summary' => $this->summary($plans, $logs, $checkIns),
            'attention' => $this->attention($plans, $logs, $checkIns, $payments),
            'income' => $this->income($payments),
            'checkins' => $this->recentCheckIns($checkIns),
            'activity' => $this->activity($logs),
        ];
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

    /**
     * Un aviso por cliente como máximo (el más urgente), ordenados por gravedad.
     */
    private function attention(Collection $plans, Collection $logs, Collection $checkIns, Collection $payments): array
    {
        $items = [];

        foreach ($this->clients as $client) {
            $latest = $checkIns->firstWhere('client_id', $client->id);
            $readiness = $latest && $latest->created_at->gte($this->today->copy()->subDays(2)) ? $latest->readiness() : null;
            $base = ['clientId' => $client->id, 'name' => $client->name, 'readiness' => $readiness];

            $lastLog = $logs->firstWhere('user_id', $client->id);
            $hasPlan = isset($plans[$client->id]);
            $daysInactive = $lastLog ? (int) $lastLog->logged_at->diffInDays($this->today) : null;
            if ($hasPlan && ($lastLog === null || $daysInactive >= self::INACTIVE_DAYS)) {
                $items[] = $base + ['state' => 'risk', 'kind' => 'inactive', 'priority' => 0, 'daysInactive' => $daysInactive];
                continue;
            }

            $overdue = $payments->where('client_id', $client->id)->first(fn (Payment $p) => $p->isOverdue());
            if ($overdue) {
                $items[] = $base + ['state' => 'risk', 'kind' => 'payment', 'priority' => 1,
                    'amountCents' => $overdue->amount_cents, 'dueOn' => $overdue->due_on->toDateString()];
                continue;
            }

            if ($latest && $latest->created_at->gte($this->today->copy()->subDays(7)) && $latest->soreness >= self::SORENESS_ALERT) {
                $items[] = $base + ['state' => 'warn', 'kind' => 'injury', 'priority' => 2,
                    'soreness' => $latest->soreness, 'note' => $latest->note];
                continue;
            }

            if ($readiness !== null && $readiness < self::LOW_READINESS) {
                $items[] = $base + ['state' => 'warn', 'kind' => 'readiness', 'priority' => 3];
            }
        }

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
