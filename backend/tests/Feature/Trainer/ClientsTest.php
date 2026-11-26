<?php

namespace Tests\Feature\Trainer;

use App\Models\CheckIn;
use App\Models\Payment;
use App\Models\Routine;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use App\Models\WorkoutLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ClientsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/trainer/clients';

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-26 10:00:00');
    }

    public function test_guests_and_non_trainers_cannot_list_clients(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();

        $trainer = User::factory()->trainer()->create();
        Sanctum::actingAs(User::factory()->clientOf($trainer)->create());
        $this->getJson(self::URL)->assertForbidden();
    }

    public function test_lists_only_own_clients_in_alphabetical_order(): void
    {
        $marta = User::factory()->trainer()->create();
        User::factory()->clientOf($marta)->create(['name' => 'Sara Llopis']);
        User::factory()->clientOf($marta)->create(['name' => 'Andrea Vidal']);
        User::factory()->clientOf(User::factory()->trainer()->create())->create(['name' => 'Cliente Ajeno']);

        Sanctum::actingAs($marta);
        $names = array_column($this->getJson(self::URL)->assertOk()->json('data'), 'name');

        $this->assertSame(['Andrea Vidal', 'Sara Llopis'], $names);
    }

    public function test_search_by_name_or_email(): void
    {
        $trainer = User::factory()->trainer()->create();
        User::factory()->clientOf($trainer)->create(['name' => 'Lucía Martín', 'email' => 'lucia@ejemplo.com']);
        User::factory()->clientOf($trainer)->create(['name' => 'Pablo Sanz', 'email' => 'pablo@ejemplo.com']);

        Sanctum::actingAs($trainer);
        $this->assertSame(['Lucía Martín'], array_column($this->getJson(self::URL.'?search=LUCÍA')->json('data'), 'name'));
        $this->assertSame(['Pablo Sanz'], array_column($this->getJson(self::URL.'?search=pablo@')->json('data'), 'name'));
        $this->getJson(self::URL.'?search='.str_repeat('a', 101))->assertUnprocessable();
    }

    public function test_each_client_has_state_activity_weight_and_payment(): void
    {
        $trainer = User::factory()->trainer()->create();
        $routine = Routine::create(['name' => 'Torso', 'tier' => 'basic', 'training_days' => '1']);
        $client = User::factory()->clientOf($trainer)->create(['plan_label' => 'Online', 'monthly_fee_cents' => 7900]);

        WeeklyPlanItem::create(['user_id' => $client->id, 'routine_id' => $routine->id, 'day_of_week' => 0]); // 4 sesiones en 4 semanas
        WorkoutLog::create(['user_id' => $client->id, 'routine_name' => 'Torso', 'logged_at' => '2026-11-23']);
        WorkoutLog::create(['user_id' => $client->id, 'routine_name' => 'Torso', 'logged_at' => '2026-11-16']);
        CheckIn::factory()->create(['client_id' => $client->id, 'weight' => 70.0, 'created_at' => '2026-11-05']);
        CheckIn::factory()->create(['client_id' => $client->id, 'weight' => 68.8, 'created_at' => '2026-11-25']);
        Payment::factory()->create(['trainer_id' => $trainer->id, 'client_id' => $client->id, 'due_on' => '2026-11-14']);

        Sanctum::actingAs($trainer);
        $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.0.state', 'risk')
            ->assertJsonPath('data.0.alert', 'payment')
            ->assertJsonPath('data.0.planLabel', 'Online')
            ->assertJsonPath('data.0.lastWorkoutOn', '2026-11-23')
            ->assertJsonPath('data.0.sessionsLast4Weeks', 2)
            ->assertJsonPath('data.0.compliance', 50)
            ->assertJsonPath('data.0.weightChange', -1.2)
            ->assertJsonPath('data.0.payment', 'overdue');
    }

    public function test_client_without_alerts_is_ok(): void
    {
        $trainer = User::factory()->trainer()->create();
        User::factory()->clientOf($trainer)->create();

        Sanctum::actingAs($trainer);
        $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.0.state', 'ok')
            ->assertJsonPath('data.0.alert', null)
            ->assertJsonPath('data.0.compliance', null)
            ->assertJsonPath('data.0.payment', 'paid');
    }
}
