<?php

declare(strict_types=1);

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
| TS-34 — Rechazar una solicitud: POST /api/v1/studio-sessions/{session}/reject
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-23.md §3.10 y §4 (#26–#32 y #38), enmienda del
| 2026-12-03. Solo el productor rechaza, solo una `solicitada`, con motivo
| opcional; la franja rechazada queda libre para volver a pedirla.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

/** Solicitud del artista del token, el 10 de diciembre de 14:00 a 16:00 en UTC-5. Devuelve [producción, id]. */
function solicitudPorRechazar(): array
{
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken());

    return [$production, $id];
}

function filaRechazable(string $id): stdClass
{
    return DB::table('studio_sessions')->where('id', $id)->sole();
}

it('el productor rechaza una solicitud con motivo', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [$production, $id] = solicitudPorRechazar();
    $antes = filaRechazable($id);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson(urlDeRechazo($id), ['reason' => 'Ese día no hay ingeniero.']);

    $response->assertOk()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.status', 'rechazada')
        ->assertJsonPath('data.rejected_at', '2026-12-02T15:00:00+00:00')
        ->assertJsonPath('data.rejection_reason', 'Ese día no hay ingeniero.')
        ->assertJsonPath('data.cancelled_at', null)
        ->assertJsonPath('data.creator', ['role' => 'artista', 'name' => $production->artist->name]);

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $despues = filaRechazable($id);

    expect($despues->status)->toBe('rechazada')
        ->and(CarbonImmutable::parse($despues->rejected_at)->utc()->toDateTimeString())->toBe('2026-12-02 15:00:00')
        ->and($despues->rejection_reason)->toBe('Ese día no hay ingeniero.')
        ->and($despues->cancelled_at)->toBeNull()
        ->and($despues->created_by)->toBe($antes->created_by)
        ->and($despues->production_id)->toBe($antes->production_id)
        ->and($despues->starts_at)->toBe($antes->starts_at)
        ->and($despues->ends_at)->toBe($antes->ends_at);
});

it('el motivo es opcional', function (array $cuerpo) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [, $id] = solicitudPorRechazar();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo($id), $cuerpo)
        ->assertOk()
        ->assertJsonPath('data.status', 'rechazada')
        ->assertJsonPath('data.rejection_reason', null);

    expect(filaRechazable($id)->rejection_reason)->toBeNull();
})->with([
    'sin cuerpo' => [[]],
    'motivo nulo' => [['reason' => null]],
    'motivo vacío' => [['reason' => '']],
]);

it('acepta un motivo de 500 caracteres', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [, $id] = solicitudPorRechazar();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo($id), ['reason' => str_repeat('a', 500)])->assertOk();

    expect(mb_strlen(filaRechazable($id)->rejection_reason))->toBe(500);
});

it('valida el motivo', function (mixed $motivo) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [, $id] = solicitudPorRechazar();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo($id), ['reason' => $motivo])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors(['reason']);

    expect(filaRechazable($id)->status)->toBe('solicitada');
})->with([
    '501 caracteres' => [str_repeat('a', 501)],
    'un número' => [42],
]);

it('solo rechaza solicitudes', function (string $status) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', $status);
    $antes = filaRechazable($id);
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo($id), ['reason' => 'Motivo.'])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'Solo se puede rechazar una solicitud.');

    expect(filaRechazable($id))->toEqual($antes);
})->with(['confirmada', 'cancelada', 'rechazada']);

it('solo el productor rechaza', function (?string $rol, int $estado) {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [, $id] = solicitudPorRechazar();
    $antes = filaRechazable($id);

    if ($rol !== null) {
        impersonarToken(claimsDeToken($rol));
    }

    $this->postJson(urlDeRechazo($id))->assertStatus($estado);

    expect(filaRechazable($id))->toEqual($antes);
})->with([
    'artista con acceso' => ['artista', 403],
    'rol desconocido' => ['invitado', 403],
    'sin token' => [null, 401],
]);

it('responde 404 si la solicitud no existe', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo((string) Str::uuid()))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
});

it('el artista puede volver a pedir la franja rechazada', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [$production, $id] = solicitudPorRechazar();
    impersonarToken(claimsDeToken('productor'));
    $this->postJson(urlDeRechazo($id))->assertOk();

    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertCreated()
        ->assertJsonPath('data.status', 'solicitada');
});

it('el artista ve su solicitud rechazada con el motivo', function () {
    exigirRuta('POST', 'api/v1/studio-sessions/{session}/reject');
    [, $id] = solicitudPorRechazar();
    impersonarToken(claimsDeToken('productor'));
    $this->postJson(urlDeRechazo($id), ['reason' => 'Ese día no hay ingeniero.'])->assertOk();

    impersonarToken(claimsDeToken('artista'));

    $this->getJson(urlDeSesiones().'?'.http_build_query([
        'from' => '2026-12-07T00:00:00-05:00',
        'to' => '2026-12-14T00:00:00-05:00',
    ]))
        ->assertOk()
        ->assertJsonPath('data.0.id', $id)
        ->assertJsonPath('data.0.status', 'rechazada')
        ->assertJsonPath('data.0.rejection_reason', 'Ese día no hay ingeniero.')
        ->assertJsonPath('busy', []);
});

// Carrera: el modelo se leyó en `solicitada` y otra petición la confirmó antes de rechazarla.
it('no rechaza una solicitud que otra petición ya confirmó', function () {
    [, $id] = solicitudPorRechazar();
    $leida = StudioSession::query()->findOrFail($id);
    app(StudioSessionService::class)->confirmSession(StudioSession::query()->findOrFail($id));
    $antes = filaRechazable($id);

    expect(fn () => app(StudioSessionService::class)->rejectSession($leida, 'Motivo.'))
        ->toThrow(ValidationException::class, 'Solo se puede rechazar una solicitud.');
    expect(filaRechazable($id))->toEqual($antes);
});

// TS-102 §3.3 (#13): la respuesta queda como historial.
it('rechazar conserva la respuesta', function () {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken(), 'asistira');
    impersonarToken(claimsDeToken('productor'));

    $this->postJson(urlDeRechazo($id))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'asistira');

    expect(filaRechazable($id)->artist_attendance)->toBe('asistira');
});
