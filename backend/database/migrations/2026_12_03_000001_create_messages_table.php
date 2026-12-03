<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Mensajes entre un entrenador y uno de sus clientes. Cada conversación es la pareja (trainer_id, client_id).
        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trainer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->text('body');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
            $table->index(['trainer_id', 'client_id', 'created_at']);
        });

        // Los programas del entrenador se guardan en routines (user_id = entrenador). Añadimos el objetivo.
        Schema::table('routines', function (Blueprint $table) {
            $table->string('goal')->nullable()->after('description');
        });
    }

    public function down(): void
    {
        Schema::table('routines', fn (Blueprint $table) => $table->dropColumn('goal'));
        Schema::dropIfExists('messages');
    }
};
