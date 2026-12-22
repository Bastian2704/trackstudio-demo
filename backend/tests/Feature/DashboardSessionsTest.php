<?php

declare(strict_types=1);

use App\Models\Artist;
use App\Models\Production;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-107 — Sesiones: GET /api/v1/dashboard/sessions (F7-F10)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-107.md §3.6 y §4. F9 y F10 cubren también
| /dashboard/today. «Ahora» es el lunes 14 de diciembre de 2026 a las 10:42
| en Guayaquil.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/*
| F7 — Forma exacta y rango
*/

it('da la forma exacta de las sesiones', function () {
    $neon = produccionDeMetricas(['name' => 'Neón']);
    $hoy = crearSesion($neon, '2026-12-14T15:00:00Z', '2026-12-14T18:00:00Z', asistencia: 'asistira');
    crearSesion($neon, '2026-12-02T15:00:00Z', '2026-12-02T17:00:00Z', asistencia: 'no_asistira');
    crearSesion($neon, '2026-12-10T15:00:00Z', '2026-12-10T16:30:00Z');
    crearSesion($neon, '2026-12-17T15:00:00Z', '2026-12-17T18:00:00Z', 'solicitada', asistencia: 'asistira');

    // `toEqual`: los decimales exactos viajan como enteros en el JSON.
    $sesiones = consultarSesionesDelDashboard();
    expect($sesiones)->toEqual([
        'period' => ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        'today' => [[
            'id' => $hoy,
            'production' => ['id' => $neon->id, 'name' => 'Neón'],
            'artist' => ['id' => $neon->artist->id, 'name' => $neon->artist->name],
            'starts_at' => '2026-12-14T15:00:00+00:00',
            'ends_at' => '2026-12-14T18:00:00+00:00',
            'status' => 'confirmada',
            'artist_attendance' => 'asistira',
        ]],
        'this_week' => 1,
        'pending_requests' => 1,
        'weekly_average' => 0.5,
        'studio_hours' => 6.5,
        'attendance' => ['sin_responder' => 1, 'asistira' => 1, 'no_asistira' => 1],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ])
        ->and(array_keys($sesiones['attendance']))->toBe(['sin_responder', 'asistira', 'no_asistira']);
});

