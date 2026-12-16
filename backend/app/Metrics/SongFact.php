<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Una canción vigente: cuándo se aprobó por primera vez y cuántos cambios se pidieron antes. */
final readonly class SongFact
{
    public function __construct(
        public string $songId,
        public string $songName,
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public ?CarbonImmutable $firstApprovedAt,
        public int $changesBeforeApproval,
    ) {}
}
