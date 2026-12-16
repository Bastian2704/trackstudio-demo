<?php

declare(strict_types=1);

namespace App\Metrics;

/**
 * Una producción vigente. `finishedOn` es el día en que su última canción se
 * aprobó por primera vez; `songsApprovedNow` e `isOverdueNow` son su estado de hoy.
 */
final readonly class ProductionFact
{
    public function __construct(
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public ?string $dueDate,
        public ?string $finishedOn,
        public int $songsTotal,
        public int $songsApprovedNow,
        public bool $isOverdueNow,
    ) {}
}
