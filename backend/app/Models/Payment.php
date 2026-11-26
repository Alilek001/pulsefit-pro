<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    use HasFactory;

    protected $fillable = ['trainer_id', 'client_id', 'amount_cents', 'due_on', 'paid_at'];

    protected function casts(): array
    {
        return [
            'amount_cents' => 'integer',
            'due_on' => 'date',
            'paid_at' => 'datetime',
        ];
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_id');
    }

    public function isOverdue(): bool
    {
        return $this->paid_at === null && $this->due_on->lt(today());
    }
}
