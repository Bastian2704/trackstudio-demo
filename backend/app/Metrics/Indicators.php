<?php

declare(strict_types=1);

namespace App\Metrics;

/** La única lista de indicadores: de ella salen el orden de la respuesta, los desempates y las rutas. */
final class Indicators
{
    /** @return list<Indicator> */
    public static function all(): array
    {
        return [new OnTimeDeliveries, new ApprovedWithoutChanges, new ArtistResponseTime, new ChangesPerSong];
    }

    /** @return list<string> */
    public static function ids(): array
    {
        return array_map(fn (Indicator $indicator): string => $indicator->id(), self::all());
    }

    public static function find(string $id): Indicator
    {
        foreach (self::all() as $indicator) {
            if ($indicator->id() === $id) {
                return $indicator;
            }
        }

        throw new \InvalidArgumentException("Indicador desconocido: {$id}");
    }
}
