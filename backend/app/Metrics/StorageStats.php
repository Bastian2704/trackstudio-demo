<?php

declare(strict_types=1);

namespace App\Metrics;

/**
 * Qué producciones y qué artistas ocupan más espacio.
 *
 * @phpstan-type Others array{count: int, bytes: int}
 */
final class StorageStats
{
    /** 100 GB. Es una referencia para la pantalla: no impide subir más. */
    public const QUOTA_BYTES = 100 * 1024 ** 3;

    private const TOP = 5;

    /**
     * @param  list<ProductionStorageFact>  $usages
     * @return array{
     *     by_production: array{items: list<array{id: string, name: string, artist: array{id: string, name: string}, bytes: int}>, others: Others},
     *     by_artist: array{items: list<array{id: string, name: string, bytes: int}>, others: Others},
     * }
     */
    public static function top(array $usages): array
    {
        $productions = [];
        $artists = [];

        foreach ($usages as $usage) {
            $productions[] = [
                'id' => $usage->productionId,
                'name' => $usage->productionName,
                'artist' => ['id' => $usage->artistId, 'name' => $usage->artistName],
                'bytes' => $usage->bytes,
            ];

            // Por id y no por nombre: dos artistas pueden llamarse igual.
            $artists[$usage->artistId] ??= ['id' => $usage->artistId, 'name' => $usage->artistName, 'bytes' => 0];
            $artists[$usage->artistId]['bytes'] += $usage->bytes;
        }

        return ['by_production' => self::rank($productions), 'by_artist' => self::rank(array_values($artists))];
    }

    /**
     * Las que más ocupan y, aparte, cuántas quedan fuera y cuánto suman.
     *
     * @template T of array{id: string, name: string, bytes: int, ...}
     *
     * @param  list<T>  $rows
     * @return array{items: list<T>, others: Others}
     */
    private static function rank(array $rows): array
    {
        $rows = array_values(array_filter($rows, fn (array $row): bool => $row['bytes'] > 0));
        usort($rows, fn (array $a, array $b): int => [$b['bytes'], $a['name'], $a['id']] <=> [$a['bytes'], $b['name'], $b['id']]);
        $others = array_slice($rows, self::TOP);

        return [
            'items' => array_slice($rows, 0, self::TOP),
            'others' => ['count' => count($others), 'bytes' => array_sum(array_column($others, 'bytes'))],
        ];
    }
}
