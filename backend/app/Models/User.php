<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Enums\Role;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'password',
        'weight',
        'height',
        'goal',
        'role',
        'trainer_id',
        'plan_label',
        'monthly_fee_cents',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    public function hasRole(Role ...$roles): bool
    {
        return in_array($this->role, array_map(fn (Role $r) => $r->value, $roles), true);
    }

    /** Entrenador de este cliente. */
    public function trainer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'trainer_id');
    }

    /** Clientes de este entrenador. */
    public function clients(): HasMany
    {
        return $this->hasMany(User::class, 'trainer_id')->where('role', Role::Client->value);
    }

    public function checkIns(): HasMany
    {
        return $this->hasMany(CheckIn::class, 'client_id');
    }

    public function workoutLogs(): HasMany
    {
        return $this->hasMany(WorkoutLog::class);
    }

    public function weeklyPlanItems(): HasMany
    {
        return $this->hasMany(WeeklyPlanItem::class);
    }

    public function routines()
    {
        return $this->hasMany(Routine::class);
    }

    public function progress()
    {
        return $this->hasMany(Progress::class);
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'monthly_fee_cents' => 'integer',
        ];
    }
}
