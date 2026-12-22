<?php

declare(strict_types=1);

use App\Metrics\DeliveryForecast;

/*
|--------------------------------------------------------------------------
| TS-106 — Proyección de una producción (U1-U3)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-106.md §3.2 y §4. Sin base de datos. Hoy es el
| 14 de diciembre de 2026.
|
*/

const HOY_DE_PROYECCION = '2026-12-14';

/*
| U1 — Ritmo y fin estimado
*/

it('calcula el ritmo y el fin estimado', function (
    string $primera, int $aprobadas, int $total, string $vence, int $dias, float $ritmo, string $fin, int $margen,
): void {
    $proyeccion = DeliveryForecast::compute($vence, HOY_DE_PROYECCION, $total, $aprobadas, $primera);

    expect($proyeccion->daysElapsed)->toBe($dias)
        ->and($proyeccion->pacePerWeek)->toBe($ritmo)
        ->and($proyeccion->estimatedFinish)->toBe($fin)
        ->and($proyeccion->daysFromDue)->toBe($margen);
})->with([
    'cuenta exacta' => ['2026-11-23', 3, 5, '2026-12-16', 21, 1.0, '2026-12-28', 12],
    // 1 × 10 ÷ 3 = 3,33 días.
    'la fracción de día sube' => ['2026-12-04', 3, 4, '2026-12-20', 10, 2.1, '2026-12-18', -2],
    // 13 × 90 ÷ 7 = 167,1 días; con el ritmo ya redondeado (0,5) serían 182.
    'no usa el ritmo redondeado' => ['2026-09-15', 7, 20, '2027-05-31', 90, 0.5, '2027-05-31', 0],
]);

/*
| U2 — Estado por el margen
*/

it('decide el estado por el margen', function (string $vence, string $estado): void {
    // 6 de 7 en 42 días: falta 1 y el fin estimado es siempre el 21.
    $proyeccion = DeliveryForecast::compute($vence, HOY_DE_PROYECCION, 7, 6, '2026-11-02');

    expect($proyeccion->estimatedFinish)->toBe('2026-12-21')
        ->and($proyeccion->state->value)->toBe($estado);
})->with([
    'venció ayer' => ['2026-12-13', 'overdue'],
    'vence hoy' => ['2026-12-14', 'late'],
    'se pasa por un día' => ['2026-12-20', 'late'],
    'acaba el mismo día' => ['2026-12-21', 'tight'],
    'sobran 2 días' => ['2026-12-23', 'tight'],
    'sobran 3 días' => ['2026-12-24', 'on_time'],
]);

/*
| U3 — Datos suficientes
*/

it('no proyecta sin datos suficientes', function (
    string $vence, int $total, int $aprobadas, ?string $primera, string $estado, ?int $dias,
): void {
    $proyeccion = DeliveryForecast::compute($vence, HOY_DE_PROYECCION, $total, $aprobadas, $primera);

    expect($proyeccion->state->value)->toBe($estado)
        ->and($proyeccion->daysElapsed)->toBe($dias)
        ->and($proyeccion->pacePerWeek)->toBeNull()
        ->and($proyeccion->estimatedFinish)->toBeNull()
        ->and($proyeccion->daysFromDue)->toBeNull();
})->with([
    '1 aprobada' => ['2027-01-15', 5, 1, '2026-11-02', 'insufficient_data', 42],
    '6 días' => ['2027-01-15', 5, 2, '2026-12-08', 'insufficient_data', 6],
    'sin versiones' => ['2027-01-15', 5, 0, null, 'insufficient_data', null],
    'sin canciones' => ['2027-01-15', 0, 0, null, 'insufficient_data', null],
    'primera versión hoy' => ['2027-01-15', 5, 2, '2026-12-14', 'insufficient_data', 0],
    '1 de 3' => ['2027-01-15', 3, 1, '2026-11-02', 'insufficient_data', 42],
    'sencillo' => ['2027-01-15', 1, 0, '2026-11-02', 'insufficient_data', 42],
    '2 canciones, ninguna aprobada' => ['2027-01-15', 2, 0, '2026-11-02', 'insufficient_data', 42],
    '2 canciones y 6 días' => ['2027-01-15', 2, 1, '2026-12-08', 'insufficient_data', 6],
    'vencida sin datos' => ['2026-12-10', 5, 1, '2026-11-02', 'overdue', 42],
]);

// La segunda aprobación termina la producción: con 2 canciones solo se puede medir con la primera.
it('con 2 canciones le basta 1 aprobada', function (
    string $primera, string $vence, string $estado, float $ritmo, string $fin, int $margen,
): void {
    $proyeccion = DeliveryForecast::compute($vence, HOY_DE_PROYECCION, 2, 1, $primera);

    expect($proyeccion->state->value)->toBe($estado)
        ->and($proyeccion->pacePerWeek)->toBe($ritmo)
        ->and($proyeccion->estimatedFinish)->toBe($fin)
        ->and($proyeccion->daysFromDue)->toBe($margen);
})->with([
    'no llega' => ['2026-11-04', '2027-01-03', 'late', 0.2, '2027-01-23', 20],
    'justo 7 días' => ['2026-12-07', '2027-01-15', 'on_time', 1.0, '2026-12-21', -25],
]);

it('proyecta con 2 aprobadas y 7 días', function (): void {
    $proyeccion = DeliveryForecast::compute('2027-01-15', HOY_DE_PROYECCION, 3, 2, '2026-12-07');

    expect($proyeccion->state->value)->toBe('on_time')
        ->and($proyeccion->daysElapsed)->toBe(7)
        ->and($proyeccion->estimatedFinish)->toBe('2026-12-18');
});
