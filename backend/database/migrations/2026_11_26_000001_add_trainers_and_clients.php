<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Un cliente pertenece a un entrenador. Si se borra el entrenador, el cliente queda sin asignar.
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('trainer_id')->nullable()->after('role')->constrained('users')->nullOnDelete();
            $table->string('plan_label')->nullable()->after('trainer_id');          // Online, Presencial, Híbrido
            $table->unsignedInteger('monthly_fee_cents')->nullable()->after('plan_label');
            $table->index(['trainer_id', 'role']);
        });

        // Cómo se siente el cliente (lo rellena él). Sirve para la "preparación" y para que el entrenador lo revise.
        Schema::create('check_ins', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->decimal('weight', 5, 2)->nullable();
            $table->unsignedTinyInteger('sleep');     // 0–10
            $table->unsignedTinyInteger('energy');    // 0–10
            $table->unsignedTinyInteger('soreness');  // 0–10 (agujetas o molestias)
            $table->text('note')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->index(['client_id', 'created_at']);
        });

        // Cuotas que el entrenador cobra a cada cliente. Se guardan en céntimos para no tener errores de redondeo.
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trainer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedInteger('amount_cents');
            $table->date('due_on');
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
            $table->index(['trainer_id', 'due_on']);
        });

        Schema::table('workout_logs', function (Blueprint $table) {
            $table->unsignedInteger('volume_kg')->nullable()->after('duration_minutes');
        });
    }

    public function down(): void
    {
        Schema::table('workout_logs', fn (Blueprint $table) => $table->dropColumn('volume_kg'));
        Schema::dropIfExists('payments');
        Schema::dropIfExists('check_ins');
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['trainer_id', 'role']);
            $table->dropConstrainedForeignId('trainer_id');
            $table->dropColumn(['plan_label', 'monthly_fee_cents']);
        });
    }
};
