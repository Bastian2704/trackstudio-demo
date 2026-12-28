<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ProductionFormat;
use Carbon\CarbonImmutable;

/** Cuántas producciones de cada formato se terminaron y cuánto trabajo llevaron. */
final class ProductionMix
{
    /** @return list<array{format: string, finished: int, avg_changes_per_song: ?float, avg_days: ?int}> */
    public static function build(StudioFacts $facts, Period $first, Period $last): array
    {
        $from = $first->start->toDateString();
        $to = $last->end->toDateString();

        $finished = array_filter(
            $facts->productions,
            fn (ProductionFact $production): bool => $production->finishedOn !== null
                && $production->finishedOn >= $from
                && $production->finishedOn <= $to,
        );

        $changes = [];
        foreach ($facts->songs as $song) {
            $changes[$song->productionId][] = $song->changesBeforeApproval;
        }

        // Los tres formatos salen siempre, aunque no se haya terminado ninguno.
        return array_map(
            fn (ProductionFormat $format): array => self::summarize(
                $format,
                array_filter($finished, fn (ProductionFact $production): bool => $production->format === $format),
                $changes,
            ),
            ProductionFormat::cases(),
        );
    }

    /**
     * @param  array<int, ProductionFact>  $productions
     * @param  array<string, list<int>>  $changes  Cambios de cada canción, por producción.
     * @return array{format: string, finished: int, avg_changes_per_song: ?float, avg_days: ?int}
     */
    private static function summarize(ProductionFormat $format, array $productions, array $changes): array
    {
        $songChanges = [];
        $days = [];

        foreach ($productions as $production) {
            // Se juntan todas las canciones: así un álbum pesa más que un sencillo.
            $songChanges = [...$songChanges, ...$changes[$production->productionId] ?? []];

            if ($production->createdOn !== null && $production->finishedOn !== null) {
                $days[] = CarbonImmutable::parse($production->createdOn)->diffInDays(CarbonImmutable::parse($production->finishedOn));
            }
        }

        return [
            'format' => $format->value,
            'finished' => count($productions),
            'avg_changes_per_song' => $songChanges === [] ? null : round(array_sum($songChanges) / count($songChanges), 1),
            'avg_days' => $days === [] ? null : (int) round(array_sum($days) / count($days)),
        ];
    }
}
