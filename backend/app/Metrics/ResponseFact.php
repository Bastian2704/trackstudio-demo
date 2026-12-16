<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Una decisión del artista sobre una versión verificada. */
final readonly class ResponseFact
{
    public function __construct(
        public string $versionId,
        public int $versionNumber,
        public string $songId,
        public string $songName,
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public CarbonImmutable $verifiedAt,
        public CarbonImmutable $decidedAt,
    ) {}
}
