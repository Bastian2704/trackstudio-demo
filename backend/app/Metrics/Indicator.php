<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

interface Indicator
{
    public function id(): string;

    public function higherIsBetter(): bool;

    public function compute(Period $period, StudioFacts $facts, CarbonImmutable $now): IndicatorResult;
}
