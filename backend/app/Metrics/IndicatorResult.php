<?php

declare(strict_types=1);

namespace App\Metrics;

final readonly class IndicatorResult
{
    /**
     * @param  list<array{start: string, value: int|float|null}>  $trend
     * @param  list<array<string, mixed>>  $contributors
     */
    public function __construct(
        public int|float|null $value,
        public int|float|null $previous,
        public int|float|null $variation,
        public ?int $hits,
        public ?int $previousHits,
        public int $inputs,
        public int $previousInputs,
        public array $trend,
        public array $contributors,
    ) {}
}
