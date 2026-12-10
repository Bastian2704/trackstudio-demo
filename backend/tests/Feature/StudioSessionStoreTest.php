<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Production;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Registrar una sesión: POST /api/v1/studio-sessions
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.4, §3.6, §3.10, §3.12 y §4 (#5–#10).
| Solo el productor registra, siempre en `confirmada`, sin solapar otra
| sesión confirmada.
|
| TS-34 (docs/specs/backend/HU-23.md §3.4 y §4, #7–#11): el artista solicita
| en `solicitada`, con 4 horas de antelación y sin pisar una confirmada.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

it('el productor registra una sesión confirmada', function () {
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['notes' => 'Tomas de voz.']));

    $response->assertCreated()
        ->assertJsonPath('data.production_id', $production->id)
        ->assertJsonPath('data.production', produccionDeSesion($production))
        ->assertJsonPath('data.starts_at', '2026-12-10T19:00:00+00:00')
        ->assertJsonPath('data.ends_at', '2026-12-10T21:00:00+00:00')
        ->assertJsonPath('data.status', 'confirmada')
        ->assertJsonPath('data.notes', 'Tomas de voz.')
        ->assertJsonPath('data.creator', ['role' => 'productor', 'name' => null])
        ->assertJsonPath('data.cancelled_at', null)
        ->assertJsonPath('data.created_at', '2026-12-02T15:00:00+00:00')
        ->assertJsonPath('data.updated_at', '2026-12-02T15:00:00+00:00');

    $productor = usuarioDelToken();

    expect($productor)->not->toBeNull()
        ->and(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION)
        ->and(Str::isUuid($response->json('data.id')))->toBeTrue()
        ->and($response->json('data.created_by'))->toBe($productor->id)
        ->and($response->json('data.starts_at'))->toMatch(FORMATO_ISO_8601_CON_OFFSET);

    $fila = DB::table('studio_sessions')->sole();

    expect($fila->id)->toBe($response->json('data.id'))
        ->and($fila->production_id)->toBe($production->id)
        ->and($fila->status)->toBe('confirmada')
        ->and($fila->cancelled_at)->toBeNull()
        ->and($fila->created_by)->toBe($productor->id)
        ->and($fila->notes)->toBe('Tomas de voz.')
        ->and(CarbonImmutable::parse($fila->starts_at)->utc()->toDateTimeString())->toBe('2026-12-10 19:00:00')
        ->and(CarbonImmutable::parse($fila->ends_at)->utc()->toDateTimeString())->toBe('2026-12-10 21:00:00');
});

it('acepta notas de 2000 caracteres', function () {
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['notes' => str_repeat('a', 2000)]))
        ->assertCreated();
});

it('acepta un fin en otra zona horaria si es posterior al inicio', function () {
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    // 21:00 UTC son las 16:00 en UTC-5: dos horas después del inicio.
    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['ends_at' => '2026-12-10T21:00:00+00:00']))
        ->assertCreated()
        ->assertJsonPath('data.ends_at', '2026-12-10T21:00:00+00:00');
});

// Decisión 9 de la spec: anotar una sesión que ya ocurrió es válido.
it('registra una sesión en el pasado', function () {
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, [
        'starts_at' => '2026-11-20T14:00:00-05:00',
        'ends_at' => '2026-11-20T16:00:00-05:00',
    ]))->assertCreated();
});

