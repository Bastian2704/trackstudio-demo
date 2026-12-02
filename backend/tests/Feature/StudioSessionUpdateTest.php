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
        ->assertJsonPath('data.production', ['id' => $nueva->id, 'name' => $nueva->name])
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

it('solo el productor edita sesiones', function (?string $rol) {
    $production = artistaConAcceso();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
    $antes = filaDeLaSesion($id);
    impersonarToken(claimsDeToken($rol));

    $this->putJson(urlDeSesion($id), datosDeSesion($production->id, ['notes' => 'Cambio.']))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(filaDeLaSesion($id))->toEqual($antes);
})->with(['artista con acceso' => 'artista', 'desconocido', 'sin rol' => null]);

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