it('mantiene la forma sin sesiones', function () {
    expect(consultarSesionesDelDashboard('week'))->toEqual([
        'period' => ['type' => 'week', 'start' => '2026-12-14', 'end' => '2026-12-20'],
        'today' => [],
        'this_week' => 0,
        'pending_requests' => 0,
        'weekly_average' => 0,
        'studio_hours' => 0,
        'attendance' => ['sin_responder' => 0, 'asistira' => 0, 'no_asistira' => 0],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('lee todas las fechas que necesita cada cifra', function (string $ahora, string $periodo, string $inicio, string $estado, string $cifra, float $valor) {
    $this->travelTo(CarbonImmutable::parse($ahora));
    $empieza = CarbonImmutable::parse($inicio);
    crearSesion(produccionDeMetricas(), $inicio, $empieza->addHour()->toIso8601String(), $estado);

    expect(consultarSesionesDelDashboard($periodo)[$cifra])->toEqual($valor);
})->with([
    'hace cuatro semanas, con el periodo en la semana' => [AHORA_DE_METRICAS, 'week', '2026-11-16T05:00:00Z', 'confirmada', 'weekly_average', 0.3],
    'el último día del mes por la noche' => [AHORA_DE_METRICAS, 'month', '2027-01-01T04:00:00Z', 'confirmada', 'studio_hours', 1.0],
    'el primer día de un mes que empieza antes que las cuatro semanas' => ['2026-08-31T15:00:00Z', 'month', '2026-08-01T05:00:00Z', 'confirmada', 'studio_hours', 1.0],
    'el domingo de una semana que acaba en otro mes' => ['2026-12-30T15:00:00Z', 'month', '2027-01-04T03:00:00Z', 'confirmada', 'this_week', 1.0],
    'una solicitud de dentro de dos meses' => [AHORA_DE_METRICAS, 'week', '2027-02-10T15:00:00Z', 'solicitada', 'pending_requests', 1.0],
]);

/*
| F8 — Las cifras cuadran
*/

it('cuenta las mismas solicitudes que «Para hoy»', function () {
    $produccion = produccionDeMetricas();
    crearSesion($produccion, '2026-12-14T15:00:00Z', '2026-12-14T17:00:00Z', 'solicitada');
    crearSesion($produccion, '2026-12-15T00:00:00Z', '2026-12-15T02:00:00Z', 'solicitada');
    crearSesion($produccion, '2027-02-10T15:00:00Z', '2027-02-10T17:00:00Z', 'solicitada');

    $solicitudes = array_filter(consultarParaHoy()['pending'], fn (array $p): bool => $p['type'] === 'session_request');
    $sesiones = consultarSesionesDelDashboard();

    expect($sesiones['pending_requests'])->toBe(2)
        ->and($solicitudes)->toHaveCount(2)
        // La de las 10:00 ya pasó: ni en la agenda ni en la cuenta.
        ->and($sesiones['today'])->toHaveCount(1);
});

it('cuenta las sesiones de una producción borrada', function () {
    $produccion = produccionDeMetricas(['name' => 'Luz']);
    crearSesion($produccion, '2026-12-14T20:00:00Z', '2026-12-14T22:00:00Z');
    $artista = $produccion->artist;
    $produccion->delete();
    $artista->delete();

    $sesiones = consultarSesionesDelDashboard();

    expect($sesiones['studio_hours'])->toEqual(2)
        ->and($sesiones['today'][0]['production']['name'])->toBe('Luz')
        ->and($sesiones['today'][0]['artist']['name'])->toBe($artista->name);
});

/*
| F9 — Solo el productor y periodo válido (las dos rutas)
*/

dataset('rutas de TS-107', [
    'para hoy' => ['/api/v1/dashboard/today'],
    'sesiones' => ['/api/v1/dashboard/sessions'],
]);

it('rechaza sin token con 401 UNAUTHENTICATED', function (string $ruta) {
    $this->getJson($ruta)->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
})->with('rutas de TS-107');

it('rechaza sin rol productor con 403 FORBIDDEN', function (string $ruta, ?string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson($ruta)->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
})->with('rutas de TS-107')->with(['rol artista' => ['artista'], 'sin rol' => [null]]);

it('rechaza un periodo inválido y sin él usa el mes', function (string $ruta) {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson("{$ruta}?period=year")->assertUnprocessable()->assertJsonPath('code', 'VALIDATION_ERROR');
    $this->getJson($ruta)->assertOk()->assertJsonPath('data.period.type', 'month');
})->with('rutas de TS-107');

/*
| F10 — Consultas constantes y sin series (las dos rutas)
*/

it('no crece en consultas ni lee las series', function (string $ruta) {
    /** @return list<string> */
    $registrar = function () use ($ruta): array {
        impersonarToken(claimsDeToken('productor'));
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson($ruta)->assertOk();
        DB::disableQueryLog();

        return array_column(DB::getQueryLog(), 'query');
    };

    $llenar = function (int $dia): void {
        $produccion = produccionConAvance("Producción {$dia}", '2026-12-12', 3, 1, '2026-12-01T15:00:00Z');
        crearSesion($produccion, "2026-12-{$dia}T15:00:00Z", "2026-12-{$dia}T17:00:00Z");
        crearSesion($produccion, "2026-12-{$dia}T20:00:00Z", "2026-12-{$dia}T22:00:00Z", 'solicitada');
        $invitado = Artist::factory()->create(['invitation_expires_at' => now()->subDay()]);
        crearAcceso(Production::factory()->create(['artist_id' => $invitado->id, 'due_date' => null]));
    };

    $llenar(15);
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach ([16, 17, 18] as $dia) {
        $llenar($dia);
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna);

    foreach ($consultas as $sql) {
        expect(str_contains($sql, 'analysis'))->toBeFalse("Lee la columna analysis: {$sql}")
            ->and(str_contains($sql, 'select * from "versions"'))->toBeFalse("Selecciona todas las columnas: {$sql}");
    }
})->with('rutas de TS-107');
