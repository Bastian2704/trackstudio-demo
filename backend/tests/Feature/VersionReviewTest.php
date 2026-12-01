<?php

declare(strict_types=1);

use App\Enums\UploadStatus;
use App\Models\Production;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-92 — Decidir la revisión: POST /api/v1/versions/{version}/review
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-92.md §3.4–§3.7 y §4 (#5–#11, #14, #15). Solo
| decide el artista con acceso vigente, una vez y sobre la última verificada.
|
*/

/** Otra versión de la canción de $version, con el número y estado dados. */
function otraVersion(Version $version, int $numero, array $atributos = []): Version
{
    return Version::factory()->verificada()->create(array_merge([
        'song_id' => $version->song_id,
        'version_number' => $numero,
    ], $atributos));
}

it('el artista con acceso aprueba la versión en revisión', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $response = $this->postJson(urlDeRevision($version->id), datosDeRevision());

    $response->assertCreated()
        ->assertJsonPath('data.version_id', $version->id)
        ->assertJsonPath('data.decision', 'aprobada')
        ->assertJsonPath('data.body', null)
        ->assertJsonPath('data.created_at', '2026-11-17T15:20:00+00:00');

    $artista = User::query()->where('auth0_sub', claimsDeToken()['sub'])->sole();

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_REVISION)
        ->and(Str::isUuid($response->json('data.id')))->toBeTrue();

    $this->assertDatabaseHas('version_reviews', [
        'id' => $response->json('data.id'),
        'version_id' => $version->id,
        'decided_by' => $artista->id,
        'decision' => 'aprobada',
        'body' => null,
    ]);
    expect(DB::table('version_reviews')->count())->toBe(1);
});

it('pide cambios con un texto', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), datosDeRevision([
        'decision' => 'cambios_pedidos',
        'body' => 'La voz se pierde en el segundo coro.',
    ]))
        ->assertCreated()
        ->assertJsonPath('data.decision', 'cambios_pedidos')
        ->assertJsonPath('data.body', 'La voz se pierde en el segundo coro.');

    $this->assertDatabaseHas('version_reviews', [
        'version_id' => $version->id,
        'decision' => 'cambios_pedidos',
        'body' => 'La voz se pierde en el segundo coro.',
    ]);
});

it('guarda el texto opcional al aprobar', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), datosDeRevision(['body' => 'Lista para el máster.']))
        ->assertCreated()
        ->assertJsonPath('data.body', 'Lista para el máster.');
});

it('valida la decisión y el texto', function (array $datos, string $campo) {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), $datos)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors([$campo]);

    expect(DB::table('version_reviews')->count())->toBe(0);
})->with([
    'sin decisión' => [[], 'decision'],
    'decisión con mayúscula' => [['decision' => 'Aprobada'], 'decision'],
    'decisión fuera del catálogo' => [['decision' => 'rechazada'], 'decision'],
    'decisión no string' => [['decision' => 5], 'decision'],
    'cambios sin texto' => [['decision' => 'cambios_pedidos'], 'body'],
    'cambios con texto nulo' => [['decision' => 'cambios_pedidos', 'body' => null], 'body'],
    'cambios con texto vacío' => [['decision' => 'cambios_pedidos', 'body' => ''], 'body'],
    'cambios con texto en blanco' => [['decision' => 'cambios_pedidos', 'body' => '   '], 'body'],
    'texto de 2001 caracteres' => [['decision' => 'aprobada', 'body' => str_repeat('a', 2001)], 'body'],
    'texto no string' => [['decision' => 'cambios_pedidos', 'body' => ['a']], 'body'],
]);

it('acepta un texto de 2000 caracteres', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), datosDeRevision([
        'decision' => 'cambios_pedidos',
        'body' => str_repeat('a', 2000),
    ]))->assertCreated();
});

it('no deja decidir al artista sin acceso efectivo', function (Closure $montar) {
    /** @var Production $production */
    $production = $montar();
    $song = Song::factory()->create(['production_id' => $production->id]);
    $version = versionParaComentar(['song_id' => $song->id]);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), datosDeRevision())
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(DB::table('version_reviews')->count())->toBe(0);
})->with('sin acceso efectivo');

it('no deja decidir al productor ni a un rol desconocido', function (?string $rol) {
    // La cadena de acceso está completa: solo el rol decide.
    $version = versionConAcceso();
    impersonarToken(claimsDeToken($rol));

    $this->postJson(urlDeRevision($version->id), datosDeRevision())
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    expect(DB::table('version_reviews')->count())->toBe(0);
})->with(['productor', 'desconocido', 'sin rol' => null]);

