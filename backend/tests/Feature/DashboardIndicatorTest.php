<?php

declare(strict_types=1);

use App\Models\Production;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-105 — Detalle de un indicador: GET /api/v1/dashboard/indicators/{indicator} (F9-F11)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.5, §3.6 y §4. El 401, el 403 y el 422
| de esta ruta los cubre DashboardKpiTest (F7 y F8). Helpers en tests/Pest.php,
| sección TS-105.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/** Claves exactas de cada elemento de `contributors`, por indicador (spec §3.5). */
const CAMPOS_DE_CONTRIBUYENTE = [
    'on_time_deliveries' => ['production', 'artist', 'due_date', 'finished_on', 'days_late'],
    'approved_without_changes' => ['song', 'production', 'artist', 'changes', 'approved_at'],
    'artist_response_time' => ['version', 'song', 'production', 'artist', 'hours', 'decided_at'],
    'changes_per_song' => ['song', 'production', 'artist', 'changes', 'approved_at'],
];

/**
 * Diciembre (hoy es el 14):
 * - «Raíces» vence el 5: «Mar» (1 cambio, aprobada el 3) y «Sal» (aprobada el 4). A tiempo.
 * - «Brisa» vence el 10: «Viento» (2 cambios, aprobada el 11). Un día tarde.
 * - «Cumbre» vence el 12: «Roca», verificada sin decidir. Dos días tarde.
 * Noviembre: «Delta» vence el 20: «Río», aprobada el 18 sin cambios.
 * Seis decisiones en diciembre y una en noviembre, cada una con horas distintas.
 *
 * @return array<string, Production>
 */
function estudioDelIndicador(): array
{
    $raices = produccionDeMetricas(['name' => 'Raíces', 'due_date' => '2026-12-05']);
    $mar = cancionDeMetricas($raices, 1, 'Mar');
    decididaDeMetricas($mar, 1, 'cambios_pedidos', '2026-12-01T15:00:00Z', 5);
    decididaDeMetricas($mar, 2, 'aprobada', '2026-12-03T15:00:00Z', 10);
    decididaDeMetricas(cancionDeMetricas($raices, 2, 'Sal'), 1, 'aprobada', '2026-12-04T15:00:00Z', 1.5);

    $brisa = produccionDeMetricas(['name' => 'Brisa', 'due_date' => '2026-12-10']);
    $viento = cancionDeMetricas($brisa, 1, 'Viento');
    decididaDeMetricas($viento, 1, 'cambios_pedidos', '2026-12-02T15:00:00Z', 30);
    decididaDeMetricas($viento, 2, 'cambios_pedidos', '2026-12-06T15:00:00Z', 2);
    decididaDeMetricas($viento, 3, 'aprobada', '2026-12-11T15:00:00Z', 48);

    $cumbre = produccionDeMetricas(['name' => 'Cumbre', 'due_date' => '2026-12-12']);
    verificadaDeMetricas(cancionDeMetricas($cumbre), 1, '2026-12-07T15:00:00Z');

    $delta = produccionDeMetricas(['name' => 'Delta', 'due_date' => '2026-11-20']);
    decididaDeMetricas(cancionDeMetricas($delta), 1, 'aprobada', '2026-11-18T15:00:00Z', 3);

    return compact('raices', 'brisa', 'cumbre', 'delta');
}

/*
| F9 — Los mismos números que los KPIs
*/

it('da el detalle con los mismos números que los KPIs', function (string $id, int $previosContados) {
    estudioDelIndicador();
    $kpi = indicadorDeKpis(consultarKpis(), $id);

    $detalle = $this->getJson(urlDeIndicador($id))->assertOk()->json('data');

    expect(array_keys($detalle))->toBe([
        'id', 'higher_is_better', 'period', 'previous_period', 'value', 'previous', 'variation',
        'hits', 'previous_hits', 'inputs', 'previous_inputs', 'contributors',
    ])
        ->and($detalle['id'])->toBe($id)
        ->and($detalle['higher_is_better'])->toBe($kpi['higher_is_better'])
        ->and($detalle['period'])->toBe(['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'])
        ->and($detalle['previous_period'])->toBe(['type' => 'month', 'start' => '2026-11-01', 'end' => '2026-11-30'])
        ->and($detalle['value'])->toEqual($kpi['value'])
        ->and($detalle['previous'])->toEqual($kpi['previous'])
        ->and($detalle['variation'])->toEqual($kpi['variation'])
        ->and($detalle['hits'])->toBe($kpi['hits'])
        ->and($detalle['inputs'])->toBe($kpi['inputs'])
        ->and($detalle['previous_inputs'])->toBe($previosContados)
        ->and($detalle['inputs'])->toBeGreaterThan(0);

    foreach ($detalle['contributors'] as $contribuyente) {
        expect(array_keys($contribuyente))->toEqualCanonicalizing(CAMPOS_DE_CONTRIBUYENTE[$id]);
    }

    // La lista cuadra con el número.
    $esperados = $detalle['hits'] === null ? $detalle['inputs'] : $detalle['inputs'] - $detalle['hits'];
    expect($detalle['contributors'])->toHaveCount($esperados);
})->with([
    'entregadas a tiempo' => ['on_time_deliveries', 1],
    'aprobadas sin cambios' => ['approved_without_changes', 1],
    'respuesta del artista' => ['artist_response_time', 1],
    'cambios por canción' => ['changes_per_song', 1],
]);

