<?php

declare(strict_types=1);

use App\Metrics\ProductionStorageFact;
use App\Metrics\StorageStats;

/*
|--------------------------------------------------------------------------
| TS-109 — Qué ocupa más (U4-U5)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-109.md §3.4 y §4. Sin base de datos.
|
*/

function espacioDe(string $id, string $nombre, int $bytes, string $artista = 'artist-ana', string $nombreArtista = 'Ana Vega'): ProductionStorageFact
{
    return new ProductionStorageFact(
        productionId: $id,
        productionName: $nombre,
        artistId: $artista,
        artistName: $nombreArtista,
        bytes: $bytes,
    );
}

/** @param  array{items: list<array<string, mixed>>, others: array{count: int, bytes: int}}  $vista */
function totalDeLaVista(array $vista): int
{
    return array_sum(array_column($vista['items'], 'bytes')) + $vista['others']['bytes'];
}

/*
| U4 — Las cinco primeras y el resto
*/

it('deja cinco y agrupa el resto', function (array $espacios, array $ids, array $otras): void {
    $vista = StorageStats::top($espacios)['by_production'];

    expect(array_column($vista['items'], 'id'))->toBe($ids)
        ->and($vista['others'])->toBe($otras);
})->with([
    'siete' => [
        fn (): array => [
            espacioDe('p1', 'Uno', 10), espacioDe('p2', 'Dos', 70), espacioDe('p3', 'Tres', 30), espacioDe('p4', 'Cuatro', 60),
            espacioDe('p5', 'Cinco', 50), espacioDe('p6', 'Seis', 20), espacioDe('p7', 'Siete', 40),
        ],
        ['p2', 'p4', 'p5', 'p7', 'p3'],
        ['count' => 2, 'bytes' => 30],
    ],
    'cinco justas' => [
        fn (): array => [
            espacioDe('p1', 'Uno', 10), espacioDe('p2', 'Dos', 20), espacioDe('p3', 'Tres', 30),
            espacioDe('p4', 'Cuatro', 40), espacioDe('p5', 'Cinco', 50),
        ],
        ['p5', 'p4', 'p3', 'p2', 'p1'],
        ['count' => 0, 'bytes' => 0],
    ],
    'empates, por nombre y después por id' => [
        fn (): array => [espacioDe('p3', 'Neón', 10), espacioDe('p2', 'Neón', 10), espacioDe('p1', 'Raíces', 10), espacioDe('p4', 'Luz', 10)],
        ['p4', 'p2', 'p3', 'p1'],
        ['count' => 0, 'bytes' => 0],
    ],
    'lo que no ocupa nada no sale' => [
        fn (): array => [espacioDe('p1', 'Uno', 0), espacioDe('p2', 'Dos', 5)],
        ['p2'],
        ['count' => 0, 'bytes' => 0],
    ],
    'sin producciones' => [fn (): array => [], [], ['count' => 0, 'bytes' => 0]],
]);

/*
| U5 — Por artista, y las dos vistas cuadran
*/

it('suma por artista y cuadra', function (): void {
    $vistas = StorageStats::top([
        // Ana tiene una de las que más ocupan y otra que se queda fuera de las cinco.
        espacioDe('p1', 'Raíces', 100),
        espacioDe('p2', 'Boceto', 1),
        espacioDe('p3', 'Neón', 90, 'artist-luz-1', 'Luz'),
        espacioDe('p4', 'Faro', 80, 'artist-luz-2', 'Luz'),
        espacioDe('p5', 'Marea', 70, 'artist-mateo', 'Mateo'),
        espacioDe('p6', 'Orilla', 60, 'artist-pumas', 'Los Pumas'),
        espacioDe('p7', 'Regreso', 50, 'artist-duo', 'Dúo Sal'),
    ]);

    expect($vistas['by_artist'])->toBe([
        'items' => [
            ['id' => 'artist-ana', 'name' => 'Ana Vega', 'bytes' => 101],
            ['id' => 'artist-luz-1', 'name' => 'Luz', 'bytes' => 90],
            ['id' => 'artist-luz-2', 'name' => 'Luz', 'bytes' => 80],
            ['id' => 'artist-mateo', 'name' => 'Mateo', 'bytes' => 70],
            ['id' => 'artist-pumas', 'name' => 'Los Pumas', 'bytes' => 60],
        ],
        'others' => ['count' => 1, 'bytes' => 50],
    ])
        ->and(totalDeLaVista($vistas['by_production']))->toBe(451)
        ->and(totalDeLaVista($vistas['by_artist']))->toBe(451);
});
