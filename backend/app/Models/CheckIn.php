<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CheckIn extends Model
{
    use HasFactory;

    protected $fillable = ['client_id', 'weight', 'sleep', 'energy', 'soreness', 'note', 'reviewed_at'];

    protected function casts(): array
    {
        return [
            'weight' => 'float',
            'sleep' => 'integer',
            'energy' => 'integer',
            'soreness' => 'integer',
            'reviewed_at' => 'datetime',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    /**
     * Preparación de 0 a 100: pesa más el sueño, luego la energía, y las agujetas restan.
     * Es la misma fórmula que usa la app del cliente.
     */
    public function readiness(): int
    {
        return (int) round(($this->sleep * 0.4 + $this->energy * 0.35 + (10 - $this->soreness) * 0.25) * 10);
    }
}
