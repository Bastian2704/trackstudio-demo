<?php

declare(strict_types=1);

use App\Models\Production;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Cancelar una sesión: POST /api/v1/studio-sessions/{session}/cancel
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.8, §3.12 y §4 (#13, #14). Cancelar no
| borra: la fila se queda como historial y el horario queda libre.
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
        ->assertJsonPath('data.production', ['id' => $production->id, 'name' => $production->name])
        ->assertJsonPath('data.creator', ['role' => 'productor', 'name' => null]);

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('cancelada')
        ->and(CarbonImmutable::parse($fila->cancelled_at)->utc()->toDateTimeString())->toBe('2026-12-02 15:00:00')
        ->and(CarbonImmutable::parse($fila->starts_at)->utc()->toDateTimeString())->toBe('2026-12-10 19:00:00');
});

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

it('cancela una sesión pasada', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-11-20T14:00:00-05:00', '2026-11-20T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeCancelacion($id))
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelada');
});

it('solo el productor cancela sesiones', function (?string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeCancelacion($id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    $fila = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($fila->status)->toBe('confirmada')
        ->and($fila->cancelled_at)->toBeNull();
})->with(['artista con acceso' => 'artista', 'desconocido', 'sin rol' => null]);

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
