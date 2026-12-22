<?php

declare(strict_types=1);

use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-106 — Entregas y proyección: GET /api/v1/dashboard/deliveries (F1-F6)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-106.md §3.4 y §4. Los helpers están en
| tests/Pest.php, secciones TS-105 y TS-106. «Ahora» es el lunes 14 de
| diciembre de 2026 a las 10:42 en Guayaquil.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/*
| F1 — Forma exacta
*/

it('da la forma exacta de las entregas', function () {
    $neon = produccionConAvance('Neón', '2026-12-16', 5, 3, '2026-11-23T15:00:00Z');
    $demo = produccionDeMetricas(['name' => 'Demo acústica']);

    // `toEqual`: el ritmo 1.0 viaja como 1 en el JSON. Las claves se miran aparte.
    $entregas = consultarEntregas();
    expect($entregas)->toEqual([
        'counts' => ['overdue' => 0, 'two_days' => 1, 'this_week' => 0, 'later' => 0],
        'productions' => [[
            'id' => $neon->id,
            'name' => 'Neón',
            'artist' => ['id' => $neon->artist->id, 'name' => $neon->artist->name],
            'due_date' => '2026-12-16',
            'bucket' => 'two_days',
            'state' => 'late',
            'songs_total' => 5,
            'songs_approved' => 3,
            'songs_pending' => 2,
            'forecast' => [
                'days_elapsed' => 21,
                'pace_per_week' => 1,
                'estimated_finish' => '2026-12-28',
                'days_from_due' => 12,
            ],
        ]],
        'undated' => [['id' => $demo->id, 'name' => 'Demo acústica']],
        'rules' => ['min_approvals' => 2, 'min_days' => 7, 'tight_days' => 2],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ])
        ->and(array_keys($entregas['counts']))->toBe(['overdue', 'two_days', 'this_week', 'later']);
});

