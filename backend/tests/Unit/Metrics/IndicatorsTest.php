<?php

declare(strict_types=1);

use App\Enums\PeriodType;
use App\Metrics\ApprovedWithoutChanges;
use App\Metrics\ArtistResponseTime;
use App\Metrics\ChangesPerSong;
use App\Metrics\Indicator;
use App\Metrics\Indicators;
use App\Metrics\OnTimeDeliveries;
use App\Metrics\Period;
use App\Metrics\ProductionFact;
use App\Metrics\ResponseFact;
use App\Metrics\SongFact;
use App\Metrics\StudioFacts;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-105 — Los cuatro indicadores (U3-U7)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.2, §3.3 y §4. Sin base de datos: los
| hechos se construyen a mano. «Ahora» es el lunes 14 de diciembre de 2026 a
| las 10:42 en Guayaquil, y el periodo, diciembre.
|
| Los valores en horas y cambios se comparan con `toEqual`: 26.0 y 26 son el
| mismo número (spec §3.3 regla 2).
|
*/

const AHORA_DE_INDICADORES = '2026-12-14T15:42:00Z';

function ahoraDeIndicadores(): CarbonImmutable
{
    return CarbonImmutable::parse(AHORA_DE_INDICADORES);
}

function diciembreDeIndicadores(): Period
{
    return Period::containing(PeriodType::Month, ahoraDeIndicadores());
}

function cancionHecha(string $nombre, ?string $aprobadaEn, int $cambios = 0): SongFact
{
    return new SongFact(
        songId: "song-{$nombre}",
        songName: $nombre,
        productionId: 'prod-raices',
        productionName: 'Raíces',
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        firstApprovedAt: $aprobadaEn === null ? null : CarbonImmutable::parse($aprobadaEn),
        changesBeforeApproval: $cambios,
    );
}

/** `$terminada` es la fecha de fin (`Y-m-d`) o null. Con 0 canciones nunca está terminada. */
function produccionHecha(string $nombre, ?string $vence, ?string $terminada, int $canciones = 2): ProductionFact
{
    return new ProductionFact(
        productionId: "prod-{$nombre}",
        productionName: $nombre,
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        dueDate: $vence,
        finishedOn: $terminada,
        songsTotal: $canciones,
        songsApprovedNow: $terminada === null ? 0 : $canciones,
        isOverdueNow: false,
    );
}

/** Decisión tomada en `$decididaEn`, `$segundos` después de verificar la versión. */
function respuestaHecha(string $id, string $decididaEn, int $segundos): ResponseFact
{
    $decidida = CarbonImmutable::parse($decididaEn);

    return new ResponseFact(
        versionId: "version-{$id}",
        versionNumber: 1,
        songId: "song-{$id}",
        songName: $id,
        productionId: 'prod-raices',
        productionName: 'Raíces',
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        verifiedAt: $decidida->subSeconds($segundos),
        decidedAt: $decidida,
    );
}

/**
 * @param  list<SongFact>  $canciones
 * @param  list<ProductionFact>  $producciones
 * @param  list<ResponseFact>  $respuestas
 */
function hechosDeIndicadores(array $canciones = [], array $producciones = [], array $respuestas = []): StudioFacts
{
    return new StudioFacts(songs: $canciones, productions: $producciones, responses: $respuestas, verifiedVersions: []);
}

/**
 * Hechos de agosto a diciembre de 2026, con julio vacío. El mes `k` (agosto = 1,
 * diciembre = 5) tiene `k` canciones aprobadas el día 10 (la j-ésima con j−1
 * cambios), `k` producciones que vencen el 5 (solo la primera terminó a tiempo)
 * y `k` respuestas de `k + 0,5` horas.
 */
function hechosDeCincoMeses(): StudioFacts
{
    $canciones = [];
    $producciones = [];
    $respuestas = [];

    foreach (['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'] as $indice => $mes) {
        $k = $indice + 1;
        foreach (range(1, $k) as $j) {
            $canciones[] = cancionHecha("{$mes}-{$j}", "{$mes}-10T15:00:00Z", $j - 1);
            $producciones[] = produccionHecha("{$mes}-{$j}", "{$mes}-05", $j === 1 ? "{$mes}-05" : "{$mes}-08");
            $respuestas[] = respuestaHecha("{$mes}-{$j}", "{$mes}-10T15:00:00Z", (int) (($k + 0.5) * 3600));
        }
    }

    return hechosDeIndicadores($canciones, $producciones, $respuestas);
}

/**
 * @param  list<array<string, mixed>>  $contribuyentes
 * @return list<mixed>
 */
function idsDe(array $contribuyentes, string $clave): array
{
    return array_map(fn (array $contribuyente): mixed => $contribuyente[$clave]['id'], $contribuyentes);
}

