<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Media de cambios pedidos antes de la primera aprobación, en las canciones aprobadas en el periodo. */
final class ChangesPerSong extends PeriodIndicator
{
    public function id(): string
    {
        return 'changes_per_song';
    }

    public function higherIsBetter(): bool
    {
        return false;
    }

    protected function precision(): int
    {
        return 1;
    }

    protected function measure(Period $period, StudioFacts $facts, CarbonImmutable $now): array
    {
        $songs = $this->approvedIn($period, $facts);
        $changes = array_map(fn (SongFact $song): int => $song->changesBeforeApproval, $songs);

        return [
            'value' => $songs === [] ? null : $this->round(array_sum($changes) / count($songs)),
            'hits' => null,
            'inputs' => count($songs),
            'contributors' => $this->songContributors($songs),
        ];
    }
}