it('rechaza sin identidad', function () {
    $version = versionConAcceso();

    $this->postJson(urlDeRevision($version->id), datosDeRevision())
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('responde 404 si la versión no se puede revisar', function (Closure $preparar) {
    $versionId = $preparar();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($versionId), datosDeRevision())
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');

    expect(DB::table('version_reviews')->count())->toBe(0);
})->with([
    'id inexistente' => [function (): string {
        versionConAcceso();

        return (string) Str::uuid();
    }],
    'versión borrada' => [function (): string {
        $version = versionConAcceso();
        $version->delete();

        return $version->id;
    }],
    'versión pendiente' => [fn (): string => versionConAcceso(atributos: [
        'upload_status' => UploadStatus::Pendiente,
        'etag' => null,
        'verified_at' => null,
        'duration_ms' => null,
    ])->id],
    'versión fallida' => [fn (): string => versionConAcceso(atributos: [
        'upload_status' => UploadStatus::Fallida,
        'etag' => null,
        'verified_at' => null,
        'duration_ms' => null,
    ])->id],
]);

it('no admite una segunda decisión', function (string $segunda) {
    $version = versionConAcceso();
    $original = decidirVersion($version, 'cambios_pedidos', 'Más bajo.');
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($version->id), datosDeRevision([
        'decision' => $segunda,
        'body' => 'Otra opinión.',
    ]))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors(['version']);

    expect(DB::table('version_reviews')->pluck('id')->all())->toBe([$original]);
    $this->assertDatabaseHas('version_reviews', ['id' => $original, 'decision' => 'cambios_pedidos', 'body' => 'Más bajo.']);
})->with(['aprobada', 'cambios_pedidos']);

it('no decide sobre una versión superada', function () {
    $v1 = versionConAcceso();
    otraVersion($v1, 2);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($v1->id), datosDeRevision())
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors(['version']);

    expect(DB::table('version_reviews')->count())->toBe(0);
});

it('solo una versión verificada vigente más nueva supera a la anterior', function (Closure $masNueva) {
    $v1 = versionConAcceso();
    $masNueva($v1);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($v1->id), datosDeRevision())->assertCreated();
})->with([
    'la más nueva está borrada' => [fn (Version $v1) => otraVersion($v1, 2)->delete()],
    'la más nueva está pendiente' => [fn (Version $v1) => otraVersion($v1, 2, [
        'upload_status' => UploadStatus::Pendiente, 'etag' => null, 'verified_at' => null, 'duration_ms' => null,
    ])],
    'la más nueva falló' => [fn (Version $v1) => otraVersion($v1, 2, [
        'upload_status' => UploadStatus::Fallida, 'etag' => null, 'verified_at' => null, 'duration_ms' => null,
    ])],
    'la más nueva es de otra canción' => [fn (Version $v1) => Version::factory()->verificada()->create(['version_number' => 2])],
    'la otra es más antigua' => [function (Version $v1): void {
        $v1->update(['version_number' => 2]);
        otraVersion($v1, 1);
    }],
]);

it('una versión nueva sobre una canción aprobada abre otra ronda', function () {
    $v1 = versionConAcceso();
    decidirVersion($v1, 'aprobada');
    $v2 = otraVersion($v1, 2);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeRevision($v2->id), datosDeRevision([
        'decision' => 'cambios_pedidos',
        'body' => 'Mejor la anterior en el puente.',
    ]))->assertCreated();

    expect(DB::table('version_reviews')->where('version_id', $v1->id)->value('decision'))->toBe('aprobada')
        ->and(DB::table('version_reviews')->where('version_id', $v2->id)->value('decision'))->toBe('cambios_pedidos');
});

it('comprueba la ronda con la canción bloqueada', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    /** @var list<string> $consultas */
    $consultas = [];
    DB::listen(function (QueryExecuted $query) use (&$consultas): void {
        $consultas[] = $query->sql;
    });

    $this->postJson(urlDeRevision($version->id), datosDeRevision())->assertCreated();

    $primera = function (string $patron) use (&$consultas): ?int {
        $indice = collect($consultas)->search(fn (string $sql): bool => (bool) preg_match($patron, $sql));

        return $indice === false ? null : $indice;
    };

    $bloqueo = $primera('/from "songs".* for update$/i');
    $decisionPrevia = $primera('/^select .*from "version_reviews"/i');
    $masNueva = $primera('/^select .*from "versions".*"version_number" >/i');

    expect($bloqueo)->not->toBeNull()
        ->and($decisionPrevia)->not->toBeNull()->toBeGreaterThan($bloqueo)
        ->and($masNueva)->not->toBeNull()->toBeGreaterThan($bloqueo);
});

it('traduce la carrera sobre el único a 422', function () {
    $version = versionConAcceso();
    impersonarToken(claimsDeToken('artista'));

    // Otra petición gana justo antes del INSERT, ya pasadas las comprobaciones.
    Event::listen('eloquent.creating: App\Models\VersionReview', function () use ($version): void {
        decidirVersion($version, 'cambios_pedidos', 'La otra pestaña.');
    });

    $this->postJson(urlDeRevision($version->id), datosDeRevision())
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors(['version']);
});

it('la decisión no se edita ni se borra', function (string $metodo) {
    $version = versionConAcceso();
    $original = decidirVersion($version, 'cambios_pedidos', 'Más bajo.');
    impersonarToken(claimsDeToken('artista'));

    $response = $this->json($metodo, urlDeRevision($version->id), datosDeRevision());

    expect($response->status())->toBeGreaterThanOrEqual(400);
    $this->assertDatabaseHas('version_reviews', ['id' => $original, 'decision' => 'cambios_pedidos', 'body' => 'Más bajo.']);
    expect(DB::table('version_reviews')->count())->toBe(1);
})->with(['PUT', 'PATCH', 'DELETE']);
