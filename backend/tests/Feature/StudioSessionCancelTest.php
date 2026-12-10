<?php

declare(strict_types=1);

use App\Auth\UserRepository;
use App\Models\Production;
use App\Models\StudioSession;
use App\Services\StudioSessionService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Cancelar una sesión: POST /api/v1/studio-sessions/{session}/cancel
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.8, §3.12 y §4 (#13, #14). Cancelar no
| borra: la fila se queda como historial y el horario queda libre.
|
| TS-34 (docs/specs/backend/HU-23.md §3.6 y §4, #15–#17): el artista cancela
| sesiones de sus producciones con 36 horas de antelación.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

it('el productor cancela la sesión', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson(urlDeCancelacion($id));

    $response->assertOk()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.status', 'cancelada')
        ->assertJsonPath('data.cancelled_at', '2026-12-02T15:00:00+00:00')
        ->assertJsonPath('data.production', produccionDeSesion($production))
        ->assertJsonPath('data.creator', ['role' => 'productor', 'name' => null]);

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('cancelada')
        ->and(CarbonImmutable::parse($fila->cancelled_at)->utc()->toDateTimeString())->toBe('2026-12-02 15:00:00')
        ->and(CarbonImmutable::parse($fila->starts_at)->utc()->toDateTimeString())->toBe('2026-12-10 19:00:00');
});

// Enmienda del rechazo (HU-23 backend §3.6 y §3.10, #33 y #34).
it('el productor no cancela una solicitud', function () {
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'Una solicitud se rechaza, no se cancela.');

    expect(DB::table('studio_sessions')->where('id', $id)->value('status'))->toBe('solicitada');
});

it('no cancela una solicitud rechazada', function (string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'rechazada', usuarioDelToken());
    $antes = DB::table('studio_sessions')->where('id', $id)->sole();
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeCancelacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.status.0', 'No se puede cancelar una solicitud rechazada.');

    expect(DB::table('studio_sessions')->where('id', $id)->sole())->toEqual($antes);
})->with(['productor', 'artista']);

it('libera el horario al cancelar', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))->assertOk();

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))->assertCreated();

    expect(DB::table('studio_sessions')->count())->toBe(2)
        ->and(DB::table('studio_sessions')->where('id', $id)->value('status'))->toBe('cancelada');
});

it('no cancela dos veces', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'cancelada');
    $canceladaEn = DB::table('studio_sessions')->where('id', $id)->value('cancelled_at');
    impersonarToken(claimsDeToken('productor'));
    $this->travel(1)->days();

    $this->postJson(urlDeCancelacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'La sesión ya está cancelada.');

    expect(DB::table('studio_sessions')->where('id', $id)->value('cancelled_at'))->toBe($canceladaEn);
});

/*
 * Carrera entre dos peticiones: el modelo se leyó confirmado y otra petición la
 * canceló antes de escribir. El servicio debe decidir con la fila actual.
 */
it('no vuelve a cancelar una sesión que otra petición ya canceló', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $leida = StudioSession::query()->findOrFail($id);
    $productor = (new UserRepository)->fromAccessToken(claimsDeToken('productor'));
    app(StudioSessionService::class)->cancelSession($productor, StudioSession::query()->findOrFail($id));
    $canceladaEn = DB::table('studio_sessions')->where('id', $id)->value('cancelled_at');
    $this->travel(1)->minutes();

    expect(fn () => app(StudioSessionService::class)->cancelSession($productor, $leida))
        ->toThrow(ValidationException::class, 'La sesión ya está cancelada.');
    expect(DB::table('studio_sessions')->where('id', $id)->value('cancelled_at'))->toBe($canceladaEn);
});

