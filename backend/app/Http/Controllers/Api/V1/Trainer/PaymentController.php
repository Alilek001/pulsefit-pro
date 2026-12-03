<?php

namespace App\Http\Controllers\Api\V1\Trainer;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Cobros. PulseFit Pro no mueve dinero: el entrenador cobra como ya lo hace
 * (Bizum, transferencia, efectivo) y aquí lleva el control de qué está pagado.
 */
class PaymentController extends Controller
{
    /** GET /api/v1/trainer/payments?month=2026-12 */
    public function index(Request $request): JsonResponse
    {
        $month = $this->month($request);
        $trainer = $request->user();
        $names = $trainer->clients()->pluck('name', 'id');

        $payments = Payment::where('trainer_id', $trainer->id)
            ->whereBetween('due_on', [$month->copy()->startOfMonth(), $month->copy()->endOfMonth()])
            ->orderBy('due_on')->orderBy('id')
            ->get()
            ->filter(fn (Payment $p) => isset($names[$p->client_id]));

        // Clientes con cuota mensual que aún no tienen recibo este mes
        $missing = $trainer->clients()->whereNotNull('monthly_fee_cents')->where('monthly_fee_cents', '>', 0)
            ->whereNotIn('id', $payments->pluck('client_id'))->count();

        return response()->json([
            'data' => $payments->map(fn (Payment $p) => $this->present($p, $names))->values(),
            'meta' => [
                'month' => $month->format('Y-m'),
                'expectedCents' => $payments->sum('amount_cents'),
                'collectedCents' => $payments->whereNotNull('paid_at')->sum('amount_cents'),
                'overdueCount' => $payments->filter(fn (Payment $p) => $p->isOverdue())->count(),
                'missingCount' => $missing,
            ],
        ]);
    }

    /** POST /api/v1/trainer/payments/generate — crea los recibos del mes para los clientes con cuota que no lo tengan. */
    public function generate(Request $request): JsonResponse
    {
        $month = $this->month($request);
        $trainer = $request->user();
        $created = 0;

        foreach ($trainer->clients()->whereNotNull('monthly_fee_cents')->where('monthly_fee_cents', '>', 0)->get() as $client) {
            $exists = Payment::where('trainer_id', $trainer->id)->where('client_id', $client->id)
                ->whereBetween('due_on', [$month->copy()->startOfMonth(), $month->copy()->endOfMonth()])->exists();
            if (!$exists) {
                Payment::create([
                    'trainer_id' => $trainer->id, 'client_id' => $client->id,
                    'amount_cents' => $client->monthly_fee_cents, 'due_on' => $month->copy()->startOfMonth()->addDays(4), // día 5
                ]);
                $created++;
            }
        }

        return response()->json(['data' => ['created' => $created]], $created > 0 ? 201 : 200);
    }

    /** POST /api/v1/trainer/payments/{id}/paid — y DELETE para deshacerlo. */
    public function markPaid(Request $request, int $payment): JsonResponse
    {
        $model = $this->owned($request, $payment);
        $model->update(['paid_at' => $model->paid_at ?? now()]);

        return response()->json(['data' => $this->present($model, $request->user()->clients()->pluck('name', 'id'))]);
    }

    public function markUnpaid(Request $request, int $payment): JsonResponse
    {
        $model = $this->owned($request, $payment);
        $model->update(['paid_at' => null]);

        return response()->json(['data' => $this->present($model, $request->user()->clients()->pluck('name', 'id'))]);
    }

    private function owned(Request $request, int $id): Payment
    {
        return Payment::where('trainer_id', $request->user()->id)->whereKey($id)->firstOrFail();
    }

    private function month(Request $request): Carbon
    {
        $value = $request->validate(['month' => ['nullable', 'date_format:Y-m']])['month'] ?? null;

        return $value ? Carbon::createFromFormat('!Y-m', $value) : today()->startOfMonth();
    }

    private function present(Payment $p, $names): array
    {
        return [
            'id' => $p->id,
            'clientId' => $p->client_id,
            'name' => $names[$p->client_id] ?? '',
            'amountCents' => $p->amount_cents,
            'dueOn' => $p->due_on->toDateString(),
            'paidAt' => $p->paid_at?->toIso8601String(),
            'status' => $p->paid_at ? 'paid' : ($p->isOverdue() ? 'overdue' : 'pending'),
        ];
    }
}
