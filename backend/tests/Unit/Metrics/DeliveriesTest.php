<?php

declare(strict_types=1);

use App\Metrics\Deliveries;
use App\Metrics\ProductionFact;

/*
|--------------------------------------------------------------------------
| TS-106 — Plazos, orden y producciones sin fecha (U4-U5)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-106.md §3.3 y §4. Sin base de datos: los hechos
| se construyen a mano. Hoy es el lunes 14 de diciembre de 2026.
|
*/

const HOY_DE_ENTREGAS = '2026-12-14';

function entregaHecha(string $nombre, ?string $vence, int $total = 5, int $aprobadas = 0, ?string $primera = null, ?string $id = null): ProductionFact
{
    return new ProductionFact(
        productionId: $id ?? "prod-{$nombre}",
        productionName: $nombre,
        artistId: 'artist-ana',
        artistName: 'Ana Vega',
        dueDate: $vence,
        finishedOn: null,
        songsTotal: $total,
        songsApprovedNow: $aprobadas,
        isOverdueNow: ProductionFact::isOverdue($vence, HOY_DE_ENTREGAS, $total, $aprobadas),
        firstVerifiedOn: $primera,
    );
}

/*
| U4 — Plazos y contadores
*/

it('reparte por plazo', function (string $vence, string $plazo): void {
    $entregas = Deliveries::build([entregaHecha('Raíces', $vence)], HOY_DE_ENTREGAS);

    $esperado = ['overdue' => 0, 'two_days' => 0, 'this_week' => 0, 'later' => 0];
    $esperado[$plazo] = 1;

    expect($entregas['productions'][0]['bucket'])->toBe($plazo)
        ->and($entregas['counts'])->toBe($esperado);
})->with([
    'ayer' => ['2026-12-13', 'overdue'],
    'hoy' => ['2026-12-14', 'two_days'],
    'en 2 días' => ['2026-12-16', 'two_days'],
    'en 3 días' => ['2026-12-17', 'this_week'],
    // Lunes de la semana siguiente: son días corridos, no la semana natural.
    'en 7 días' => ['2026-12-21', 'this_week'],
    'en 8 días' => ['2026-12-22', 'later'],
]);

it('da los cuatro contadores en 0 sin producciones', function (): void {
    expect(Deliveries::build([], HOY_DE_ENTREGAS))->toBe([
        'counts' => ['overdue' => 0, 'two_days' => 0, 'this_week' => 0, 'later' => 0],
        'productions' => [],
        'undated' => [],
    ]);
});

/*
| U5 — Orden y sin fecha
*/

it('ordena por estado, fecha y nombre y separa las que no tienen fecha', function (): void {
    // Al revés del orden esperado, y con fechas que contradicen el orden por estado.
    $entregas = Deliveries::build([
        entregaHecha('Zeta', null),
        entregaHecha('Beta', null, 0),
        entregaHecha('Entregada sin fecha', null, 2, 2, '2026-11-02'),
        entregaHecha('Entregada', '2026-12-10', 3, 3, '2026-11-02'),
        entregaHecha('Vacía', '2026-12-16', 0),
        entregaHecha('Luz', '2026-12-15', 1),
        entregaHecha('Ecos', '2027-01-15', 6, 4, '2026-11-16'),
        entregaHecha('Marea', '2026-12-21', 7, 6, '2026-11-02'),
        entregaHecha('Brisa', '2027-02-01', 20, 7, '2026-09-15'),
        entregaHecha('Alba', '2027-02-01', 20, 7, '2026-09-15'),
        entregaHecha('Zorzal', '2027-01-20', 20, 7, '2026-09-15'),
        entregaHecha('Raíces', '2026-12-12', 9, 7, '2026-10-26'),
    ], HOY_DE_ENTREGAS);

    expect(array_column($entregas['productions'], 'state', 'name'))->toBe([
        'Raíces' => 'overdue',
        'Zorzal' => 'late',
        'Alba' => 'late',
        'Brisa' => 'late',
        'Marea' => 'tight',
        'Ecos' => 'on_time',
        'Luz' => 'insufficient_data',
        'Vacía' => 'insufficient_data',
    ])
        ->and($entregas['undated'])->toBe([
            ['id' => 'prod-Beta', 'name' => 'Beta'],
            ['id' => 'prod-Zeta', 'name' => 'Zeta'],
        ])
        // Las que no tienen fecha y las terminadas no cuentan.
        ->and($entregas['counts'])->toBe(['overdue' => 1, 'two_days' => 2, 'this_week' => 1, 'later' => 4]);
});

it('desempata por nombre y después por id', function (?string $vence, string $lista): void {
    // Los ids contradicen el orden por nombre.
    $entregas = Deliveries::build([
        entregaHecha('Brisa', $vence, id: 'prod-1'),
        entregaHecha('Alba', $vence, id: 'prod-3'),
        entregaHecha('Alba', $vence, id: 'prod-2'),
    ], HOY_DE_ENTREGAS);

    expect(array_column($entregas[$lista], 'id'))->toBe(['prod-2', 'prod-3', 'prod-1']);
})->with([
    'con fecha' => ['2026-12-20', 'productions'],
    'sin fecha' => [null, 'undated'],
]);
