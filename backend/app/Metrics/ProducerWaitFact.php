<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Desde que el artista pide cambios hasta que se verifica la versión siguiente. */
final readonly class ProducerWaitFact
{
    public function __construct(
        public CarbonImmutable $requestedAt,
        public CarbonImmutable $answeredAt,
    ) {}
}
