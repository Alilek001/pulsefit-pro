<?php

namespace Tests\Feature\Trainer;

use App\Models\CheckIn;
use App\Models\Exercise;
use App\Models\Message;
use App\Models\Payment;
use App\Models\Routine;
use App\Models\User;
use App\Models\WeeklyPlanItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Check-ins, programas, mensajes, cobros, alta de clientes y ajustes del entrenador.
 * En todos se comprueba lo mismo que en Hoy/Clientes: un entrenador nunca toca datos de otro.
 */
class TrainerToolsTest extends TestCase
{
    use RefreshDatabase;

    private User $marta;
    private User $javier;
    private User $lucia;
    private User $ajeno;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-03 10:00:00');
        $this->marta = User::factory()->trainer()->create(['password' => Hash::make('vieja-clave-1')]);
        $this->javier = User::factory()->trainer()->create();
        $this->lucia = User::factory()->clientOf($this->marta)->create(['name' => 'Lucía Martín', 'monthly_fee_cents' => 12000]);
        $this->ajeno = User::factory()->clientOf($this->javier)->create(['name' => 'Cliente de Javier', 'monthly_fee_cents' => 6900]);
    }

    // ---------- Clientes ----------

    public function test_trainer_can_add_a_client_and_email_must_be_unique(): void
    {
        Sanctum::actingAs($this->marta);

        $this->postJson('/api/v1/trainer/clients', [
            'name' => 'Pablo Sanz', 'email' => 'PABLO@Ejemplo.com', 'plan_label' => 'Online', 'monthly_fee_cents' => 7900,
        ])->assertCreated()->assertJsonPath('data.email', 'pablo@ejemplo.com');

        $pablo = User::where('email', 'pablo@ejemplo.com')->first();
        $this->assertSame('client', $pablo->role);
        $this->assertSame($this->marta->id, $pablo->trainer_id);

        $this->postJson('/api/v1/trainer/clients', ['name' => 'Otro', 'email' => 'pablo@ejemplo.com'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->postJson('/api/v1/trainer/clients', ['name' => 'X', 'email' => 'x@y.com', 'plan_label' => 'Gimnasio'])
            ->assertUnprocessable()->assertJsonValidationErrors('plan_label');
    }

    // ---------- Check-ins ----------

    public function test_lists_pending_check_ins_and_marks_them_reviewed(): void
    {
        CheckIn::factory()->create(['client_id' => $this->lucia->id, 'weight' => 67.0, 'created_at' => '2026-11-25']);
        $latest = CheckIn::factory()->create(['client_id' => $this->lucia->id, 'weight' => 66.6, 'sleep' => 9, 'energy' => 9, 'soreness' => 2, 'created_at' => '2026-12-02']);
        $foreign = CheckIn::factory()->create(['client_id' => $this->ajeno->id, 'created_at' => '2026-12-02']);

        Sanctum::actingAs($this->marta);
        $this->getJson('/api/v1/trainer/check-ins')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $latest->id)
            ->assertJsonPath('data.0.weightDelta', -0.4)
            ->assertJsonPath('data.0.readiness', 88);

        $this->postJson("/api/v1/trainer/check-ins/{$latest->id}/review")->assertOk();
        $this->assertNotNull($latest->fresh()->reviewed_at);
        $this->assertCount(1, $this->getJson('/api/v1/trainer/check-ins')->json('data'));
        $this->assertCount(1, $this->getJson('/api/v1/trainer/check-ins?status=reviewed')->json('data'));

        // El check-in de un cliente de Javier no existe para Marta
        $this->postJson("/api/v1/trainer/check-ins/{$foreign->id}/review")->assertNotFound();
        $this->assertNull($foreign->fresh()->reviewed_at);
    }

    // ---------- Programas ----------

    public function test_create_update_assign_and_delete_a_program(): void
    {
        $squat = Exercise::create(['name' => 'Sentadilla', 'muscle_group' => 'Pierna', 'description' => '-']);
        $row = Exercise::create(['name' => 'Remo', 'muscle_group' => 'Espalda', 'description' => '-']);
        Sanctum::actingAs($this->marta);

        $id = $this->postJson('/api/v1/trainer/programs', [
            'name' => 'Fuerza 3 días', 'goal' => 'Fuerza',
            'exercises' => [['exercise_id' => $squat->id, 'sets' => 5, 'reps' => 5]],
        ])->assertCreated()->json('data.id');

        $this->putJson("/api/v1/trainer/programs/{$id}", [
            'name' => 'Fuerza 3 días', 'goal' => 'Fuerza',
            'exercises' => [['exercise_id' => $squat->id, 'sets' => 5, 'reps' => 5], ['exercise_id' => $row->id, 'sets' => 4, 'reps' => 8, 'notes' => 'Pausa arriba']],
        ])->assertOk()->assertJsonCount(2, 'data.exercises');

        // Lucía ya tenía otro programa el lunes: se sustituye (un programa por día)
        $other = Routine::create(['user_id' => $this->marta->id, 'name' => 'Viejo', 'tier' => 'basic', 'training_days' => '0']);
        WeeklyPlanItem::create(['user_id' => $this->lucia->id, 'routine_id' => $other->id, 'day_of_week' => 0]);

        $this->putJson("/api/v1/trainer/programs/{$id}/assignment", ['client_id' => $this->lucia->id, 'days' => [0, 2, 4]])
            ->assertOk()
            ->assertJsonPath('data.assignments.0.name', 'Lucía Martín')
            ->assertJsonPath('data.assignments.0.days', [0, 2, 4]);
        $this->assertSame(3, WeeklyPlanItem::where('user_id', $this->lucia->id)->count());

        // No se puede asignar a un cliente ajeno
        $this->putJson("/api/v1/trainer/programs/{$id}/assignment", ['client_id' => $this->ajeno->id, 'days' => [1]])->assertNotFound();

        $this->deleteJson("/api/v1/trainer/programs/{$id}")->assertNoContent();
        $this->assertSame(0, WeeklyPlanItem::where('user_id', $this->lucia->id)->count());
    }

    public function test_programs_of_other_trainers_are_invisible(): void
    {
        $javiers = Routine::create(['user_id' => $this->javier->id, 'name' => 'De Javier', 'tier' => 'basic', 'training_days' => '0']);
        Sanctum::actingAs($this->marta);

        $this->getJson('/api/v1/trainer/programs')->assertOk()->assertJsonCount(0, 'data');
        $this->deleteJson("/api/v1/trainer/programs/{$javiers->id}")->assertNotFound();
        $this->postJson('/api/v1/trainer/programs', ['name' => 'Vacío', 'exercises' => []])->assertUnprocessable();
    }

    // ---------- Mensajes ----------

    public function test_conversations_send_and_read_messages(): void
    {
        Message::create(['trainer_id' => $this->marta->id, 'client_id' => $this->lucia->id, 'sender_id' => $this->lucia->id, 'body' => '¿Mañana a las 8?']);
        Sanctum::actingAs($this->marta);

        $this->getJson('/api/v1/trainer/conversations')->assertOk()
            ->assertJsonPath('data.0.name', 'Lucía Martín')
            ->assertJsonPath('data.0.unread', 1)
            ->assertJsonPath('data.0.lastFromMe', false);

        $this->getJson("/api/v1/trainer/conversations/{$this->lucia->id}")->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(0, $this->getJson('/api/v1/trainer/conversations')->json('data.0.unread'));

        $this->postJson("/api/v1/trainer/conversations/{$this->lucia->id}", ['body' => '  Perfecto, te espero  '])
            ->assertCreated()->assertJsonPath('data.body', 'Perfecto, te espero')->assertJsonPath('data.fromMe', true);

        $this->postJson("/api/v1/trainer/conversations/{$this->ajeno->id}", ['body' => 'Hola'])->assertNotFound();
        $this->postJson("/api/v1/trainer/conversations/{$this->lucia->id}", ['body' => ''])->assertUnprocessable();
    }

    // ---------- Cobros ----------

    public function test_payments_by_month_generate_and_mark_paid(): void
    {
        $late = Payment::factory()->create(['trainer_id' => $this->marta->id, 'client_id' => $this->lucia->id, 'amount_cents' => 12000, 'due_on' => '2026-11-14']);
        Sanctum::actingAs($this->marta);

        $this->getJson('/api/v1/trainer/payments?month=2026-11')->assertOk()
            ->assertJsonPath('data.0.status', 'overdue')
            ->assertJsonPath('meta.overdueCount', 1);

        // Diciembre aún sin recibos: se generan a partir de la cuota de cada cliente (solo los de Marta)
        $this->getJson('/api/v1/trainer/payments')->assertJsonPath('meta.missingCount', 1);
        $this->postJson('/api/v1/trainer/payments/generate', ['month' => '2026-12'])->assertCreated()->assertJsonPath('data.created', 1);
        $this->postJson('/api/v1/trainer/payments/generate', ['month' => '2026-12'])->assertOk()->assertJsonPath('data.created', 0);
        $this->assertSame(0, Payment::where('client_id', $this->ajeno->id)->count());

        $this->postJson("/api/v1/trainer/payments/{$late->id}/paid")->assertOk()->assertJsonPath('data.status', 'paid');
        $this->getJson('/api/v1/trainer/payments?month=2026-11')->assertJsonPath('meta.collectedCents', 12000);
        $this->deleteJson("/api/v1/trainer/payments/{$late->id}/paid")->assertOk()->assertJsonPath('data.status', 'overdue');

        $foreign = Payment::factory()->create(['trainer_id' => $this->javier->id, 'client_id' => $this->ajeno->id]);
        $this->postJson("/api/v1/trainer/payments/{$foreign->id}/paid")->assertNotFound();
        $this->getJson('/api/v1/trainer/payments?month=diciembre')->assertUnprocessable();
    }

    // ---------- Ajustes ----------

    public function test_update_profile_and_password(): void
    {
        Sanctum::actingAs($this->marta);

        $this->putJson('/api/v1/trainer/settings/profile', ['name' => 'Marta Ruiz García'])->assertOk()->assertJsonPath('data.name', 'Marta Ruiz García');

        $this->putJson('/api/v1/trainer/settings/password', [
            'current_password' => 'incorrecta', 'password' => 'nueva-clave-22', 'password_confirmation' => 'nueva-clave-22',
        ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $this->putJson('/api/v1/trainer/settings/password', [
            'current_password' => 'vieja-clave-1', 'password' => 'corta', 'password_confirmation' => 'corta',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');

        $this->putJson('/api/v1/trainer/settings/password', [
            'current_password' => 'vieja-clave-1', 'password' => 'nueva-clave-22', 'password_confirmation' => 'nueva-clave-22',
        ])->assertOk();
        $this->assertTrue(Hash::check('nueva-clave-22', $this->marta->fresh()->password));
    }

    public function test_clients_cannot_use_trainer_tools(): void
    {
        Sanctum::actingAs($this->lucia);
        foreach (['/api/v1/trainer/check-ins', '/api/v1/trainer/programs', '/api/v1/trainer/conversations', '/api/v1/trainer/payments'] as $url) {
            $this->getJson($url)->assertForbidden();
        }
    }
}