it('valida la sesión', function (Closure $cuerpo, string $campo) {
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), $cuerpo($production))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors([$campo]);

    expect(DB::table('studio_sessions')->count())->toBe(0);
})->with([
    'sin producción' => [fn (Production $p): array => Arr::except(datosDeSesion($p->id), 'production_id'), 'production_id'],
    'producción no UUID' => [fn (Production $p): array => datosDeSesion('no-es-un-uuid'), 'production_id'],
    'producción inexistente' => [fn (Production $p): array => datosDeSesion((string) Str::uuid()), 'production_id'],
    'producción borrada' => [function (Production $p): array {
        $p->delete();

        return datosDeSesion($p->id);
    }, 'production_id'],
    'sin inicio' => [fn (Production $p): array => Arr::except(datosDeSesion($p->id), 'starts_at'), 'starts_at'],
    'inicio sin offset' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => '2026-12-10T14:00:00']), 'starts_at'],
    'inicio con Z' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => '2026-12-10T19:00:00Z']), 'starts_at'],
    'inicio con milisegundos' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => '2026-12-10T14:00:00.000-05:00']), 'starts_at'],
    'inicio sin T ni segundos' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => '2026-12-10 14:00']), 'starts_at'],
    'inicio no texto' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => 20261210]), 'starts_at'],
    'sin fin' => [fn (Production $p): array => Arr::except(datosDeSesion($p->id), 'ends_at'), 'ends_at'],
    'fin sin offset' => [fn (Production $p): array => datosDeSesion($p->id, ['ends_at' => '2026-12-10T16:00:00']), 'ends_at'],
    'fin igual al inicio' => [fn (Production $p): array => datosDeSesion($p->id, ['ends_at' => '2026-12-10T14:00:00-05:00']), 'ends_at'],
    'fin anterior al inicio' => [fn (Production $p): array => datosDeSesion($p->id, ['ends_at' => '2026-12-10T13:00:00-05:00']), 'ends_at'],
    // 18:30 UTC son las 13:30 en UTC-5: antes del inicio aunque el texto parezca posterior.
    'fin anterior en otra zona' => [fn (Production $p): array => datosDeSesion($p->id, ['ends_at' => '2026-12-10T18:30:00+00:00']), 'ends_at'],
    'notas de 2001 caracteres' => [fn (Production $p): array => datosDeSesion($p->id, ['notes' => str_repeat('a', 2001)]), 'notes'],
    'notas no texto' => [fn (Production $p): array => datosDeSesion($p->id, ['notes' => ['a']]), 'notes'],
]);

it('bloquea el solape con una sesión confirmada', function (string $inicio, string $fin) {
    $production = Production::factory()->create();
    crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['starts_at' => $inicio, 'ends_at' => $fin]))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    expect(DB::table('studio_sessions')->count())->toBe(1);
})->with([
    'empieza dentro' => ['2026-12-10T15:00:00-05:00', '2026-12-10T17:00:00-05:00'],
    'termina dentro' => ['2026-12-10T13:00:00-05:00', '2026-12-10T15:00:00-05:00'],
    'queda dentro' => ['2026-12-10T14:30:00-05:00', '2026-12-10T15:30:00-05:00'],
    'la contiene' => ['2026-12-10T13:00:00-05:00', '2026-12-10T17:00:00-05:00'],
    'el mismo horario' => ['2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00'],
    'el último minuto' => ['2026-12-10T15:59:00-05:00', '2026-12-10T18:00:00-05:00'],
    'la misma hora en UTC' => ['2026-12-10T19:00:00+00:00', '2026-12-10T21:00:00+00:00'],
]);

it('admite lo que no se solapa con una confirmada', function (string $inicio, string $fin) {
    $otra = Production::factory()->create();
    crearSesion($otra, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    crearSesion($otra, '2026-12-10T18:00:00-05:00', '2026-12-10T20:00:00-05:00', 'cancelada');
    crearSesion($otra, '2026-12-10T20:00:00-05:00', '2026-12-10T22:00:00-05:00', 'solicitada');
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['starts_at' => $inicio, 'ends_at' => $fin]))
        ->assertCreated();
})->with([
    'contigua después' => ['2026-12-10T16:00:00-05:00', '2026-12-10T18:00:00-05:00'],
    'contigua antes' => ['2026-12-10T12:00:00-05:00', '2026-12-10T14:00:00-05:00'],
    'contigua en UTC' => ['2026-12-10T21:00:00+00:00', '2026-12-10T23:00:00+00:00'],
    'encima de una cancelada' => ['2026-12-10T18:00:00-05:00', '2026-12-10T20:00:00-05:00'],
    'encima de una solicitada' => ['2026-12-10T20:00:00-05:00', '2026-12-10T22:00:00-05:00'],
    'otro día a la misma hora' => ['2026-12-11T14:00:00-05:00', '2026-12-11T16:00:00-05:00'],
]);

it('traduce la carrera del solape a 422', function () {
    $production = Production::factory()->create();
    $otra = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    // Otra petición registra una sesión que se cruza justo antes del INSERT, ya pasado el chequeo.
    Event::listen('eloquent.creating: App\Models\StudioSession', function () use ($otra): void {
        crearSesion($otra, '2026-12-10T14:30:00-05:00', '2026-12-10T15:30:00-05:00');
    });

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    // El fallo solo abortó su savepoint, que también se lleva la fila del listener: la base sigue usable.
    expect(DB::table('studio_sessions')->count())->toBe(0);
});

it('el rol desconocido no registra sesiones', function (?string $rol) {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(DB::table('studio_sessions')->count())->toBe(0);
})->with(['desconocido', 'sin rol' => null]);

