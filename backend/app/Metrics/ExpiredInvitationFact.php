<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Un artista que no aceptó su invitación a tiempo. */
final readonly class ExpiredInvitationFact
{
    public function __construct(
        public string $artistId,
        public string $artistName,
        public CarbonImmutable $expiredAt,
    ) {}
}
