<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Production;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Editar una sesión: PUT /api/v1/studio-sessions/{session}
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.7, §3.10, §3.12 y §4 (#11, #12). PUT
| completo, solo del productor; el estado, el autor y la cancelación no se
| tocan desde aquí.
|
| TS-34 (docs/specs/backend/HU-23.md §3.5 y §4, #12–#14, #39): el artista edita su
| solicitud mientras sigue en `solicitada`, con 4 horas de antelación.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

/** Fila de la sesión tal como está en la base, para comparar antes y después. */
function filaDeLaSesion(string $id): stdClass
{
    return DB::table('studio_sessions')->where('id', $id)->sole();
}

it('el productor edita la sesión', function () {
    $production = Production::factory()->create();
    $nueva = Production::factory()->create();
    $autor = User::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', creador: $autor);
    impersonarToken(claimsDeToken('productor'));
    $this->travel(1)->hours();

    $response = $this->putJson(urlDeSesion($id), datosDeSesion($nueva->id, [
        'starts_at' => '2026-12-11T10:00:00-05:00',
        'ends_at' => '2026-12-11T12:30:00-05:00',
        'notes' => 'Mezcla del sencillo.',
    ]));

    $response->assertOk()
        ->assertJsonPath('data.id', $id)
        ->assertJsonPath('data.production_id', $nueva->id)
        ->assertJsonPath('data.production', produccionDeSesion($nueva))
        ->assertJsonPath('data.starts_at', '2026-12-11T15:00:00+00:00')
        ->assertJsonPath('data.ends_at', '2026-12-11T17:30:00+00:00')
        ->assertJsonPath('data.notes', 'Mezcla del sencillo.')
        ->assertJsonPath('data.status', 'confirmada')
        ->assertJsonPath('data.created_by', $autor->id)
        ->assertJsonPath('data.creator', ['role' => 'productor', 'name' => null])
        ->assertJsonPath('data.cancelled_at', null)
        ->assertJsonPath('data.created_at', '2026-12-02T15:00:00+00:00')
        ->assertJsonPath('data.updated_at', '2026-12-02T16:00:00+00:00');

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SESION);

    $fila = filaDeLaSesion($id);

    expect($fila->production_id)->toBe($nueva->id)
        ->and(CarbonImmutable::parse($fila->starts_at)->utc()->toDateTimeString())->toBe('2026-12-11 15:00:00')
        ->and(CarbonImmutable::parse($fila->ends_at)->utc()->toDateTimeString())->toBe('2026-12-11 17:30:00')
        ->and($fila->notes)->toBe('Mezcla del sencillo.')
        ->and($fila->status)->toBe('confirmada')
        ->and($fila->created_by)->toBe($autor->id)
        ->and($fila->cancelled_at)->toBeNull();
});

it('borra las notas si el PUT las manda nulas', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    DB::table('studio_sessions')->where('id', $id)->update(['notes' => 'Tomas de voz.']);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => null]))
        ->assertOk()
        ->assertJsonPath('data.notes', null);

    expect(filaDeLaSesion($id)->notes)->toBeNull();
});

it('el PUT no cambia el estado, el autor ni la cancelación', function () {
    $production = Production::factory()->create();
    $autor = User::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', creador: $autor);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'status' => 'cancelada',
        'created_by' => User::factory()->create()->id,
        'cancelled_at' => '2026-12-02T15:00:00+00:00',
    ]))->assertOk()->assertJsonPath('data.status', 'confirmada');

    $fila = filaDeLaSesion($id);

    expect($fila->status)->toBe('confirmada')
        ->and($fila->created_by)->toBe($autor->id)
        ->and($fila->cancelled_at)->toBeNull();
});

it('no choca consigo misma', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-10T15:00:00-05:00',
        'ends_at' => '2026-12-10T17:00:00-05:00',
    ]))
        ->assertOk()
        ->assertJsonPath('data.starts_at', '2026-12-10T20:00:00+00:00');
});

it('bloquea el solape con otra sesión confirmada', function () {
    $production = Production::factory()->create();
    crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $id = crearSesion($production, '2026-12-10T17:00:00-05:00', '2026-12-10T19:00:00-05:00');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-10T15:00:00-05:00',
        'ends_at' => '2026-12-10T18:00:00-05:00',
    ]))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    expect(filaDeLaSesion($id))->toEqual($antes);
});

