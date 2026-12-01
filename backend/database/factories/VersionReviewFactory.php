<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\ReviewDecision;
use App\Models\User;
use App\Models\Version;
use App\Models\VersionReview;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<VersionReview> */
class VersionReviewFactory extends Factory
{
    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'version_id' => Version::factory()->verificada(),
            'decided_by' => User::factory(),
            'decision' => ReviewDecision::Aprobada,
            'body' => null,
        ];
    }
}
