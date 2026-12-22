<?php

declare(strict_types=1);

use App\Models\Comment;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

/*
|--------------------------------------------------------------------------
| TS-105 — KPIs del periodo: GET /api/v1/dashboard/kpis (F1-F8)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-105.md §3.2, §3.4 y §4. Los helpers
| (`produccionDeMetricas`, `decididaDeMetricas`, `consultarKpis`…) están en
| tests/Pest.php, sección TS-105, porque los comparte DashboardIndicatorTest.
|
| «Ahora» es 2026-12-14T15:42:00Z: lunes 14 a las 10:42 en Guayaquil. Las
| horas y los cambios se comparan con `toEqual` (spec §3.3 regla 2).
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/*
| F1 — Forma exacta
*/

it('da la forma exacta de los KPIs para el mes y la semana', function (?string $periodo, array $actual, array $anterior, array $inicios) {
    $kpis = consultarKpis($periodo);

    expect(array_keys($kpis))->toBe(['period', 'previous_period', 'indicators', 'summary', 'footer'])
        ->and($kpis['period'])->toBe($actual)
        ->and($kpis['previous_period'])->toBe($anterior)
        ->and(array_column($kpis['indicators'], 'id'))->toBe(INDICADORES_DE_METRICAS)
        ->and(array_column($kpis['indicators'], 'higher_is_better'))->toBe([true, true, false, false]);

    foreach ($kpis['indicators'] as $indicador) {
        expect(array_keys($indicador))
            ->toBe(['id', 'higher_is_better', 'value', 'previous', 'variation', 'hits', 'inputs', 'trend'])
            ->and($indicador['value'])->toBeNull()
            ->and($indicador['inputs'])->toBe(0)
            ->and($indicador['trend'])->toHaveCount(6)
            ->and(array_column($indicador['trend'], 'start'))->toBe($inicios);

        foreach ($indicador['trend'] as $punto) {
            expect(array_keys($punto))->toBe(['start', 'value']);
        }
    }

    expect(array_keys($kpis['summary']))->toBe(['improved', 'worsened', 'urgent'])
        ->and($kpis['summary'])->toBe(['improved' => null, 'worsened' => null, 'urgent' => null])
        ->and($kpis['footer'])->toBe([
            'versions_verified' => 0,
            'responses' => 0,
            'sessions' => 0,
            'comments' => 0,
            'generated_at' => '2026-12-14T15:42:00+00:00',
        ]);
})->with([
    'mes' => [
        'month',
        ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        ['type' => 'month', 'start' => '2026-11-01', 'end' => '2026-11-30'],
        ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'],
    ],
    'semana' => [
        'week',
        ['type' => 'week', 'start' => '2026-12-14', 'end' => '2026-12-20'],
        ['type' => 'week', 'start' => '2026-12-07', 'end' => '2026-12-13'],
        ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'],
    ],
    'sin periodo, el mes' => [
        null,
        ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        ['type' => 'month', 'start' => '2026-11-01', 'end' => '2026-11-30'],
        ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'],
    ],
]);

/*
| F2 — Primera aprobación
*/

it('cuenta una canción una vez, en el periodo de su primera aprobación', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-11-10T15:00:00Z');
    decididaDeMetricas($cancion, 2, 'aprobada', '2026-11-20T15:00:00Z');
    decididaDeMetricas($cancion, 3, 'cambios_pedidos', '2026-12-03T15:00:00Z');
    decididaDeMetricas($cancion, 4, 'aprobada', '2026-12-05T15:00:00Z');

    $kpis = consultarKpis();
    $cambios = indicadorDeKpis($kpis, 'changes_per_song');
    $sinCambios = indicadorDeKpis($kpis, 'approved_without_changes');

    // Noviembre la cuenta con 1 cambio; los de diciembre ya no son suyos.
    expect($cambios['previous'])->toEqual(1.0)
        ->and($cambios['inputs'])->toBe(0)
        ->and($cambios['value'])->toBeNull()
        ->and($sinCambios['previous'])->toBe(0)
        ->and($sinCambios['inputs'])->toBe(0)
        ->and($sinCambios['value'])->toBeNull();
});

/*
| F3 — Lo borrado no cuenta
*/

