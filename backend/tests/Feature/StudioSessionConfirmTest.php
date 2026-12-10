<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Production;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-34 — Confirmar una solicitud: POST /api/v1/studio-sessions/{session}/confirm
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-23.md §3.7, §3.8 y §4 (#18–#23). Solo el
| productor confirma, solo una `solicitada`, y confirmar aplica la regla de
| solapes con las demás confirmadas.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

/** Solicitud del artista del token, el 10 de diciembre de 14:00 a 16:00 en UTC-5. Devuelve [producción, id]. */
function solicitudPendiente(): array
{
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken());

    return [$production, $id];
}

function estadoDeLaSesion(string $id): string
{
    return DB::table('studio_sessions')->where('id', $id)->value('status');
}

it('el productor confirma una solicitud', function () {
    [$production, $id] = solicitudPendiente();
    DB::table('studio_sessions')->where('id', $id)->update(['notes' => 'Coros del sencillo.']);
    $antes = DB::table('studio_sessions')->where('id', $id)->sole();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson(urlDeConfirmacion($id));

    $response->assertOk()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.status', 'confirmada')
        ->assertJsonPath('data.cancelled_at', null)
        ->assertJsonPath('data.notes', 'Coros del sencillo.')
        ->assertJsonPath('data.production', produccionDeSesion($production))
        ->assertJsonPath('data.creator', ['role' => 'artista', 'name' => $production->artist->name]);

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $despues = DB::table('studio_sessions')->where('id', $id)->sole();

    expect($despues->status)->toBe('confirmada')
        ->and($despues->cancelled_at)->toBeNull()
        ->and($despues->created_by)->toBe($antes->created_by)
        ->and($despues->production_id)->toBe($antes->production_id)
        ->and($despues->starts_at)->toBe($antes->starts_at)
        ->and($despues->ends_at)->toBe($antes->ends_at);
});

it('bloquea la confirmación que se solapa con una confirmada', function () {
    [, $id] = solicitudPendiente();
    crearSesion(Production::factory()->create(), '2026-12-10T15:00:00-05:00', '2026-12-10T17:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    expect(estadoDeLaSesion($id))->toBe('solicitada');
});

it('admite confirmar una solicitud contigua a una confirmada', function () {
    [, $id] = solicitudPendiente();
    crearSesion(Production::factory()->create(), '2026-12-10T16:00:00-05:00', '2026-12-10T18:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))->assertOk();

    expect(estadoDeLaSesion($id))->toBe('confirmada');
});

it('traduce la carrera del solape a 422', function () {
    [, $id] = solicitudPendiente();
    $otra = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    // Otra petición confirma una sesión que se cruza justo antes del UPDATE, ya pasado el chequeo.
    Event::listen('eloquent.updating: App\Models\StudioSession', function () use ($otra): void {
        crearSesion($otra, '2026-12-10T14:30:00-05:00', '2026-12-10T15:30:00-05:00');
    });

    $this->postJson(urlDeConfirmacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    // El fallo solo abortó su savepoint, que también se lleva la fila del listener: la base sigue usable.
    expect(DB::table('studio_sessions')->count())->toBe(1)
        ->and(estadoDeLaSesion($id))->toBe('solicitada');
});

it('solo confirma solicitudes', function (string $status) {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', $status);
    $antes = DB::table('studio_sessions')->where('id', $id)->sole();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'Solo se puede confirmar una solicitud.');

    expect(DB::table('studio_sessions')->where('id', $id)->sole())->toEqual($antes);
})->with(['confirmada', 'cancelada']);

it('confirma una solicitud que ya empezó', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-02T09:00:00-05:00', '2026-12-02T11:00:00-05:00', 'solicitada');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))->assertOk();

    expect(estadoDeLaSesion($id))->toBe('confirmada');
});

it('no confirma la sesión de un artista inactivo', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    $production->artist()->update(['status' => ArtistStatus::Inactivo]);
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.production_id.0', 'No se puede agendar una sesión para un artista inactivo.');

    expect(estadoDeLaSesion($id))->toBe('solicitada');
});

it('responde 404 si la producción está borrada', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/confirm');
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-11-20T14:00:00-05:00', '2026-11-20T16:00:00-05:00', 'solicitada');
    $production->delete();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');

    expect(estadoDeLaSesion($id))->toBe('solicitada');
});

it('solo el productor confirma', function (?string $rol) {
    [, $id] = solicitudPendiente();
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeConfirmacion($id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(estadoDeLaSesion($id))->toBe('solicitada');
})->with(['artista con acceso' => 'artista', 'desconocido', 'sin rol' => null]);

it('rechaza sin identidad', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/confirm');
    [, $id] = solicitudPendiente();

    $this->postJson(urlDeConfirmacion($id))
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('responde 404 si la sesión no existe', function (string $id) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/confirm');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
})->with([
    'id inexistente' => [(string) Str::uuid()],
    'id no UUID' => ['no-es-un-uuid'],
]);

// TS-102 §3.3 (#12): la pidió el artista, así que sigue diciendo que irá.
it('confirmar conserva la respuesta', function () {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken(), 'asistira');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeConfirmacion($id))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'asistira');

    expect(DB::table('studio_sessions')->where('id', $id)->value('artist_attendance'))->toBe('asistira');
});
