<?php

declare(strict_types=1);

use App\Metrics\WrittenSummary;

/*
|--------------------------------------------------------------------------
| TS-105 — Lo que más mejoró y lo que más empeoró (U8)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.4 regla 2 y §4. Sin base de datos.
| `WrittenSummary::pick()` recibe las filas de `indicators` en el orden de
| `Indicators::all()` (solo lee `id`, `higher_is_better`, `previous` y
| `variation`) y devuelve `improved` y `worsened`.
|
*/

/**
 * Las cuatro filas en orden, con `[previous, variation]` por indicador.
 *
 * @param  array{0: int|float|null, 1: int|float|null}  $aTiempo
 * @param  array{0: int|float|null, 1: int|float|null}  $sinCambios
 * @param  array{0: int|float|null, 1: int|float|null}  $respuesta
 * @param  array{0: int|float|null, 1: int|float|null}  $cambios
 * @return list<array{id: string, higher_is_better: bool, previous: int|float|null, variation: int|float|null}>
 */
function filasDelResumen(array $aTiempo, array $sinCambios, array $respuesta, array $cambios): array
{
    $fila = fn (string $id, bool $mejorSiSube, array $valores): array => [
        'id' => $id,
        'higher_is_better' => $mejorSiSube,
        'previous' => $valores[0],
        'variation' => $valores[1],
    ];

    return [
        $fila('on_time_deliveries', true, $aTiempo),
        $fila('approved_without_changes', true, $sinCambios),
        $fila('artist_response_time', false, $respuesta),
        $fila('changes_per_song', false, $cambios),
    ];
}

// U8
it('elige lo que más mejoró y lo que más empeoró', function (array $filas, ?array $mejoro, ?array $empeoro) {
    $resumen = WrittenSummary::pick($filas);

    expect(array_keys($resumen))->toBe(['improved', 'worsened'])
        ->and($resumen['improved'])->toEqual($mejoro)
        ->and($resumen['worsened'])->toEqual($empeoro);
})->with([
    // A tiempo +5 sobre 50 = +10 %; cambios −0,5 sobre 1,0 = +50 % (bajar es mejorar).
    // Respuesta +5,4 sobre 26 = −20,8 % (subir es empeorar).
    'por mejora relativa y con el sentido de cada KPI' => [
        filasDelResumen([50, 5], [80, 0], [26.0, 5.4], [1.0, -0.5]),
        ['id' => 'changes_per_song', 'variation' => -0.5],
        ['id' => 'artist_response_time', 'variation' => 5.4],
    ],
    // Sin canciones aprobadas antes (0 %) y +10 cuenta como +100 %; a tiempo +60 sobre 40 = +150 %.
    'un anterior en 0 cuenta como 100 %' => [
        filasDelResumen([40, 60], [0, 10], [0.0, 2.0], [1.0, 0.5]),
        ['id' => 'on_time_deliveries', 'variation' => 60],
        ['id' => 'artist_response_time', 'variation' => 2.0],
    ],
    'el empate lo gana el primero en el orden' => [
        filasDelResumen([50, 10], [50, 10], [10.0, 2.0], [1.0, 0.2]),
        ['id' => 'on_time_deliveries', 'variation' => 10],
        ['id' => 'artist_response_time', 'variation' => 2.0],
    ],
    'si nada cambia, los dos son nulos' => [
        filasDelResumen([50, 0], [null, null], [26.0, 0.0], [1.0, null]),
        null,
        null,
    ],
    'solo mejoras: empeoró es nulo' => [
        filasDelResumen([50, 10], [60, 0], [26.0, -2.0], [null, null]),
        ['id' => 'on_time_deliveries', 'variation' => 10],
        null,
    ],
]);
