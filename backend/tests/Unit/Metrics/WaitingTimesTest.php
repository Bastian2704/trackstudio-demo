<?php

declare(strict_types=1);

use App\Enums\PeriodType;
use App\Metrics\Period;
use App\Metrics\ProducerWaitFact;
use App\Metrics\ResponseFact;
use App\Metrics\StudioFacts;
use App\Metrics\WaitingTimes;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-107 — ¿A quién se espera? (U4-U5)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-107.md §3.3 y §4. Sin base de datos. El periodo
| es diciembre de 2026.
|
*/

/** Respuesta del artista en `$hasta`, tras `$segundos` de espera. */
function esperaAlArtista(string $hasta, int $segundos): ResponseFact
{
    $fin = CarbonImmutable::parse($hasta);

    return new ResponseFact(
        versionId: 'version-1',
        versionNumber: 1,
        songId: 'song-1',
        songName: 'Faro',
        productionId: 'prod-neon',
        productionName: 'Neón',
        artistId: 'artist-pumas',
        artistName: 'Los Pumas',
        verifiedAt: $fin->subSeconds($segundos),
        decidedAt: $fin,
    );
}

/** Versión nueva del productor en `$hasta`, `$segundos` después de que le pidieran cambios. */
function esperaAlProductor(string $hasta, int $segundos): ProducerWaitFact
{
    $fin = CarbonImmutable::parse($hasta);

    return new ProducerWaitFact(requestedAt: $fin->subSeconds($segundos), answeredAt: $fin);
}

/**
 * @param  list<ResponseFact>  $artista
 * @param  list<ProducerWaitFact>  $productor
 * @return array<string, mixed>
 */
function esperasDeDiciembre(array $artista, array $productor): array
{
    return WaitingTimes::compute(
        Period::containing(PeriodType::Month, CarbonImmutable::parse('2026-12-14T15:42:00Z')),
        new StudioFacts(songs: [], productions: [], responses: $artista, verifiedVersions: [], producerWaits: $productor),
    );
}

/*
| U4 — Media de los tramos que terminan en el periodo
*/

it('da la media y la proporción de cada espera', function (): void {
    $esperas = esperasDeDiciembre(
        [esperaAlArtista('2026-12-05T15:00:00Z', 30 * 3600), esperaAlArtista('2026-12-06T15:00:00Z', 32 * 3600)],
        [esperaAlProductor('2026-12-07T15:00:00Z', 19 * 3600)],
    );

    expect($esperas)->toEqual([
        'artist' => ['hours' => 31.0, 'inputs' => 2, 'share' => 62],
        'producer' => ['hours' => 19.0, 'inputs' => 1, 'share' => 38],
    ])
        ->and(array_keys($esperas))->toBe(['artist', 'producer']);
});

it('cuenta el tramo entero en el periodo en que termina', function (): void {
    // El 1 de diciembre a las 04:59 UTC todavía es 30 de noviembre en Guayaquil.
    $esperas = esperasDeDiciembre(
        [esperaAlArtista('2026-12-01T05:00:00Z', 48 * 3600), esperaAlArtista('2026-12-01T04:59:00Z', 3600)],
        [esperaAlProductor('2026-12-02T15:00:00Z', 72 * 3600), esperaAlProductor('2026-11-20T15:00:00Z', 3600)],
    );

    expect($esperas['artist']['hours'])->toEqual(48)
        ->and($esperas['artist']['inputs'])->toBe(1)
        ->and($esperas['producer']['hours'])->toEqual(72)
        ->and($esperas['producer']['inputs'])->toBe(1);
});

it('redondea al final y no en cada tramo', function (): void {
    // 1,04 h, 1,04 h y 1,08 h: la media es 1,053. Redondeando cada una saldría 1,0.
    $segundos = [3744, 3744, 3888];
    $esperas = esperasDeDiciembre(
        array_map(fn (int $s): ResponseFact => esperaAlArtista('2026-12-05T15:00:00Z', $s), $segundos),
        array_map(fn (int $s): ProducerWaitFact => esperaAlProductor('2026-12-05T15:00:00Z', $s), $segundos),
    );

    expect($esperas['artist']['hours'])->toEqual(1.1)
        ->and($esperas['producer']['hours'])->toEqual(1.1);
});

/*
| U5 — Proporción
*/

it('no da proporción sin las dos medias', function (array $artista, array $productor, ?float $horasArtista, ?float $horasProductor): void {
    $esperas = esperasDeDiciembre(
        array_map(fn (int $s): ResponseFact => esperaAlArtista('2026-12-05T15:00:00Z', $s), $artista),
        array_map(fn (int $s): ProducerWaitFact => esperaAlProductor('2026-12-05T15:00:00Z', $s), $productor),
    );

    expect($esperas['artist']['share'])->toBeNull()
        ->and($esperas['producer']['share'])->toBeNull();

    // `toEqual` daría por iguales un 0 y un nulo.
    foreach (['artist' => $horasArtista, 'producer' => $horasProductor] as $quien => $horas) {
        expect($esperas[$quien]['hours'] === null)->toBe($horas === null)
            ->and($esperas[$quien]['hours'])->toEqual($horas);
    }
})->with([
    'falta el productor' => [[7200], [], 2.0, null],
    'falta el artista' => [[], [7200], null, 2.0],
    'faltan los dos' => [[], [], null, null],
    'las dos son 0' => [[0], [0], 0.0, 0.0],
]);

it('reparte 100 entre los dos', function (int $artista, int $productor, int $parteArtista, int $parteProductor): void {
    $esperas = esperasDeDiciembre(
        [esperaAlArtista('2026-12-05T15:00:00Z', $artista)],
        [esperaAlProductor('2026-12-05T15:00:00Z', $productor)],
    );

    expect($esperas['artist']['share'])->toBe($parteArtista)
        ->and($esperas['producer']['share'])->toBe($parteProductor);
})->with([
    // 12,5 y 87,5: redondear los dos daría 101.
    'los dos redondean hacia arriba' => [3600, 7 * 3600, 13, 87],
    // 0,04 h y 0,12 h: con las horas redondeadas saldría 0 y 100.
    'usa las medias sin redondear' => [144, 432, 25, 75],
]);