it('ordena las entregas tarde por días de atraso', function () {
    $estudio = estudioDelIndicador();
    impersonarToken(claimsDeToken('productor'));

    $detalle = $this->getJson(urlDeIndicador('on_time_deliveries'))->assertOk()->json('data');

    expect($detalle['hits'])->toBe(1)
        ->and($detalle['inputs'])->toBe(3)
        ->and($detalle['previous_hits'])->toBe(1)
        ->and($detalle['contributors'])->toBe([
            [
                'production' => ['id' => $estudio['cumbre']->id, 'name' => 'Cumbre'],
                'artist' => ['id' => $estudio['cumbre']->artist_id, 'name' => $estudio['cumbre']->artist->name],
                'due_date' => '2026-12-12',
                'finished_on' => null,
                'days_late' => 2,
            ],
            [
                'production' => ['id' => $estudio['brisa']->id, 'name' => 'Brisa'],
                'artist' => ['id' => $estudio['brisa']->artist_id, 'name' => $estudio['brisa']->artist->name],
                'due_date' => '2026-12-10',
                'finished_on' => '2026-12-11',
                'days_late' => 1,
            ],
        ]);
});

it('ordena las canciones por cambios y da la media exacta', function (string $id, array $canciones) {
    estudioDelIndicador();
    impersonarToken(claimsDeToken('productor'));

    $detalle = $this->getJson(urlDeIndicador($id))->assertOk()->json('data');

    expect(array_map(fn (array $c): string => $c['song']['name'], $detalle['contributors']))->toBe(array_keys($canciones))
        ->and(array_column($detalle['contributors'], 'changes'))->toBe(array_values($canciones))
        ->and($detalle['contributors'][0]['production']['name'])->toBe('Brisa')
        ->and($detalle['contributors'][0]['approved_at'])->toBe('2026-12-11T15:00:00+00:00');

    if ($id === 'changes_per_song') {
        $media = round(array_sum(array_column($detalle['contributors'], 'changes')) / count($detalle['contributors']), 1);
        expect($detalle['value'])->toEqual($media)->and($detalle['value'])->toEqual(1.0);
    }
})->with([
    'aprobadas sin cambios: solo las que tuvieron alguno' => ['approved_without_changes', ['Viento' => 2, 'Mar' => 1]],
    'cambios por canción: todas, también con 0' => ['changes_per_song', ['Viento' => 2, 'Mar' => 1, 'Sal' => 0]],
]);

it('ordena las respuestas de la más lenta a la más rápida', function () {
    estudioDelIndicador();
    impersonarToken(claimsDeToken('productor'));

    $detalle = $this->getJson(urlDeIndicador('artist_response_time'))->assertOk()->json('data');
    $primera = $detalle['contributors'][0];

    expect(array_column($detalle['contributors'], 'hours'))->toEqual([48, 30, 10, 5, 2, 1.5])
        ->and($detalle['hits'])->toBeNull()
        ->and($detalle['previous_hits'])->toBeNull()
        ->and($primera['version']['number'])->toBe(3)
        ->and($primera['song']['name'])->toBe('Viento')
        ->and($primera['production']['name'])->toBe('Brisa')
        ->and($primera['decided_at'])->toBe('2026-12-11T15:00:00+00:00')
        ->and(json_encode($detalle))->not->toContain('s3_key')
        ->not->toContain('decided_by')
        ->not->toContain('"analysis"')
        ->not->toContain('"body"');
});

/*
| F10 — Indicador desconocido
*/

it('responde 404 RESOURCE_NOT_FOUND a un indicador que no existe', function () {
    exigirRuta('GET', 'api/v1/dashboard/indicators/{indicator}');
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDeIndicador('rounds'))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
});

/*
| F11 — Consultas constantes y sin series
*/

it('no crece en consultas ni lee las series', function (string $ruta) {
    exigirRuta('GET', 'api/v1/dashboard/kpis');
    exigirRuta('GET', 'api/v1/dashboard/indicators/{indicator}');
    impersonarToken(claimsDeToken('productor'));
    $duracion = 213450;

    $crearProduccion = function (int $canciones, int $versiones) use ($duracion): void {
        $produccion = produccionDeMetricas(['due_date' => '2026-12-05']);
        foreach (range(1, $canciones) as $posicion) {
            $cancion = cancionDeMetricas($produccion, $posicion);
            foreach (range(1, $versiones) as $numero) {
                $version = decididaDeMetricas(
                    $cancion,
                    $numero,
                    $numero === $versiones ? 'aprobada' : 'cambios_pedidos',
                    "2026-12-0{$numero}T15:00:00Z",
                );
                $version->forceFill(['duration_ms' => $duracion, 'analysis' => datosDeAnalisis($duracion)])->save();
            }
        }
    };

    /** @return list<array{query: string}> */
    $registrar = function () use ($ruta): array {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson($ruta)->assertOk();
        DB::disableQueryLog();

        return DB::getQueryLog();
    };

    $crearProduccion(1, 1);
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach (range(1, 3) as $_) {
        $crearProduccion(2, 3);
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna);

    $deVersiones = [];
    foreach ($consultas as $consulta) {
        if (preg_match('/^select (.+?) from "(\w+)"/is', $consulta['query'], $partes) === 1 && $partes[2] === 'versions') {
            $deVersiones[] = $partes[1];
        }
    }

    expect($deVersiones)->not->toBeEmpty('No consulta `versions`.');

    foreach ($deVersiones as $columnas) {
        // `toContain` es variádico: un mensaje ahí sería otra aguja y el test no fallaría nunca.
        expect(str_contains($columnas, '*'))->toBeFalse("Selecciona todas las columnas de versions: {$columnas}")
            ->and($columnas)->not->toMatch('/\banalysis\b/i', "Lee la columna analysis: {$columnas}");
    }
})->with([
    'kpis' => [urlDeKpis()],
    'indicador' => [urlDeIndicador('artist_response_time')],
]);