it('no compara con las sesiones canceladas ni solicitadas', function () {
    $production = Production::factory()->create();
    crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'cancelada');
    crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    $id = crearSesion($production, '2026-12-10T17:00:00-05:00', '2026-12-10T19:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id))->assertOk();
});

it('no edita una sesión cancelada', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'cancelada');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Reactivar.']))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'No se puede editar una sesión cancelada.');

    expect(filaDeLaSesion($id))->toEqual($antes);
});

// Enmienda del rechazo (HU-23 backend §3.5 y §3.10, #35).
it('no edita una solicitud rechazada', function (string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'rechazada', usuarioDelToken());
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken($rol));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Otra vez.']))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', 'No se puede editar una solicitud rechazada.');

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with(['productor', 'artista']);

it('no mueve la sesión a la producción de un artista inactivo', function () {
    $production = Production::factory()->create();
    $inactiva = Production::factory()->create();
    $inactiva->artist()->update(['status' => ArtistStatus::Inactivo]);
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($inactiva->id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.production_id.0', 'No se puede agendar una sesión para un artista inactivo.');

    expect(filaDeLaSesion($id)->production_id)->toBe($production->id);
});

it('el productor no cambia la producción de una solicitud pendiente', function () {
    $production = artistaConAcceso();
    $otra = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken());
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($otra->id))
        ->assertUnprocessable()
        ->assertJsonPath('errors.production_id.0', 'No se puede cambiar la producción de una solicitud pendiente.');

    expect(filaDeLaSesion($id))->toEqual($antes);

    // Con la misma producción, el productor sigue pudiendo moverla de horario.
    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['starts_at' => '2026-12-10T13:00:00-05:00']))
        ->assertOk()
        ->assertJsonPath('data.status', 'solicitada');
});

it('valida como el alta', function (Closure $cuerpo, string $campo) {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), $cuerpo($production))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors([$campo]);

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with([
    'producción borrada' => [function (Production $p): array {
        $borrada = Production::factory()->create();
        $borrada->delete();

        return datosDeSesion($borrada->id);
    }, 'production_id'],
    'inicio con Z' => [fn (Production $p): array => datosDeSesion($p->id, ['starts_at' => '2026-12-10T19:00:00Z']), 'starts_at'],
    'fin igual al inicio' => [fn (Production $p): array => datosDeSesion($p->id, ['ends_at' => '2026-12-10T14:00:00-05:00']), 'ends_at'],
    'notas de 2001 caracteres' => [fn (Production $p): array => datosDeSesion($p->id, ['notes' => str_repeat('a', 2001)]), 'notes'],
]);

it('traduce la carrera del solape a 422', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T17:00:00-05:00', '2026-12-10T19:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    // Otra petición ocupa el nuevo horario justo antes del UPDATE, ya pasado el chequeo.
    Event::listen('eloquent.updating: App\Models\StudioSession', function () use ($production): void {
        crearSesion($production, '2026-12-10T15:30:00-05:00', '2026-12-10T16:30:00-05:00');
    });

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-10T15:00:00-05:00',
        'ends_at' => '2026-12-10T17:00:00-05:00',
    ]))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    // El fallo solo abortó su savepoint, que también se lleva la fila del listener: la base sigue usable.
    expect(DB::table('studio_sessions')->count())->toBe(1);
});

it('el rol desconocido no edita sesiones', function (?string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken($rol));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Cambio.']))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with(['desconocido', 'sin rol' => null]);

it('responde 404 si la sesión no existe', function (string $id) {
    exigirRuta('PUT', 'api/v1/studio-sessions/{session}');
    $production = Production::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
})->with([
    'id inexistente' => [(string) Str::uuid()],
    'id no UUID' => ['no-es-un-uuid'],
]);

/*
|--------------------------------------------------------------------------
| TS-34 — El artista edita su solicitud (HU-23 §3.5, #12–#14)
|--------------------------------------------------------------------------
*/

/** Solicitud del artista del token sobre una producción suya. Devuelve [producción, id]. */
function solicitudDelArtista(): array
{
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken());

    return [$production, $id];
}

it('el artista edita su solicitud', function () {
    [$production, $id] = solicitudDelArtista();
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-11T09:00:00-05:00',
        'ends_at' => '2026-12-11T11:00:00-05:00',
        'notes' => 'Mejor por la mañana.',
    ]))
        ->assertOk()
        ->assertJsonPath('data.status', 'solicitada')
        ->assertJsonPath('data.starts_at', '2026-12-11T14:00:00+00:00')
        ->assertJsonPath('data.notes', 'Mejor por la mañana.');

    $despues = filaDeLaSesion($id);

    expect($despues->status)->toBe('solicitada')
        ->and($despues->created_by)->toBe($antes->created_by)
        ->and($despues->cancelled_at)->toBeNull();
});

