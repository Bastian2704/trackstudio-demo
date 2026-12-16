<?php

declare(strict_types=1);

namespace App\Metrics;

/** Elige el indicador que más mejoró y el que más empeoró respecto al periodo anterior. */
final class WrittenSummary
{
    /**
     * @param  list<array{id: string, higher_is_better: bool, previous: int|float|null, variation: int|float|null, ...}>  $rows
     * @return array{improved: ?array{id: string, variation: int|float}, worsened: ?array{id: string, variation: int|float}}
     */
    public static function pick(array $rows): array
    {
        $improved = null;
        $worsened = null;
        $best = 0.0;
        $worst = 0.0;

        foreach ($rows as $row) {
            $variation = $row['variation'];
            if ($variation === null || $row['previous'] === null || (float) $variation === 0.0) {
                continue;
            }

            // Cambio relativo, para comparar porcentajes con horas; desde 0, cualquier cambio cuenta como un 100 %.
            $relative = (float) $row['previous'] === 0.0
                ? ($variation > 0 ? 1.0 : -1.0)
                : $variation / abs($row['previous']);
            $score = $row['higher_is_better'] ? $relative : -$relative;

            // Comparación estricta: en un empate se queda el primero de la lista.
            if ($score > $best) {
                $best = $score;
                $improved = ['id' => $row['id'], 'variation' => $variation];
            }
            if ($score < $worst) {
                $worst = $score;
                $worsened = ['id' => $row['id'], 'variation' => $variation];
            }
        }

        return ['improved' => $improved, 'worsened' => $worsened];
    }
}