it('no cuenta lo borrado', function (string $borrar) {
    // Base: una producción que vence el 5, con una canción aprobada el 3 sin cambios.
    $base = produccionDeMetricas(['due_date' => '2026-12-05']);
    decididaDeMetricas(cancionDeMetricas($base), 1, 'aprobada', '2026-12-03T15:00:00Z');

    $otra = produccionDeMetricas(['due_date' => '2026-12-05']);
    $cancion = cancionDeMetricas($otra);
    $version = decididaDeMetricas($cancion, 1, 'aprobada', '2026-12-03T16:00:00Z');

    match ($borrar) {
        'versión' => $version->delete(),
        'canción' => $cancion->delete(),
        'producción' => $otra->delete(),
    };

    $kpis = consultarKpis();

    expect(indicadorDeKpis($kpis, 'approved_without_changes')['inputs'])->toBe(1)
        ->and(indicadorDeKpis($kpis, 'changes_per_song')['inputs'])->toBe(1)
        ->and(indicadorDeKpis($kpis, 'artist_response_time')['inputs'])->toBe(1)
        ->and($kpis['footer']['responses'])->toBe(1)
        ->and($kpis['footer']['versions_verified'])->toBe(1);

    // Sin la versión o sin la canción, la otra producción queda sin terminar y cuenta tarde.
    expect(indicadorDeKpis($kpis, 'on_time_deliveries')['hits'])->toBe(1)
        ->and(indicadorDeKpis($kpis, 'on_time_deliveries')['inputs'])->toBe($borrar === 'producción' ? 1 : 2);
})->with(['versión', 'canción', 'producción']);

/*
| F4 — Fecha de fin en Guayaquil
*/

it('toma la fecha de fin en Guayaquil', function () {
    $produccion = produccionDeMetricas(['due_date' => '2026-12-10']);
    // 11 de diciembre a las 03:00 en UTC es todavía el 10 en Guayaquil: a tiempo.
    decididaDeMetricas(cancionDeMetricas($produccion), 1, 'aprobada', '2026-12-11T03:00:00Z');

    $aTiempo = indicadorDeKpis(consultarKpis(), 'on_time_deliveries');

    expect($aTiempo['hits'])->toBe(1)
        ->and($aTiempo['inputs'])->toBe(1)
        ->and($aTiempo['value'])->toBe(100);
});

/*
| F5 — La producción vencida más antigua
*/

it('nombra la producción vencida más antigua con el estado actual de sus canciones', function () {
    $mas = produccionDeMetricas(['name' => 'Raíces', 'due_date' => '2026-12-08']);
    $aprobada = cancionDeMetricas($mas, 1);
    decididaDeMetricas($aprobada, 1, 'aprobada', '2026-12-02T15:00:00Z');
    // Una v2 subida y sin verificar no la reabre: solo cuentan las verificadas.
    Version::factory()->create(['song_id' => $aprobada->id, 'version_number' => 2]);
    // Reabierta: aprobada en v1, con una v2 sin decidir. Hoy está pendiente.
    $reabierta = cancionDeMetricas($mas, 2);
    decididaDeMetricas($reabierta, 1, 'aprobada', '2026-12-03T15:00:00Z');
    verificadaDeMetricas($reabierta, 2, '2026-12-04T15:00:00Z');
    cancionDeMetricas($mas, 3);

    $menos = produccionDeMetricas(['name' => 'Alba', 'due_date' => '2026-12-12']);
    cancionDeMetricas($menos);
    $hoy = produccionDeMetricas(['name' => 'Aurora', 'due_date' => '2026-12-14']);
    cancionDeMetricas($hoy);

    expect(consultarKpis()['summary']['urgent'])->toBe([
        'id' => $mas->id,
        'name' => 'Raíces',
        'due_date' => '2026-12-08',
        'songs_total' => 3,
        'songs_pending' => 2,
        'state' => 'overdue',
        'estimated_finish' => null,
    ]);

    // No depende del periodo elegido.
    expect(consultarKpis('week')['summary']['urgent']['id'])->toBe($mas->id);
});

