<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use Carbon\CarbonImmutable;

final readonly class SessionFact
{
    public function __construct(
        public string $sessionId,
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public CarbonImmutable $startsAt,
        public CarbonImmutable $endsAt,
        public SessionStatus $status,
        public SessionAttendance $attendance,
    ) {}
}
