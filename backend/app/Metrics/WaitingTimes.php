<?php

declare(strict_types=1);

namespace App\Metrics;

/**
 * Cuánto se espera de media al artista (de verificar a decidir) y al productor
 * (de pedir cambios a la versión siguiente).
 *
 * @phpstan-type Waiting array{hours: ?float, inputs: int, share: ?int}
 */
final class WaitingTimes
{
    private const MS_PER_HOUR = 3_600_000;

    /** @return array{artist: Waiting, producer: Waiting} */
    public static function compute(Period $period, StudioFacts $facts): array
    {
        $artist = [];
        $producer = [];

        // Cada espera cuenta entera en el periodo en que termina, aunque empezara antes.
        foreach ($facts->responses as $response) {
            if ($period->contains($response->decidedAt)) {
                $artist[] = $response->verifiedAt->diffInMilliseconds($response->decidedAt, true);
            }
        }

        foreach ($facts->producerWaits as $wait) {
            if ($period->contains($wait->answeredAt)) {
                $producer[] = $wait->requestedAt->diffInMilliseconds($wait->answeredAt, true);
            }
        }

        $artistMean = self::mean($artist);
        $producerMean = self::mean($producer);

        // Sin los dos lados no hay con qué comparar.
        $artistShare = $artistMean === null || $producerMean === null || $artistMean + $producerMean <= 0
            ? null
            : (int) round($artistMean * 100 / ($artistMean + $producerMean));

        return [
            'artist' => ['hours' => self::hours($artistMean), 'inputs' => count($artist), 'share' => $artistShare],
            'producer' => [
                'hours' => self::hours($producerMean),
                'inputs' => count($producer),
                // El resto hasta 100: redondear los dos por separado podría sumar 101.
                'share' => $artistShare === null ? null : 100 - $artistShare,
            ],
        ];
    }

    /** @param  list<float>  $milliseconds */
    private static function mean(array $milliseconds): ?float
    {
        return $milliseconds === [] ? null : array_sum($milliseconds) / count($milliseconds);
    }

    private static function hours(?float $milliseconds): ?float
    {
        return $milliseconds === null ? null : round($milliseconds / self::MS_PER_HOUR, 1);
    }
}
