<?php

namespace Database\Factories;

use App\Models\CheckIn;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<CheckIn> */
class CheckInFactory extends Factory
{
    public function definition(): array
    {
        return [
            'weight' => fake()->randomFloat(1, 55, 95),
            'sleep' => 8,
            'energy' => 8,
            'soreness' => 2,
            'note' => fake()->sentence(),
        ];
    }
}
