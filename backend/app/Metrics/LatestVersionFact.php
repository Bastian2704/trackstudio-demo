<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ReviewDecision;
use Carbon\CarbonImmutable;

/** La última versión verificada de una canción y, si la hay, la decisión del artista. */
final readonly class LatestVersionFact
{
    /** Horas sin decisión del artista tras las que una revisión está vencida. */
    public const REVIEW_OVERDUE_AFTER_HOURS = 72;

    public function __construct(
        public int $versionNumber,
        public CarbonImmutable $verifiedAt,
        public ?ReviewDecision $decision = null,
        public ?CarbonImmutable $decidedAt = null,
    ) {}

    public function isReviewOverdue(CarbonImmutable $now): bool
    {
        return $this->decision === null
            && $this->verifiedAt->lt($now->subHours(self::REVIEW_OVERDUE_AFTER_HOURS));
    }
}
