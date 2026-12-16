<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

final readonly class VerifiedVersionFact
{
    public function __construct(public CarbonImmutable $verifiedAt) {}
}