it('puede nombrar una vencida sin canciones', function () {
    $sinCanciones = produccionDeMetricas(['name' => 'Vacía', 'due_date' => '2026-12-01']);
    cancionDeMetricas(produccionDeMetricas(['name' => 'Alba', 'due_date' => '2026-12-12']));

    expect(consultarKpis()['summary']['urgent'])->toBe([
        'id' => $sinCanciones->id,
        'name' => 'Vacía',
        'due_date' => '2026-12-01',
        'songs_total' => 0,
        'songs_pending' => 0,
        'state' => 'overdue',
        'estimated_finish' => null,
    ]);
});

/*
| TS-106, F7 — Sin vencidas, la urgente es la primera que no llega
| (docs/specs/backend/TS-106.md §3.5)
*/

it('prefiere la vencida a la que no llega', function () {
    $vencida = produccionConAvance('Raíces', '2026-12-12', 9, 7, '2026-10-26T15:00:00Z');
    produccionConAvance('Neón', '2026-12-16', 5, 3, '2026-11-23T15:00:00Z');

    expect(consultarKpis()['summary']['urgent'])->toBe([
        'id' => $vencida->id,
        'name' => 'Raíces',
        'due_date' => '2026-12-12',
        'songs_total' => 9,
        'songs_pending' => 2,
        'state' => 'overdue',
        'estimated_finish' => '2026-12-28',
    ]);
});

it('nombra la que no llega de fecha más próxima si no hay vencidas', function () {
    // Justo: vence antes que las dos que no llegan, y no se nombra.
    produccionConAvance('Marea', '2026-12-15', 9, 8, '2026-12-07T15:00:00Z');
    produccionConAvance('Alba', '2026-12-20', 5, 3, '2026-11-23T15:00:00Z');
    $urgente = produccionConAvance('Neón', '2026-12-16', 5, 3, '2026-11-23T15:00:00Z');

    expect(consultarKpis()['summary']['urgent'])->toBe([
        'id' => $urgente->id,
        'name' => 'Neón',
        'due_date' => '2026-12-16',
        'songs_total' => 5,
        'songs_pending' => 2,
        'state' => 'late',
        'estimated_finish' => '2026-12-28',
    ]);
});

it('nombra una producción de 2 canciones que no llega', function () {
    $urgente = produccionConAvance('Cartas al mar', '2026-12-16', 2, 1, '2026-11-23T15:00:00Z');

    expect(consultarKpis()['summary']['urgent'])->toBe([
        'id' => $urgente->id,
        'name' => 'Cartas al mar',
        'due_date' => '2026-12-16',
        'songs_total' => 2,
        'songs_pending' => 1,
        'state' => 'late',
        'estimated_finish' => '2027-01-04',
    ]);
});

it('no nombra a ninguna si llega o no se sabe', function (string $vence, int $total, int $aprobadas) {
    // De una en una: juntas, la primera de la lista taparía a las demás.
    produccionConAvance('Raíces', $vence, $total, $aprobadas, '2026-11-02T15:00:00Z');

    expect(consultarKpis()['summary']['urgent'])->toBeNull();
})->with([
    'justo' => ['2026-12-21', 7, 6],
    'a tiempo' => ['2027-01-15', 7, 6],
    'sin datos' => ['2026-12-15', 5, 1],
]);

it('deja urgente en nulo si nada está vencido', function () {
    $terminada = produccionDeMetricas(['due_date' => '2026-12-08']);
    decididaDeMetricas(cancionDeMetricas($terminada), 1, 'aprobada', '2026-12-02T15:00:00Z');
    cancionDeMetricas(produccionDeMetricas(['due_date' => '2026-12-14']));
    cancionDeMetricas(produccionDeMetricas(['due_date' => null]));

    expect(consultarKpis()['summary']['urgent'])->toBeNull();
});

/*
| F6 — El pie
*/

