<?php

declare(strict_types=1);

use App\Enums\PeriodType;
use App\Metrics\Period;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-105 — Periodo de los indicadores (U1-U2)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.1 y §4. Sin base de datos. El periodo
| se fija con la fecha en America/Guayaquil (UTC-5), y la semana va de lunes
| a domingo.
|
*/

/** @return array{string, string} `start` y `end` en `Y-m-d`. */
function limitesDelPeriodo(Period $periodo): array
{
    return [$periodo->start->toDateString(), $periodo->end->toDateString()];
}

// U1
it('contiene el instante según la fecha en Guayaquil', function (string $tipo, string $instante, string $inicio, string $fin) {
    $periodo = Period::containing(PeriodType::from($tipo), CarbonImmutable::parse($instante));

    expect($periodo->type)->toBe(PeriodType::from($tipo))
        ->and(limitesDelPeriodo($periodo))->toBe([$inicio, $fin])
        ->and($periodo->contains(CarbonImmutable::parse($instante)))->toBeTrue();
})->with([
    '30 nov a las 23:00 en Guayaquil cae en noviembre' => ['month', '2026-12-01T04:00:00Z', '2026-11-01', '2026-11-30'],
    '1 dic a las 00:00 en Guayaquil cae en diciembre' => ['month', '2026-12-01T05:00:00Z', '2026-12-01', '2026-12-31'],
    'domingo 13 a las 23:59 cae en la semana del 7' => ['week', '2026-12-14T04:59:00Z', '2026-12-07', '2026-12-13'],
    'lunes 14 a las 00:00 abre la semana del 14' => ['week', '2026-12-14T05:00:00Z', '2026-12-14', '2026-12-20'],
]);

it('incluye el primer y el último día y nada más', function (string $tipo, string $antes, string $inicio, string $fin, string $despues) {
    $periodo = Period::containing(PeriodType::from($tipo), CarbonImmutable::parse('2026-12-14T15:42:00Z'));

    expect($periodo->containsDate($antes))->toBeFalse()
        ->and($periodo->containsDate($inicio))->toBeTrue()
        ->and($periodo->containsDate($fin))->toBeTrue()
        ->and($periodo->containsDate($despues))->toBeFalse()
        // El último instante de `end` en Guayaquil sigue dentro.
        ->and($periodo->contains(CarbonImmutable::parse($fin.' 23:59:59', 'America/Guayaquil')))->toBeTrue()
        ->and($periodo->contains(CarbonImmutable::parse($despues.' 00:00:00', 'America/Guayaquil')))->toBeFalse();
})->with([
    'mes' => ['month', '2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01'],
    'semana' => ['week', '2026-12-13', '2026-12-14', '2026-12-20', '2026-12-21'],
]);

// U2
it('da el periodo anterior, también al cruzar el año', function () {
    $enero = Period::containing(PeriodType::Month, CarbonImmutable::parse('2027-01-15T15:00:00Z'));
    $semana = Period::containing(PeriodType::Week, CarbonImmutable::parse('2027-01-01T15:00:00Z'));

    expect(limitesDelPeriodo($enero->previous()))->toBe(['2026-12-01', '2026-12-31'])
        ->and($enero->previous()->type)->toBe(PeriodType::Month)
        ->and(limitesDelPeriodo($semana))->toBe(['2026-12-28', '2027-01-03'])
        ->and(limitesDelPeriodo($semana->previous()))->toBe(['2026-12-21', '2026-12-27']);
});

it('da los 6 últimos periodos del más antiguo al actual', function (string $tipo, string $instante, array $inicios) {
    $periodos = Period::containing(PeriodType::from($tipo), CarbonImmutable::parse($instante))->lastN(6);

    expect($periodos)->toHaveCount(6)
        ->and(array_map(fn (Period $periodo): string => $periodo->start->toDateString(), $periodos))->toBe($inicios);
})->with([
    'meses que cruzan el año' => ['month', '2027-02-10T15:00:00Z', [
        '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01', '2027-02-01',
    ]],
    'semanas: 6 lunes seguidos' => ['week', '2026-12-14T15:42:00Z', [
        '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14',
    ]],
]);