// U3
it('cuenta las entregas a tiempo del periodo', function () {
    $hechos = hechosDeIndicadores(producciones: [
        produccionHecha('a-tiempo', '2026-12-05', '2026-12-05'),
        produccionHecha('un-dia-tarde', '2026-12-10', '2026-12-11'),
        produccionHecha('sin-terminar-vencida', '2026-12-12', null),
        produccionHecha('sin-canciones', '2026-12-09', null, 0),
        produccionHecha('vence-hoy', '2026-12-14', null),
        produccionHecha('vence-hoy-terminada', '2026-12-14', '2026-12-13'),
        produccionHecha('sin-terminar-futura', '2026-12-20', null),
        produccionHecha('adelantada', '2026-12-20', '2026-12-03'),
        produccionHecha('de-noviembre', '2026-11-15', '2026-11-20'),
        produccionHecha('sin-fecha', null, '2026-12-02'),
    ]);

    $resultado = (new OnTimeDeliveries)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->hits)->toBe(2)
        ->and($resultado->inputs)->toBe(5)
        ->and($resultado->value)->toBe(40)
        ->and(idsDe($resultado->contributors, 'production'))
        ->toBe(['prod-sin-canciones', 'prod-sin-terminar-vencida', 'prod-un-dia-tarde'])
        ->and(array_column($resultado->contributors, 'days_late'))->toBe([5, 2, 1]);

    $sinCanciones = $resultado->contributors[0];
    expect(array_keys($sinCanciones))->toEqualCanonicalizing(['production', 'artist', 'due_date', 'finished_on', 'days_late'])
        ->and($sinCanciones['production'])->toBe(['id' => 'prod-sin-canciones', 'name' => 'sin-canciones'])
        ->and($sinCanciones['artist'])->toBe(['id' => 'artist-ana', 'name' => 'Ana Vega'])
        ->and($sinCanciones['due_date'])->toBe('2026-12-09')
        ->and($sinCanciones['finished_on'])->toBeNull()
        ->and($resultado->contributors[2]['finished_on'])->toBe('2026-12-11');
});

// U4
it('cuenta las aprobadas sin cambios por su primera aprobación', function () {
    $hechos = hechosDeIndicadores(canciones: [
        cancionHecha('limpia-1', '2026-12-03T15:00:00Z'),
        cancionHecha('limpia-2', '2026-12-05T15:00:00Z'),
        cancionHecha('con-dos', '2026-12-08T15:00:00Z', 2),
        cancionHecha('de-noviembre', '2026-11-20T15:00:00Z'),
        cancionHecha('sin-aprobar', null, 1),
    ]);

    $resultado = (new ApprovedWithoutChanges)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->hits)->toBe(2)
        ->and($resultado->inputs)->toBe(3)
        ->and($resultado->value)->toBe(67)
        ->and(idsDe($resultado->contributors, 'song'))->toBe(['song-con-dos'])
        ->and($resultado->contributors[0]['changes'])->toBe(2)
        ->and(array_keys($resultado->contributors[0]))
        ->toEqualCanonicalizing(['song', 'production', 'artist', 'changes', 'approved_at']);
});

// U5
it('da la media de respuesta en horas con un decimal', function () {
    $hechos = hechosDeIndicadores(respuestas: [
        respuestaHecha('una-hora', '2026-12-02T15:00:00Z', 3600),
        respuestaHecha('dos-horas', '2026-12-03T15:00:00Z', 7200),
        respuestaHecha('dos-y-media', '2026-12-04T15:00:00Z', 9000),
        respuestaHecha('de-noviembre', '2026-11-20T15:00:00Z', 36000),
    ]);

    $resultado = (new ArtistResponseTime)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    // 5,5 h / 3 = 1,833… → 1,8. Redondear cada respuesta a la hora daría 2,0.
    expect($resultado->value)->toEqual(1.8)
        ->and($resultado->inputs)->toBe(3)
        ->and($resultado->hits)->toBeNull()
        ->and($resultado->previous)->toEqual(10.0)
        ->and($resultado->previousInputs)->toBe(1)
        ->and(idsDe($resultado->contributors, 'version'))
        ->toBe(['version-dos-y-media', 'version-dos-horas', 'version-una-hora'])
        ->and(array_column($resultado->contributors, 'hours'))->toEqual([2.5, 2.0, 1.0])
        ->and(array_keys($resultado->contributors[0]))
        ->toEqualCanonicalizing(['version', 'song', 'production', 'artist', 'hours', 'decided_at']);
});

it('promedia los milisegundos y redondea al final', function () {
    // 4 × 1,04 h + 1,24 h = 5,4 h / 5 = 1,08 → 1,1. Redondeando cada una: 4 × 1,0 + 1,2 = 5,2 / 5 = 1,04 → 1,0.
    $hechos = hechosDeIndicadores(respuestas: [
        respuestaHecha('a', '2026-12-02T15:00:00Z', 3744),
        respuestaHecha('b', '2026-12-03T15:00:00Z', 3744),
        respuestaHecha('c', '2026-12-04T15:00:00Z', 3744),
        respuestaHecha('d', '2026-12-05T15:00:00Z', 3744),
        respuestaHecha('e', '2026-12-06T15:00:00Z', 4464),
    ]);

    $resultado = (new ArtistResponseTime)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->value)->toEqual(1.1);
});

