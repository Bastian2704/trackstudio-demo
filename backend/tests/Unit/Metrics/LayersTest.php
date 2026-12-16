<?php

declare(strict_types=1);

use App\Metrics\ProductionFact;

/*
|--------------------------------------------------------------------------
| TS-105 — Dirección de las capas (U9)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.6 y §4. El módulo de indicadores no
| depende de los servicios: la regla de atraso vive en `ProductionFact` y
| `DashboardService` la importa desde ahí.
|
*/

arch('el módulo de indicadores no usa los servicios')
    ->expect('App\Metrics')
    ->not->toUse('App\Services');

it('la regla de atraso vive en el módulo', function (?string $dueDate, int $total, int $aprobadas, bool $vencida): void {
    expect(ProductionFact::isOverdue($dueDate, '2026-12-14', $total, $aprobadas))->toBe($vencida);
})->with([
    'venció y le falta una canción' => ['2026-12-10', 3, 2, true],
    'venció sin canciones' => ['2026-12-10', 0, 0, true],
    'venció con todo aprobado' => ['2026-12-10', 3, 3, false],
    'vence hoy' => ['2026-12-14', 3, 0, false],
    'sin fecha' => [null, 3, 0, false],
]);
