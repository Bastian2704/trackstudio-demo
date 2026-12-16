<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/**
 * Lo común a los cuatro indicadores: cada uno mide un periodo y aquí se sacan
 * de esa medida la tendencia, el periodo anterior y la variación.
 *
 * @phpstan-type Measure array{value: int|float|null, hits: ?int, inputs: int, contributors: list<array<string, mixed>>}
 */
abstract class PeriodIndicator implements Indicator
{
    private const TREND_LENGTH = 6;

    /** @return Measure */
    abstract protected function measure(Period $period, StudioFacts $facts, CarbonImmutable $now): array;

    /** Decimales del valor: 0 en los porcentajes, 1 en horas y cambios. */
    abstract protected function precision(): int;

    public function compute(Period $period, StudioFacts $facts, CarbonImmutable $now): IndicatorResult
    {
        $periods = $period->lastN(self::TREND_LENGTH);
        $measures = array_map(fn (Period $each): array => $this->measure($each, $facts, $now), $periods);
        [$previous, $current] = array_slice($measures, -2);

        return new IndicatorResult(
            value: $current['value'],
            previous: $previous['value'],
            // Sobre los valores ya redondeados, para que el valor, el anterior y la variación cuadren a la vista.
            variation: $current['value'] === null || $previous['value'] === null
                ? null
                : $this->round($current['value'] - $previous['value']),
            hits: $current['hits'],
            previousHits: $previous['hits'],
            inputs: $current['inputs'],
            previousInputs: $previous['inputs'],
            trend: array_map(
                fn (Period $each, array $measure): array => ['start' => $each->start->toDateString(), 'value' => $measure['value']],
                $periods,
                $measures,
            ),
            contributors: $current['contributors'],
        );
    }

    protected function round(float|int $value): int|float
    {
        return $this->precision() === 0 ? (int) round($value) : round($value, $this->precision());
    }

    /** Porcentaje entero de aciertos; null sin entradas, para no confundir «sin datos» con 0 %. */
    protected function percentage(int $hits, int $inputs): ?int
    {
        return $inputs === 0 ? null : (int) round($hits * 100 / $inputs);
    }

    /** @return list<SongFact> Las canciones cuya primera aprobación cae en el periodo. */
    protected function approvedIn(Period $period, StudioFacts $facts): array
    {
        return array_values(array_filter(
            $facts->songs,
            fn (SongFact $song): bool => $song->firstApprovedAt !== null && $period->contains($song->firstApprovedAt),
        ));
    }

    /**
     * @param  list<SongFact>  $songs
     * @return list<array<string, mixed>> De más a menos cambios.
     */
    protected function songContributors(array $songs): array
    {
        usort($songs, fn (SongFact $a, SongFact $b): int => [$b->changesBeforeApproval, $a->firstApprovedAt, $a->songId]
            <=> [$a->changesBeforeApproval, $b->firstApprovedAt, $b->songId]);

        return array_map(fn (SongFact $song): array => [
            'song' => ['id' => $song->songId, 'name' => $song->songName],
            'production' => ['id' => $song->productionId, 'name' => $song->productionName],
            'artist' => ['id' => $song->artistId, 'name' => $song->artistName],
            'changes' => $song->changesBeforeApproval,
            'approved_at' => $song->firstApprovedAt?->toIso8601String(),
        ], $songs);
    }
}