it('mantiene la forma con el estudio vacío', function () {
    expect(consultarEntregas())->toBe([
        'counts' => ['overdue' => 0, 'two_days' => 0, 'this_week' => 0, 'later' => 0],
        'productions' => [],
        'undated' => [],
        'rules' => ['min_approvals' => 2, 'min_days' => 7, 'tight_days' => 2],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('da las cuatro claves de la proyección en nulo sin versiones', function () {
    produccionConAvance('Luz', '2026-12-15', 1, 0, '2026-12-01T15:00:00Z');

    expect(consultarEntregas()['productions'][0]['forecast'])->toBe([
        'days_elapsed' => null,
        'pace_per_week' => null,
        'estimated_finish' => null,
        'days_from_due' => null,
    ]);
});

/*
| F2 — Estado de hoy
*/

it('usa el estado de hoy y no la primera aprobación', function () {
    $produccion = produccionConAvance('Raíces', '2026-12-20', 2, 2, '2026-12-01T15:00:00Z');
    $cancion = $produccion->songs()->orderBy('position')->firstOrFail();

    // Todo aprobado: una v2 subida y sin verificar no la reabre.
    $sinVerificar = Version::factory()->create(['song_id' => $cancion->id, 'version_number' => 2]);
    expect(consultarEntregas()['productions'])->toBe([]);

    $sinVerificar->forceDelete();
    verificadaDeMetricas($cancion, 2, '2026-12-10T15:00:00Z');
    $reabierta = consultarEntregas()['productions'];

    expect($reabierta)->toHaveCount(1)
        ->and($reabierta[0]['songs_approved'])->toBe(1)
        ->and($reabierta[0]['songs_pending'])->toBe(1);
});

/*
| F3 — Días en Guayaquil
*/

it('cuenta los días desde la primera versión en Guayaquil', function () {
    // El 8 a las 03:00 UTC es el 7 a las 22:00 en Guayaquil: 7 días, y no 6.
    produccionConAvance('Raíces', '2027-01-15', 3, 2, '2026-12-08T03:00:00Z');

    $produccion = consultarEntregas()['productions'][0];

    expect($produccion['forecast']['days_elapsed'])->toBe(7)
        ->and($produccion['forecast']['estimated_finish'])->toBe('2026-12-18')
        ->and($produccion['state'])->toBe('on_time');
});

it('toma el día de hoy en Guayaquil', function () {
    // El 15 a las 03:00 UTC sigue siendo el 14 en Guayaquil: vence hoy, no está vencida.
    $this->travelTo(CarbonImmutable::parse('2026-12-15T03:00:00Z'));
    produccionConAvance('Raíces', '2026-12-14', 3, 2, '2026-12-07T15:00:00Z');

    $produccion = consultarEntregas()['productions'][0];

    expect($produccion['bucket'])->toBe('two_days')
        ->and($produccion['state'])->toBe('late')
        ->and($produccion['forecast']['days_elapsed'])->toBe(7);
});

it('toma la versión más antigua de toda la producción', function () {
    $produccion = produccionDeMetricas(['due_date' => '2027-01-15']);
    decididaDeMetricas(cancionDeMetricas($produccion, 1), 1, 'aprobada', '2026-12-09T15:00:00Z');
    $segunda = cancionDeMetricas($produccion, 2);
    decididaDeMetricas($segunda, 1, 'cambios_pedidos', '2026-11-30T15:00:00Z');
    decididaDeMetricas($segunda, 2, 'aprobada', '2026-12-10T15:00:00Z');
    verificadaDeMetricas(cancionDeMetricas($produccion, 3), 1, '2026-12-11T15:00:00Z');

    expect(consultarEntregas()['productions'][0]['forecast']['days_elapsed'])->toBe(14);
});

/*
| F4 — Lo borrado no cuenta
*/

it('no cuenta lo borrado', function (string $borrar) {
    $base = produccionConAvance('Base', '2026-12-20', 3, 2, '2026-12-01T15:00:00Z');

    // Lo que se borra es más antiguo: si contara, movería la primera fecha.
    match ($borrar) {
        'producción' => produccionConAvance('Otra', '2026-12-18', 3, 1, '2026-10-01T15:00:00Z')->delete(),
        'canción' => (function () use ($base): void {
            $cancion = cancionDeMetricas($base, 4);
            decididaDeMetricas($cancion, 1, 'aprobada', '2026-10-01T15:00:00Z');
            $cancion->delete();
        })(),
        'versión' => decididaDeMetricas(
            $base->songs()->where('position', 3)->firstOrFail(), 1, 'aprobada', '2026-10-01T15:00:00Z',
        )->delete(),
    };

    $producciones = consultarEntregas()['productions'];

    expect($producciones)->toHaveCount(1)
        ->and($producciones[0]['id'])->toBe($base->id)
        ->and($producciones[0]['songs_total'])->toBe(3)
        ->and($producciones[0]['songs_approved'])->toBe(2)
        ->and($producciones[0]['forecast']['days_elapsed'])->toBe(13);
})->with(['producción', 'canción', 'versión']);

/*
| F5 — Solo el productor
*/

it('rechaza sin token con 401 UNAUTHENTICATED', function () {
    $this->getJson('/api/v1/dashboard/deliveries')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('rechaza sin rol productor con 403 FORBIDDEN', function (?string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson('/api/v1/dashboard/deliveries')
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with([
    'rol artista' => ['artista'],
    'sin rol' => [null],
]);

/*
| F6 — Consultas constantes y sin series
*/

it('no crece en consultas ni lee las series', function () {
    /** @return list<string> */
    $registrar = function (): array {
        DB::flushQueryLog();
        DB::enableQueryLog();
        consultarEntregas();
        DB::disableQueryLog();

        return array_column(DB::getQueryLog(), 'query');
    };

    produccionConAvance('Una', '2026-12-20', 2, 1, '2026-12-01T15:00:00Z');
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach (['Dos', 'Tres', 'Cuatro'] as $nombre) {
        produccionConAvance($nombre, '2026-12-20', 5, 3, '2026-12-01T15:00:00Z');
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna);

    $deVersiones = array_filter($consultas, fn (string $sql): bool => str_contains($sql, 'from "versions"'));
    expect($deVersiones)->not->toBeEmpty('No consulta `versions`.');

    foreach ($deVersiones as $sql) {
        $columnas = strstr($sql, ' from "versions"', true);
        expect(str_contains($columnas, '*'))->toBeFalse("Selecciona todas las columnas: {$columnas}")
            ->and(str_contains($columnas, 'analysis'))->toBeFalse("Lee la columna analysis: {$columnas}");
    }
});
