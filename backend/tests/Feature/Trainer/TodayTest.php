<?php

namespace Tests\Feature\Trainer;

use App\Models\CheckIn;
use App\Models\Payment;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use App\Models\WorkoutLog;
use App\Models\Routine;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TodayTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/trainer/today';

    protected function setUp(): void
    {
        parent::setUp();
        // Jueves 26 de noviembre de 2026, para que las fechas de los tests no cambien
        Carbon::setTestNow('2026-11-26 10:00:00');
    }

    public function test_guest_gets_401(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
    }

    public function test_non_trainers_get_403(): void
    {
        $trainer = User::factory()->trainer()->create();
        Sanctum::actingAs(User::factory()->clientOf($trainer)->create());

        $this->getJson(self::URL)->assertForbidden();
    }

    public function test_trainer_only_sees_their_own_clients(): void
    {
        $marta = User::factory()->trainer()->create();
        $otherTrainer = User::factory()->trainer()->create();
        User::factory()->clientOf($marta)->count(2)->create();
        $stranger = User::factory()->clientOf($otherTrainer)->create(['name' => 'Cliente Ajeno']);
        CheckIn::factory()->create(['client_id' => $stranger->id, 'soreness' => 9]);
        Payment::factory()->create(['trainer_id' => $otherTrainer->id, 'client_id' => $stranger->id, 'due_on' => '2026-11-01']);

        Sanctum::actingAs($marta);
        $res = $this->getJson(self::URL)->assertOk();

        $res->assertJsonPath('summary.activeClients', 2)
            ->assertJsonPath('summary.pendingCheckins', 0)
            ->assertJsonPath('income.overdueCount', 0);
        $this->assertStringNotContainsString('Cliente Ajeno', $res->getContent());
    }

    public function test_attention_flags_inactive_overdue_injury_and_low_readiness(): void
    {
        $trainer = User::factory()->trainer()->create();
        $routine = Routine::create(['name' => 'Pierna', 'tier' => 'basic', 'training_days' => '1']);

        $inactive = User::factory()->clientOf($trainer)->create(['name' => 'Pablo']);
        WeeklyPlanItem::create(['user_id' => $inactive->id, 'routine_id' => $routine->id, 'day_of_week' => 0]);
        WorkoutLog::create(['user_id' => $inactive->id, 'routine_name' => 'Pierna', 'logged_at' => '2026-11-19']);

        $debtor = User::factory()->clientOf($trainer)->create(['name' => 'Iván']);
        Payment::factory()->create(['trainer_id' => $trainer->id, 'client_id' => $debtor->id, 'amount_cents' => 9900, 'due_on' => '2026-11-14']);

        $injured = User::factory()->clientOf($trainer)->create(['name' => 'Carmen']);
        CheckIn::factory()->create(['client_id' => $injured->id, 'soreness' => 8, 'note' => 'Me duele la rodilla']);

        $tired = User::factory()->clientOf($trainer)->create(['name' => 'Nerea']);
        CheckIn::factory()->create(['client_id' => $tired->id, 'sleep' => 3, 'energy' => 4, 'soreness' => 5]);

        User::factory()->clientOf($trainer)->create(['name' => 'Lucía']); // sin avisos

        Sanctum::actingAs($trainer);
        $attention = $this->getJson(self::URL)->assertOk()->json('attention');

        $this->assertSame(['inactive', 'payment', 'injury', 'readiness'], array_column($attention, 'kind'));
        $this->assertSame(7, $attention[0]['daysInactive']);
        $this->assertSame(9900, $attention[1]['amountCents']);
        $this->assertSame('Me duele la rodilla', $attention[2]['note']);
        // (3·0.4 + 4·0.35 + 5·0.25)·10 = 38.5 → 39
        $this->assertSame(39, $attention[3]['readiness']);
    }

    public function test_income_and_weekly_compliance(): void
    {
        $trainer = User::factory()->trainer()->create();
        $client = User::factory()->clientOf($trainer)->create();
        $routine = Routine::create(['name' => 'Torso', 'tier' => 'basic', 'training_days' => '1']);

        Payment::factory()->create(['trainer_id' => $trainer->id, 'client_id' => $client->id, 'amount_cents' => 7900, 'due_on' => '2026-11-01', 'paid_at' => '2026-11-02']);
        Payment::factory()->create(['trainer_id' => $trainer->id, 'client_id' => $client->id, 'amount_cents' => 7900, 'due_on' => '2026-11-30']);
        Payment::factory()->create(['trainer_id' => $trainer->id, 'client_id' => $client->id, 'amount_cents' => 7900, 'due_on' => '2026-10-01', 'paid_at' => '2026-10-01']);

        // Planificados lunes y miércoles (ya pasados el jueves), hecho solo uno → 50 %
        foreach ([0, 2] as $day) {
            WeeklyPlanItem::create(['user_id' => $client->id, 'routine_id' => $routine->id, 'day_of_week' => $day]);
        }
        WorkoutLog::create(['user_id' => $client->id, 'routine_name' => 'Torso', 'duration_minutes' => 50, 'volume_kg' => 6800, 'logged_at' => '2026-11-23']);

        Sanctum::actingAs($trainer);
        $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('income.collectedCents', 7900)
            ->assertJsonPath('income.expectedCents', 15800)
            ->assertJsonPath('income.pendingCount', 1)
            ->assertJsonPath('income.months.4.amountCents', 7900)
            ->assertJsonPath('summary.weeklyCompliance', 50)
            ->assertJsonPath('activity.0.volumeKg', 6800);
    }
}
