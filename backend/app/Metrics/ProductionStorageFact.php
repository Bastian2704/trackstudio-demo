<?php

declare(strict_types=1);

namespace App\Metrics;

/** Lo que ocupa el audio en uso de una producción. */
final readonly class ProductionStorageFact
{
    public function __construct(
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public int $bytes,
    ) {}
}