it('el artista solo edita solicitudes pendientes', function (string $status, string $mensaje) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', $status);
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Cambio.']))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.status.0', $mensaje);

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with([
    'confirmada' => ['confirmada', 'Solo puedes editar una solicitud pendiente.'],
    'cancelada' => ['cancelada', 'No se puede editar una sesión cancelada.'],
]);

it('la edición del artista exige 4 horas de antelación', function () {
    [$production, $id] = solicitudDelArtista();
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-02T13:59:59-05:00',
        'ends_at' => '2026-12-02T18:00:00-05:00',
    ]))
        ->assertUnprocessable()
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_ANTELACION_SOLICITUD);

    expect(filaDeLaSesion($id))->toEqual($antes);
});

it('la edición del artista no pisa una confirmada', function () {
    [$production, $id] = solicitudDelArtista();
    crearSesion(Production::factory()->create(), '2026-12-11T10:00:00-05:00', '2026-12-11T12:00:00-05:00');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-11T11:00:00-05:00',
        'ends_at' => '2026-12-11T13:00:00-05:00',
    ]))
        ->assertUnprocessable()
        ->assertJsonPath('errors.starts_at.0', MENSAJE_DE_SOLAPE);

    expect(filaDeLaSesion($id))->toEqual($antes);
});

it('el artista no mueve su solicitud a una producción sin acceso', function (Closure $preparar) {
    [, $id] = solicitudDelArtista();
    $ajena = $preparar();
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($ajena->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with([
    'otra producción del mismo artista sin acceso' => [fn (): Production => Production::factory()->create([
        'artist_id' => usuarioDelToken()?->artist?->id,
    ])],
    'producción de otro artista' => [fn (): Production => Production::factory()->create()],
]);

it('el artista no edita sesiones sin acceso', function (Closure $preparar) {
    $production = $preparar();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Cambio.']))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with('sin acceso efectivo');

// La Policy mira la producción de la sesión; el Service, la del cuerpo. Aquí solo la primera es ajena.
it('el artista no se apropia de una solicitud ajena moviéndola a su producción', function () {
    $propia = artistaConAcceso();
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($propia->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeLaSesion($id))->toEqual($antes);
});

/*
|--------------------------------------------------------------------------
| TS-102 — La respuesta del artista al editar (docs/specs/backend/TS-102.md §3.3, #9–#11)
|--------------------------------------------------------------------------
*/

it('mover la sesión borra la respuesta del artista', function (Closure $cambios) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', asistencia: 'no_asistira');
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, $cambios($production)))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'sin_responder');

    expect(filaDeLaSesion($id)->artist_attendance)->toBe('sin_responder');
})->with([
    'otro inicio' => [fn (): array => ['starts_at' => '2026-12-10T13:00:00-05:00']],
    'otro fin' => [fn (): array => ['ends_at' => '2026-12-10T17:00:00-05:00']],
    'otra producción del mismo artista' => [fn (Production $production): array => [
        'production_id' => Production::factory()->create(['artist_id' => $production->artist_id])->id,
    ]],
]);

it('editar sin mover la sesión conserva la respuesta', function (array $cambios) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', asistencia: 'no_asistira');
    impersonarToken(claimsDeToken('productor'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, $cambios))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'no_asistira');

    expect(filaDeLaSesion($id)->artist_attendance)->toBe('no_asistira');
})->with([
    'solo las notas' => [['notes' => 'Mezcla del sencillo.']],
    'las mismas horas en UTC' => [['starts_at' => '2026-12-10T19:00:00+00:00', 'ends_at' => '2026-12-10T21:00:00+00:00']],
]);

it('la edición del artista deja su solicitud en asistira', function () {
    $production = artistaConAcceso();
    // El productor la movió antes y la respuesta quedó sin responder.
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioDelToken(), 'sin_responder');
    impersonarToken(claimsDeToken('artista'));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, [
        'starts_at' => '2026-12-11T09:00:00-05:00',
        'ends_at' => '2026-12-11T11:00:00-05:00',
    ]))
        ->assertOk()
        ->assertJsonPath('data.artist_attendance', 'asistira');

    expect(filaDeLaSesion($id)->artist_attendance)->toBe('asistira');
});