// U6
it('da la media de cambios por canción con un decimal', function () {
    $hechos = hechosDeIndicadores(canciones: [
        cancionHecha('sin-cambios', '2026-12-03T15:00:00Z'),
        cancionHecha('un-cambio', '2026-12-04T15:00:00Z', 1),
        cancionHecha('tres-cambios', '2026-12-05T15:00:00Z', 3),
        cancionHecha('de-noviembre', '2026-11-20T15:00:00Z', 5),
    ]);

    $resultado = (new ChangesPerSong)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->value)->toEqual(1.3)
        ->and($resultado->inputs)->toBe(3)
        ->and($resultado->hits)->toBeNull()
        ->and(idsDe($resultado->contributors, 'song'))->toBe(['song-tres-cambios', 'song-un-cambio', 'song-sin-cambios'])
        ->and(array_column($resultado->contributors, 'changes'))->toBe([3, 1, 0]);
});

// U7
it('da la tendencia de 6 periodos, el anterior y la variación', function (string $clase, array $tendencia, int $precision) {
    /** @var Indicator $indicador */
    $indicador = new $clase;
    $resultado = $indicador->compute(diciembreDeIndicadores(), hechosDeCincoMeses(), ahoraDeIndicadores());

    expect($resultado->trend)->toHaveCount(6)
        ->and(array_column($resultado->trend, 'start'))
        ->toBe(['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'])
        ->and(array_column($resultado->trend, 'value'))->toEqual($tendencia)
        ->and($resultado->trend[0]['value'])->toBeNull()
        ->and($resultado->value)->toEqual($tendencia[5])
        ->and($resultado->previous)->toEqual($tendencia[4])
        ->and($resultado->variation)->toEqual(round($tendencia[5] - $tendencia[4], $precision));
})->with([
    'entregadas a tiempo' => [OnTimeDeliveries::class, [null, 100, 50, 33, 25, 20], 0],
    'aprobadas sin cambios' => [ApprovedWithoutChanges::class, [null, 100, 50, 33, 25, 20], 0],
    'respuesta del artista' => [ArtistResponseTime::class, [null, 1.5, 2.5, 3.5, 4.5, 5.5], 1],
    'cambios por canción' => [ChangesPerSong::class, [null, 0.0, 0.5, 1.0, 1.5, 2.0], 1],
]);

it('calcula la variación sobre los valores ya redondeados', function () {
    // Diciembre: 31,44 h → 31,4. Noviembre: 25,96 h → 26,0. Sin redondear, 5,48 → 5,5.
    $hechos = hechosDeIndicadores(respuestas: [
        respuestaHecha('diciembre', '2026-12-03T15:00:00Z', (int) (31.44 * 3600)),
        respuestaHecha('noviembre', '2026-11-20T15:00:00Z', (int) (25.96 * 3600)),
    ]);

    $resultado = (new ArtistResponseTime)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->value)->toEqual(31.4)
        ->and($resultado->previous)->toEqual(26.0)
        ->and($resultado->variation)->toEqual(5.4);
});

it('deja la variación nula si falta un lado', function () {
    $hechos = hechosDeIndicadores(respuestas: [respuestaHecha('diciembre', '2026-12-03T15:00:00Z', 7200)]);

    $resultado = (new ArtistResponseTime)->compute(diciembreDeIndicadores(), $hechos, ahoraDeIndicadores());

    expect($resultado->value)->toEqual(2.0)
        ->and($resultado->previous)->toBeNull()
        ->and($resultado->previousInputs)->toBe(0)
        ->and($resultado->variation)->toBeNull();
});

it('da valor nulo y no cero cuando no hay datos', function (string $clase) {
    /** @var Indicator $indicador */
    $indicador = new $clase;
    $resultado = $indicador->compute(diciembreDeIndicadores(), hechosDeIndicadores(), ahoraDeIndicadores());

    expect($resultado->value)->toBeNull()
        ->and($resultado->previous)->toBeNull()
        ->and($resultado->variation)->toBeNull()
        ->and($resultado->inputs)->toBe(0)
        ->and($resultado->contributors)->toBe([])
        ->and(array_column($resultado->trend, 'value'))->toBe([null, null, null, null, null, null]);
})->with([
    'entregadas a tiempo' => [OnTimeDeliveries::class],
    'aprobadas sin cambios' => [ApprovedWithoutChanges::class],
    'respuesta del artista' => [ArtistResponseTime::class],
    'cambios por canción' => [ChangesPerSong::class],
]);

it('lista los cuatro indicadores una sola vez y en orden', function () {
    $indicadores = Indicators::all();

    expect(array_map(fn (Indicator $indicador): string => $indicador->id(), $indicadores))
        ->toBe(['on_time_deliveries', 'approved_without_changes', 'artist_response_time', 'changes_per_song'])
        ->and(array_map(fn (Indicator $indicador): bool => $indicador->higherIsBetter(), $indicadores))
        ->toBe([true, true, false, false]);
});
