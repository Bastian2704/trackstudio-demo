<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\DeliveryBucket;
use App\Enums\DeliveryState;
use Carbon\CarbonImmutable;

/**
 * Las producciones sin terminar hoy, con su plazo y su proyección.
 *
 * @phpstan-type Delivery array{
 *     id: string,
 *     name: string,
 *     artist: array{id: string, name: string},
 *     due_date: string,
 *     bucket: string,
 *     state: string,
 *     songs_total: int,
 *     songs_approved: int,
 *     songs_pending: int,
 *     forecast: array{days_elapsed: ?int, pace_per_week: ?float, estimated_finish: ?string, days_from_due: ?int},
 * }
 */
final class Deliveries
{
    /**
     * @param  list<ProductionFact>  $productions
     * @return array{counts: array<string, int>, productions: list<Delivery>, undated: list<array{id: string, name: string}>}
     */
    public static function build(array $productions, string $today): array
    {
        $counts = array_fill_keys(array_column(DeliveryBucket::cases(), 'value'), 0);
        $dated = [];
        $undated = [];

        foreach ($productions as $production) {
            if ($production->songsTotal > 0 && $production->songsApprovedNow >= $production->songsTotal) {
                continue;
            }

            if ($production->dueDate === null) {
                $undated[] = ['id' => $production->productionId, 'name' => $production->productionName];

                continue;
            }

            $delivery = self::delivery($production, $production->dueDate, $today);
            $counts[$delivery['bucket']]++;
            $dated[] = $delivery;
        }

        $rank = array_flip(array_column(DeliveryState::cases(), 'value'));
        usort($dated, fn (array $a, array $b): int => [$rank[$a['state']], $a['due_date'], $a['name'], $a['id']]
            <=> [$rank[$b['state']], $b['due_date'], $b['name'], $b['id']]);
        usort($undated, fn (array $a, array $b): int => [$a['name'], $a['id']] <=> [$b['name'], $b['id']]);

        return ['counts' => $counts, 'productions' => $dated, 'undated' => $undated];
    }

    /** @return Delivery */
    private static function delivery(ProductionFact $production, string $dueDate, string $today): array
    {
        $forecast = DeliveryForecast::compute(
            $dueDate,
            $today,
            $production->songsTotal,
            $production->songsApprovedNow,
            $production->firstVerifiedOn,
        );

        return [
            'id' => $production->productionId,
            'name' => $production->productionName,
            'artist' => ['id' => $production->artistId, 'name' => $production->artistName],
            'due_date' => $dueDate,
            'bucket' => self::bucket($production, $dueDate, $today)->value,
            'state' => $forecast->state->value,
            'songs_total' => $production->songsTotal,
            'songs_approved' => $production->songsApprovedNow,
            'songs_pending' => $production->songsTotal - $production->songsApprovedNow,
            'forecast' => [
                'days_elapsed' => $forecast->daysElapsed,
                'pace_per_week' => $forecast->pacePerWeek,
                'estimated_finish' => $forecast->estimatedFinish,
                'days_from_due' => $forecast->daysFromDue,
            ],
        ];
    }

    /** Días corridos desde hoy, no la semana natural. */
    private static function bucket(ProductionFact $production, string $dueDate, string $today): DeliveryBucket
    {
        $day = CarbonImmutable::parse($today);

        return match (true) {
            $production->isOverdueNow => DeliveryBucket::Overdue,
            $dueDate <= $day->addDays(2)->toDateString() => DeliveryBucket::TwoDays,
            $dueDate <= $day->addDays(7)->toDateString() => DeliveryBucket::ThisWeek,
            default => DeliveryBucket::Later,
        };
    }
}
