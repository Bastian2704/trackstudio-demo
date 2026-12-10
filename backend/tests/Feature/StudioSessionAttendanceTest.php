<?php

declare(strict_types=1);

use App\Enums\SessionAttendance;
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
| TS-102 — Asistencia del artista: PUT /api/v1/studio-sessions/{session}/attendance
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-102.md §3.4 y §4 (#1–#7). Solo el artista con
| acceso vigente, solo sobre una `confirmada` que no ha empezado.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

const RUTA_DE_ASISTENCIA = 'api/v1/studio-sessions/{session}/attendance';

const MENSAJE_SOLO_CONFIRMADAS = 'Solo se responde a una sesión confirmada.';

/** Sesión que registró el productor en una producción del artista del token. Devuelve [producción, id]. */
function sesionPorResponder(string $asistencia = 'sin_responder'): array
{
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', asistencia: $asistencia);

    return [$production, $id];
}

function filaDeAsistencia(string $id): stdClass
{
    return DB::table('studio_sessions')->where('id', $id)->sole();
}

it('el artista responde a una sesión confirmada', function (string $respuesta) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    [$production, $id] = sesionPorResponder();
    DB::table('studio_sessions')->where('id', $id)->update(['notes' => 'Tomas de voz.']);
    $antes = filaDeAsistencia($id);
    impersonarToken(claimsDeToken('artista'));

    $response = $this->putJson(urlDeAsistencia($id), ['attendance' => $respuesta]);

    $response->assertOk()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.artist_attendance', $respuesta)
        ->assertJsonPath('data.status', 'confirmada')
        ->assertJsonPath('data.notes', 'Tomas de voz.')
        ->assertJsonPath('data.production', produccionDeSesion($production));

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $despues = filaDeAsistencia($id);

    expect($despues->artist_attendance)->toBe($respuesta)
        ->and($despues->status)->toBe('confirmada')
        ->and($despues->starts_at)->toBe($antes->starts_at)
        ->and($despues->ends_at)->toBe($antes->ends_at)
        ->and($despues->notes)->toBe($antes->notes)
        ->and($despues->created_by)->toBe($antes->created_by)
        ->and($despues->production_id)->toBe($antes->production_id);
})->with(['asistira', 'no_asistira']);

it('el artista cambia su respuesta y puede repetirla', function () {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    [, $id] = sesionPorResponder('no_asistira');
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'asistira'])
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'asistira');

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'asistira'])
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'asistira');

    expect(filaDeAsistencia($id)->artist_attendance)->toBe('asistira');
});

it('valida la respuesta', function (array $cuerpo) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    [, $id] = sesionPorResponder('no_asistira');
    $antes = filaDeAsistencia($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), $cuerpo)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors(['attendance']);

    expect(filaDeAsistencia($id))->toEqual($antes);
})->with([
    'sin cuerpo' => [[]],
    'sin_responder no se acepta' => [['attendance' => 'sin_responder']],
    'fuera del catálogo' => [['attendance' => 'quizas']],
    'un número' => [['attendance' => 1]],
]);

it('solo responde a sesiones confirmadas', function (string $status) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', $status, usuarioDelToken(), 'asistira');
    $antes = filaDeAsistencia($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'no_asistira'])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', MENSAJE_SOLO_CONFIRMADAS);

    expect(filaDeAsistencia($id))->toEqual($antes);
})->with(['solicitada', 'cancelada', 'rechazada']);

// El reloj marca el 2 de diciembre a las 15:00 en UTC.
it('no responde a una sesión que ya empezó', function (string $inicio, string $fin) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    $production = artistaConAcceso();
    $id = crearSesion($production, $inicio, $fin);
    $antes = filaDeAsistencia($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'no_asistira'])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', 'La sesión ya empezó.');

    expect(filaDeAsistencia($id))->toEqual($antes);
})->with([
    'empieza justo ahora' => ['2026-12-02T15:00:00+00:00', '2026-12-02T17:00:00+00:00'],
    'ya pasó' => ['2026-12-01T15:00:00+00:00', '2026-12-01T17:00:00+00:00'],
]);

it('responde a una sesión que empieza dentro de un segundo', function () {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-02T15:00:01+00:00', '2026-12-02T17:00:00+00:00');
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'no_asistira'])
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'no_asistira');
});

// Carrera: el modelo se leyó en `confirmada` y otra petición la canceló antes de responder.
it('decide con la fila bloqueada', function () {
    [, $id] = sesionPorResponder();
    $leida = StudioSession::query()->findOrFail($id);
    DB::table('studio_sessions')->where('id', $id)->update(['status' => 'cancelada', 'cancelled_at' => now()]);
    $antes = filaDeAsistencia($id);

    expect(fn () => app(StudioSessionService::class)->respondAttendance($leida, SessionAttendance::NoAsistira))
        ->toThrow(ValidationException::class, MENSAJE_SOLO_CONFIRMADAS);
    expect(filaDeAsistencia($id))->toEqual($antes);
});

it('el artista sin acceso no responde', function (Closure $preparar) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    $production = $preparar();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $antes = filaDeAsistencia($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'no_asistira'])
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeAsistencia($id))->toEqual($antes);
})->with('sin acceso efectivo');

it('solo el artista responde', function (?string $rol, int $estado) {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    [, $id] = sesionPorResponder();
    $antes = filaDeAsistencia($id);

    if ($rol !== null) {
        impersonarToken(claimsDeToken($rol));
    }

    $this->putJson(urlDeAsistencia($id), ['attendance' => 'no_asistira'])->assertStatus($estado);

    expect(filaDeAsistencia($id))->toEqual($antes);
})->with([
    'productor' => ['productor', 403],
    'rol desconocido' => ['invitado', 403],
    'sin token' => [null, 401],
]);

it('responde 404 si la sesión no existe', function () {
    exigirRuta('PUT', RUTA_DE_ASISTENCIA);
    artistaConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeAsistencia((string) Str::uuid()), ['attendance' => 'asistira'])
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
});