it('no edita una sesión que otra petición ya canceló', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $leida = StudioSession::query()->findOrFail($id);
    $productor = (new UserRepository)->fromAccessToken(claimsDeToken('productor'));
    app(StudioSessionService::class)->cancelSession($productor, StudioSession::query()->findOrFail($id));

    expect(fn () => app(StudioSessionService::class)->updateSession($productor, $leida, [
        'production_id' => $production->id,
        'starts_at' => '2026-12-11T14:00:00-05:00',
        'ends_at' => '2026-12-11T16:00:00-05:00',
    ]))->toThrow(ValidationException::class, 'No se puede editar una sesión cancelada.');
    expect(CarbonImmutable::parse(DB::table('studio_sessions')->where('id', $id)->value('starts_at'))->toIso8601String())
        ->toBe('2026-12-10T19:00:00+00:00');
});

it('cancela una sesión pasada', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-11-20T14:00:00-05:00', '2026-11-20T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelada');
});

it('el rol desconocido no cancela sesiones', function (?string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeCancelacion($id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('confirmada')
        ->and($fila->cancelled_at)->toBeNull();
})->with(['desconocido', 'sin rol' => null]);

it('responde 404 si la sesión no existe', function (string $id) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/cancel');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
})->with([
    'id inexistente' => [(string) Str::uuid()],
    'id no UUID' => ['no-es-un-uuid'],
]);

// Guarda de regresión (#14): puede nacer en verde; el C3 la pone en rojo registrando una ruta de borrado.
it('las sesiones no se borran', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $response = $this->deleteJson(urlDeSesion($id));

    expect($response->status())->toBeGreaterThanOrEqual(400);

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('confirmada')
        ->and($fila->cancelled_at)->toBeNull();
});

/*
|--------------------------------------------------------------------------
| TS-34 — El artista cancela con antelación (HU-23 §3.6, #15–#17)
|--------------------------------------------------------------------------
*/

it('el artista cancela con 36 horas de antelación', function (string $status, bool $suya) {
    $production = artistaConAcceso();
    $id = crearSesion(
        $production,
        '2026-12-10T14:00:00-05:00',
        '2026-12-10T16:00:00-05:00',
        $status,
        $suya ? usuarioDelToken() : null,
    );
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeCancelacion($id))
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelada')
        ->assertJsonPath('data.cancelled_at', '2026-12-02T15:00:00+00:00');

    expect(DB::table('studio_sessions')->where('id', $id)->value('status'))->toBe('cancelada');
})->with([
    'su solicitud' => ['solicitada', true],
    'una confirmada que registró el productor' => ['confirmada', false],
]);

it('acepta la cancelación con 36 horas exactas', function () {
    $production = artistaConAcceso();
    // El reloj marca el 2 de diciembre a las 10:00 en UTC-5.
    $id = crearSesion($production, '2026-12-03T22:00:00-05:00', '2026-12-04T00:00:00-05:00');
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeCancelacion($id))->assertOk();
});

it('exige 36 horas de antelación al artista', function (string $inicio, string $fin) {
    $production = artistaConAcceso();
    $id = crearSesion($production, $inicio, $fin);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeCancelacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_ANTELACION_CANCELACION);

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('confirmada')
        ->and($fila->cancelled_at)->toBeNull();
})->with([
    'un segundo menos de 36 horas' => ['2026-12-03T21:59:59-05:00', '2026-12-04T00:00:00-05:00'],
    'una sesión pasada' => ['2026-11-20T14:00:00-05:00', '2026-11-20T16:00:00-05:00'],
]);

it('el artista no cancela sesiones sin acceso', function (Closure $preparar) {
    $production = $preparar();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeCancelacion($id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(DB::table('studio_sessions')->where('id', $id)->value('status'))->toBe('confirmada');
})->with('sin acceso efectivo');

// TS-102 §3.3 (#13): la respuesta queda como historial.
it('cancelar conserva la respuesta', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', asistencia: 'no_asistira');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'no_asistira');

    expect(DB::table('studio_sessions')->where('id', $id)->value('artist_attendance'))->toBe('no_asistira');
});
