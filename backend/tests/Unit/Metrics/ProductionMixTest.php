<?php

declare(strict_types=1);

use App\Enums\PeriodType;
use App\Enums\ProductionFormat;
use App\Metrics\Period;
use App\Metrics\ProductionFact;
use App\Metrics\ProductionMix;
use App\Metrics\SongFact;
use App\Metrics\StudioFacts;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-109 — Qué formatos se terminan y cuánto trabajo llevan (U1-U3)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-109.md §3.1 y §4. Sin base de datos: los hechos
| se construyen a mano. El periodo va del 1 de julio al 31 de diciembre de 2026.
|
*/

function produccionTerminada(string $id, ProductionFormat $formato, string $creada, ?string $terminada): ProductionFact
{
    return new ProductionFact(
        productionId: $id,
        productionName: $id,
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        dueDate: null,
        finishedOn: $terminada,
        songsTotal: 1,
        songsApprovedNow: 1,
        isOverdueNow: false,
        format: $formato,
        createdOn: $creada,
    );
}

/** @return list<SongFact> Una canción por cada número de cambios. */
function cancionesConCambios(string $produccion, int ...$cambios): array
{
    return array_map(fn (int $cuantos, int $indice): SongFact => new SongFact(
        songId: "{$produccion}-{$indice}",
        songName: "Canción {$indice}",
        productionId: $produccion,
        productionName: $produccion,
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        firstApprovedAt: CarbonImmutable::parse('2026-12-01T15:00:00Z'),
        changesBeforeApproval: $cuantos,
    ), $cambios, array_keys($cambios));
}

/**
 * @param  list<ProductionFact>  $producciones
 * @param  list<SongFact>  $canciones
 * @return array<string, array{format: string, finished: int, avg_changes_per_song: ?float, avg_days: ?int}>
 */
function mezclaDeFormatos(array $producciones, array $canciones = []): array
{
    $meses = Period::containing(PeriodType::Month, CarbonImmutable::parse('2026-12-14T15:42:00Z'))->lastN(6);

    return array_column(ProductionMix::build(new StudioFacts($canciones, $producciones, [], []), $meses[0], $meses[5]), null, 'format');
}

/*
| U1 — Cifras por formato
*/

it('resume cada formato', function (): void {
    $mezcla = mezclaDeFormatos(
        [
            produccionTerminada('single', ProductionFormat::Sencillo, '2026-12-01', '2026-12-08'),
            produccionTerminada('ep-corto', ProductionFormat::Ep, '2026-11-01', '2026-11-11'),
            produccionTerminada('ep-largo', ProductionFormat::Ep, '2026-10-01', '2026-10-22'),
            produccionTerminada('disco', ProductionFormat::Album, '2026-05-01', '2026-08-09'),
        ],
        [
            ...cancionesConCambios('single', 2),
            ...cancionesConCambios('ep-corto', 3),
            ...cancionesConCambios('ep-largo', 0, 0, 0),
            ...cancionesConCambios('disco', 1, 2, 1, 1),
            // De una producción sin terminar: no entra en ningún formato.
            ...cancionesConCambios('a-medias', 9),
        ],
    );

    expect(array_keys($mezcla))->toBe(['sencillo', 'ep', 'album'])
        ->and($mezcla['sencillo'])->toEqual(['format' => 'sencillo', 'finished' => 1, 'avg_changes_per_song' => 2.0, 'avg_days' => 7])
        // 3 cambios entre 4 canciones; por producción saldría 1,5. Los días: 10 y 21, que dan 15,5.
        ->and($mezcla['ep'])->toEqual(['format' => 'ep', 'finished' => 2, 'avg_changes_per_song' => 0.8, 'avg_days' => 16])
        ->and($mezcla['album'])->toEqual(['format' => 'album', 'finished' => 1, 'avg_changes_per_song' => 1.3, 'avg_days' => 100]);
});

/*
| U2 — Solo lo terminado en el periodo
*/

it('solo cuenta lo terminado en el periodo', function (?string $terminada, int $cuenta): void {
    $mezcla = mezclaDeFormatos(
        [produccionTerminada('ep', ProductionFormat::Ep, '2026-06-01', $terminada)],
        cancionesConCambios('ep', 1),
    );

    expect($mezcla['ep']['finished'])->toBe($cuenta)
        ->and($mezcla['ep']['avg_changes_per_song'] === null)->toBe($cuenta === 0);
})->with([
    'el primer día' => ['2026-07-01', 1],
    'el último día' => ['2026-12-31', 1],
    'el día anterior' => ['2026-06-30', 0],
    'el día siguiente' => ['2027-01-01', 0],
    'sin terminar' => [null, 0],
]);

/*
| U3 — Vacío y el mismo día
*/

it('sin terminadas deja los tres formatos en cero', function (): void {
    $vacio = fn (string $formato): array => ['format' => $formato, 'finished' => 0, 'avg_changes_per_song' => null, 'avg_days' => null];

    // `toBe`: una media 0 en lugar de nula diría que no llevó trabajo.
    expect(array_values(mezclaDeFormatos([])))->toBe([$vacio('sencillo'), $vacio('ep'), $vacio('album')]);
});

it('crear y terminar el mismo día son 0 días', function (): void {
    $mezcla = mezclaDeFormatos(
        [produccionTerminada('single', ProductionFormat::Sencillo, '2026-12-08', '2026-12-08')],
        cancionesConCambios('single', 0),
    );

    expect($mezcla['sencillo']['avg_days'])->toBe(0)
        ->and($mezcla['sencillo']['avg_changes_per_song'])->not->toBeNull()->toEqual(0);
});
