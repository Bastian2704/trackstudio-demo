<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/** Horas de media entre que una versión queda verificada y el artista la decide. */
final class ArtistResponseTime extends PeriodIndicator
{
    private const MS_PER_HOUR = 3_600_000;

    public function id(): string
    {
        return 'artist_response_time';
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
        $milliseconds = [];
        $rows = [];

        foreach ($facts->responses as $response) {
            if (! $period->contains($response->decidedAt)) {
                continue;
            }

            $ms = $response->verifiedAt->diffInMilliseconds($response->decidedAt, true);
            $milliseconds[] = $ms;
            $rows[] = [
                'version' => ['id' => $response->versionId, 'number' => $response->versionNumber],
                'song' => ['id' => $response->songId, 'name' => $response->songName],
                'production' => ['id' => $response->productionId, 'name' => $response->productionName],
                'artist' => ['id' => $response->artistId, 'name' => $response->artistName],
                'hours' => $this->round($ms / self::MS_PER_HOUR),
                'decided_at' => $response->decidedAt->toIso8601String(),
            ];
        }

        usort($rows, fn (array $a, array $b): int => [$b['hours'], $a['decided_at'], $a['version']['id']]
            <=> [$a['hours'], $b['decided_at'], $b['version']['id']]);

        return [
            // Se promedian los milisegundos y se redondea al final: redondear cada respuesta desvía la media.
            'value' => $milliseconds === [] ? null : $this->round(array_sum($milliseconds) / count($milliseconds) / self::MS_PER_HOUR),
            'hits' => null,
            'inputs' => count($milliseconds),
            'contributors' => $rows,
        ];
    }
}
