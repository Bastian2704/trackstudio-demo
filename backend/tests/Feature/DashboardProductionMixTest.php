<?php

declare(strict_types=1);

use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-109 — Qué produces: GET /api/v1/dashboard/production-mix (F1-F3)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-109.md §3.1, §3.2 y §4. «Ahora» es el lunes 14
| de diciembre de 2026 a las 10:42 en Guayaquil. Los permisos (F9) están en
| DashboardStudioTest, con las dos rutas.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/** @return array<string, mixed> Las cifras del EP, el formato que usan estos casos. */
function cifrasDelEp(): array
{
    return array_column(consultarFormatos()['formats'], null, 'format')['ep'];
}

/** Un EP de una canción, creado y aprobado en los instantes dados (UTC). */
function epTerminado(string $creado, string $aprobado): void
{
    $produccion = produccionDeMetricas(['format' => 'ep', 'created_at' => CarbonImmutable::parse($creado)]);
    decididaDeMetricas(cancionDeMetricas($produccion), 1, 'aprobada', $aprobado);
}

/*
| F1 — Forma exacta
*/

it('da la forma exacta', function () {
    $produccion = produccionDeMetricas(['format' => 'ep', 'created_at' => CarbonImmutable::parse('2026-11-20T15:00:00Z')]);
    $primera = cancionDeMetricas($produccion, 1);
    decididaDeMetricas($primera, 1, 'cambios_pedidos', '2026-12-01T15:00:00Z');
    decididaDeMetricas($primera, 2, 'aprobada', '2026-12-03T15:00:00Z');
    decididaDeMetricas(cancionDeMetricas($produccion, 2), 1, 'aprobada', '2026-12-10T15:00:00Z');

    expect(consultarFormatos())->toBe([
        'period' => ['start' => '2026-07-01', 'end' => '2026-12-31'],
        'formats' => [
            ['format' => 'sencillo', 'finished' => 0, 'avg_changes_per_song' => null, 'avg_days' => null],
            ['format' => 'ep', 'finished' => 1, 'avg_changes_per_song' => 0.5, 'avg_days' => 20],
            ['format' => 'album', 'finished' => 0, 'avg_changes_per_song' => null, 'avg_days' => null],
        ],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('mantiene la forma sin producciones', function () {
    $vacio = fn (string $formato): array => ['format' => $formato, 'finished' => 0, 'avg_changes_per_song' => null, 'avg_days' => null];

    expect(consultarFormatos())->toBe([
        'period' => ['start' => '2026-07-01', 'end' => '2026-12-31'],
        'formats' => [$vacio('sencillo'), $vacio('ep'), $vacio('album')],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

/*
| F2 — Días de Guayaquil y solo lo vigente
*/

it('decide el periodo con el día de Guayaquil', function (string $aprobado, int $terminadas) {
    epTerminado('2026-06-01T15:00:00Z', $aprobado);

    expect(cifrasDelEp()['finished'])->toBe($terminadas);
})->with([
    'el 30 de junio a las 23:30' => ['2026-07-01T04:30:00Z', 0],
    'el 1 de julio a medianoche' => ['2026-07-01T05:00:00Z', 1],
]);

it('cuenta los días de Guayaquil en los dos extremos', function (string $creado, string $aprobado, int $dias) {
    epTerminado($creado, $aprobado);

    expect(cifrasDelEp()['avg_days'])->toBe($dias);
})->with([
    // En UTC serían 3 días.
    'creada el 1 a las 23:30' => ['2026-12-02T04:30:00Z', '2026-12-05T15:00:00Z', 4],
    // En UTC serían 4 días.
    'terminada el 4 a las 23:30' => ['2026-12-01T15:00:00Z', '2026-12-05T04:30:00Z', 3],
]);

it('no cuenta una producción borrada', function () {
    epTerminado('2026-12-01T15:00:00Z', '2026-12-05T15:00:00Z');
    $borrada = produccionDeMetricas(['format' => 'ep']);
    decididaDeMetricas(cancionDeMetricas($borrada), 1, 'aprobada', '2026-12-05T15:00:00Z');
    $borrada->delete();

    expect(cifrasDelEp()['finished'])->toBe(1);
});

/*
| F3 — Consultas constantes y sin análisis
*/

it('no crece en consultas ni lee el análisis', function () {
    /** @return list<string> */
    $registrar = function (): array {
        DB::flushQueryLog();
        DB::enableQueryLog();
        consultarFormatos();
        DB::disableQueryLog();

        return array_column(DB::getQueryLog(), 'query');
    };

    epTerminado('2026-12-01T15:00:00Z', '2026-12-05T15:00:00Z');
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach (range(1, 3) as $_) {
        epTerminado('2026-12-01T15:00:00Z', '2026-12-05T15:00:00Z');
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna);

    foreach ($consultas as $sql) {
        expect(str_contains($sql, 'analysis'))->toBeFalse("Lee la columna analysis: {$sql}")
            ->and(preg_match('/^select (\* from "versions"|"versions"\.\*)/', $sql))->toBe(0, "Selecciona todas las columnas: {$sql}");
    }
});