it('cuenta en el pie lo que entró en el periodo', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());

    // Cuentan: verificada el 2 y decidida el 5.
    $diciembre = verificadaDeMetricas($cancion, 1, '2026-12-02T15:00:00Z');
    decidirVersion($diciembre, 'cambios_pedidos', null, CarbonImmutable::parse('2026-12-05T15:00:00Z'));

    // No cuentan: el 30 de noviembre a las 23:00 en Guayaquil, de noviembre,
    // pendiente y borrada.
    verificadaDeMetricas($cancion, 2, '2026-12-01T04:00:00Z');
    $noviembre = verificadaDeMetricas($cancion, 3, '2026-11-28T15:00:00Z');
    decidirVersion($noviembre, 'cambios_pedidos', null, CarbonImmutable::parse('2026-11-29T15:00:00Z'));
    Version::factory()->create(['song_id' => $cancion->id, 'version_number' => 4]);
    $borrada = verificadaDeMetricas($cancion, 5, '2026-12-03T15:00:00Z');
    decidirVersion($borrada, 'aprobada', null, CarbonImmutable::parse('2026-12-04T15:00:00Z'));
    $borrada->delete();

    // Sesiones: cuentan las confirmadas del mes, pasadas y futuras.
    $produccion = $cancion->production;
    crearSesion($produccion, '2026-12-02T15:00:00Z', '2026-12-02T17:00:00Z');
    crearSesion($produccion, '2026-12-20T15:00:00Z', '2026-12-20T17:00:00Z');
    // El 31 a las 23:00 en Guayaquil: en UTC ya es enero.
    crearSesion($produccion, '2027-01-01T04:00:00Z', '2027-01-01T06:00:00Z');
    // El 30 de noviembre a las 23:00 en Guayaquil: no cuenta.
    crearSesion($produccion, '2026-12-01T04:00:00Z', '2026-12-01T06:00:00Z');
    crearSesion($produccion, '2026-12-21T15:00:00Z', '2026-12-21T17:00:00Z', 'solicitada');
    crearSesion($produccion, '2026-12-22T15:00:00Z', '2026-12-22T17:00:00Z', 'cancelada');
    crearSesion($produccion, '2026-12-23T15:00:00Z', '2026-12-23T17:00:00Z', 'rechazada');

    // Comentarios: cuentan los escritos en el mes, aunque la versión sea de noviembre.
    foreach ([
        [$diciembre, '2027-01-01T04:00:00Z'], // El 31 a las 23:00 en Guayaquil.
        [$noviembre, '2026-12-03T15:00:00Z'],
        [$diciembre, '2026-12-01T04:00:00Z'], // El 30 de noviembre a las 23:00.
        [$noviembre, '2026-11-28T16:00:00Z'],
    ] as [$version, $escrito]) {
        Comment::factory()->create(['version_id' => $version->id, 'created_at' => CarbonImmutable::parse($escrito)]);
    }

    expect(consultarKpis()['footer'])->toBe([
        'versions_verified' => 1,
        'responses' => 1,
        'sessions' => 3,
        'comments' => 2,
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('no cuenta en el pie los comentarios de lo borrado', function (string $borrar) {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    $version = verificadaDeMetricas($cancion, 1, '2026-12-02T15:00:00Z');
    Comment::factory()->create(['version_id' => $version->id, 'created_at' => now()]);

    match ($borrar) {
        'versión' => $version->delete(),
        'canción' => $cancion->delete(),
        'producción' => $cancion->production->delete(),
    };

    expect(consultarKpis()['footer']['comments'])->toBe(0);
})->with(['versión', 'canción', 'producción']);

/*
| F7 — Periodo inválido (los dos endpoints)
*/

it('rechaza un periodo inválido con 422 VALIDATION_ERROR', function (string $ruta, string $consulta) {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson($ruta.$consulta)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.period.0', 'El periodo debe ser «week» o «month».');
})->with([
    'kpis' => [urlDeKpis(null)],
    'indicador' => [urlDeIndicador('on_time_deliveries', null)],
])->with([
    'year' => ['?period=year'],
    'en mayúsculas' => ['?period=MONTH'],
    'vacío' => ['?period='],
    'array' => ['?period[]=month'],
]);

/*
| F8 — Solo el productor (los dos endpoints)
*/

it('rechaza sin token con 401 UNAUTHENTICATED', function (string $ruta) {
    $this->getJson($ruta)
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
})->with([
    'kpis' => [urlDeKpis()],
    'indicador' => [urlDeIndicador('on_time_deliveries')],
]);

it('rechaza sin rol productor con 403 FORBIDDEN', function (string $ruta, ?string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson($ruta)
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with([
    'kpis' => [urlDeKpis()],
    'indicador' => [urlDeIndicador('on_time_deliveries')],
])->with([
    'rol artista' => ['artista'],
    'sin rol' => [null],
]);