// Desde HU-23 el artista pasa la Policy; el orden de D3.1 se comprueba con el rol desconocido.
it('responde 403 al rol desconocido aunque el cuerpo sea inválido', function () {
    artistaConAcceso();
    impersonarToken(claimsDeToken('desconocido'));

    $this->postJson(urlDeSesiones(), [])
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
});

it('rechaza sin identidad', function () {
    exigirRuta('POST', 'api/v1/studio-sessions');
    $production = Production::factory()->create();

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('no agenda sesiones de un artista inactivo', function () {
    $production = Production::factory()->create();
    $production->artist()->update(['status' => ArtistStatus::Inactivo]);
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.production_id.0', 'No se puede agendar una sesión para un artista inactivo.');

    expect(DB::table('studio_sessions')->count())->toBe(0);
});

/*
|--------------------------------------------------------------------------
| TS-34 — El artista solicita una sesión (HU-23 §3.4, #7–#10)
|--------------------------------------------------------------------------
*/

it('el artista solicita una sesión', function () {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $response = $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['notes' => 'Quiero grabar coros.']));

    $artista = usuarioDelToken();

    $response->assertCreated()
        ->assertJsonPath('data.status', 'solicitada')
        ->assertJsonPath('data.cancelled_at', null)
        ->assertJsonPath('data.created_by', $artista?->id)
        ->assertJsonPath('data.creator', ['role' => 'artista', 'name' => $production->artist->name])
        ->assertJsonPath('data.production', produccionDeSesion($production));

    $fila = DB::table('studio_sessions')->sole();

    expect($fila->status)->toBe('solicitada')
        ->and($fila->created_by)->toBe($artista?->id)
        ->and($fila->cancelled_at)->toBeNull()
        ->and($fila->notes)->toBe('Quiero grabar coros.');
});

it('acepta una solicitud con 4 horas exactas de antelación', function () {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken('artista'));

    // El reloj marca las 10:00 en UTC-5.
    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, [
        'starts_at' => '2026-12-02T14:00:00-05:00',
        'ends_at' => '2026-12-02T16:00:00-05:00',
    ]))->assertCreated();
});

it('exige 4 horas de antelación al artista', function (string $inicio, string $fin) {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id, ['starts_at' => $inicio, 'ends_at' => $fin]))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_ANTELACION_SOLICITUD);

    expect(DB::table('studio_sessions')->count())->toBe(0);
})->with([
    // El fin queda lejos: la regla mira el inicio, no el fin.
    'un segundo menos de 4 horas' => ['2026-12-02T13:59:59-05:00', '2026-12-02T18:00:00-05:00'],
    'en el pasado' => ['2026-12-01T10:00:00-05:00', '2026-12-01T12:00:00-05:00'],
]);

it('el artista no solicita para una producción sin acceso', function (Closure $preparar) {
    $production = $preparar();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(DB::table('studio_sessions')->count())->toBe(0);
})->with('sin acceso efectivo');

it('una producción inexistente sigue siendo 422 para el artista', function () {
    artistaConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion((string) Str::uuid()))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['production_id']);
});

it('la solicitud no pisa una sesión confirmada', function () {
    $production = artistaConAcceso();
    crearSesion(Production::factory()->create(), '2026-12-10T15:00:00-05:00', '2026-12-10T17:00:00-05:00');
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    expect(DB::table('studio_sessions')->count())->toBe(1);
});

it('la solicitud puede cruzarse con otra solicitud o tocar una confirmada', function (string $inicio, string $fin, string $status) {
    $production = artistaConAcceso();
    crearSesion(Production::factory()->create(), $inicio, $fin, $status);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))->assertCreated();
})->with([
    'otra solicitada encima' => ['2026-12-10T15:00:00-05:00', '2026-12-10T17:00:00-05:00', 'solicitada'],
    'confirmada contigua' => ['2026-12-10T16:00:00-05:00', '2026-12-10T18:00:00-05:00', 'confirmada'],
]);

// TS-102 §3.3 (#8): el productor registra sin respuesta; la solicitud del artista ya dice que irá.
it('la respuesta inicial depende de quién crea la sesión', function (string $rol, string $esperada) {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertCreated()
        ->assertJsonPath('data.artist_attendance', $esperada);

    expect(DB::table('studio_sessions')->sole()->artist_attendance)->toBe($esperada);
})->with([
    'el productor registra' => ['productor', 'sin_responder'],
    'el artista solicita' => ['artista', 'asistira'],
]);
