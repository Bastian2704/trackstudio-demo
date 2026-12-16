<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Canciones aprobadas por primera vez en el periodo sin ningún cambio pedido antes. */
final class ApprovedWithoutChanges extends PeriodIndicator
{
    public function id(): string
    {
        return 'approved_without_changes';
    }

    public function higherIsBetter(): bool
    {
        return true;
    }

    protected function precision(): int
    {
        return 0;
    }

    protected function measure(Period $period, StudioFacts $facts, CarbonImmutable $now): array
    {
        $songs = $this->approvedIn($period, $facts);
        $withChanges = array_values(array_filter($songs, fn (SongFact $song): bool => $song->changesBeforeApproval > 0));
        $hits = count($songs) - count($withChanges);

        return [
            'value' => $this->percentage($hits, count($songs)),
            'hits' => $hits,
            'inputs' => count($songs),
            'contributors' => $this->songContributors($withChanges),
        ];
    }
}
