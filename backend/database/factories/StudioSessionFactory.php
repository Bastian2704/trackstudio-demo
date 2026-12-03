<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\SessionStatus;
use App\Models\Production;
use App\Models\StudioSession;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<StudioSession> */
class StudioSessionFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        $inicio = CarbonImmutable::instance(fake()->dateTimeBetween('+1 day', '+30 days'))->startOfHour()->utc();

        return [
            'production_id' => Production::factory(),
            'starts_at' => $inicio,
            'ends_at' => $inicio->addHours(2),
            'status' => SessionStatus::Confirmada,
            'notes' => null,
            'created_by' => User::factory(),
            'cancelled_at' => null,
        ];
    }
}
