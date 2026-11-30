<?php

declare(strict_types=1);

use App\Enums\UploadStatus;
use App\Models\Artist;
use App\Models\Comment;
use App\Models\Production;
use App\Models\Song;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-99 — HU-21 parte B: el artista con acceso comenta
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-21.md §7 (#18–#25). El artista con acceso
| efectivo crea, lista y borra los suyos; sin acceso, 403 en las tres rutas,
| también sobre sus propios comentarios.
|
*/

it('el artista con acceso comenta', function () {
    $version = versionConAcceso();
    $usuarios = User::query()->count();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())
        ->assertCreated()
        ->assertJsonPath('data.body', 'Sube la voz en el coro')
        ->assertJsonPath('data.timestamp_ms', 83500);

    $artista = User::query()->where('auth0_sub', claimsDeToken()['sub'])->firstOrFail();

    $this->assertDatabaseHas('comments', ['version_id' => $version->id, 'author_id' => $artista->id]);
    expect(User::query()->count())->toBe($usuarios);
});

it('el artista con acceso lista los comentarios', function () {
    $version = versionConAcceso();
    $artista = User::query()->where('auth0_sub', claimsDeToken()['sub'])->firstOrFail();
    $productor = User::factory()->create();

    Comment::factory()->create(['version_id' => $version->id, 'author_id' => $artista->id, 'timestamp_ms' => 2000]);
    Comment::factory()->create(['version_id' => $version->id, 'author_id' => $productor->id, 'timestamp_ms' => 1000]);
    impersonarToken(claimsDeToken('artista'));

    $response = $this->getJson(urlDeComentarios($version->id));

    $response->assertOk();

    expect(array_column($response->json('data'), 'timestamp_ms'))->toBe([1000, 2000])
        ->and(array_column($response->json('data'), 'author'))->toBe([
            ['role' => 'productor', 'name' => null],
            ['role' => 'artista', 'name' => $artista->artist?->name],
        ])
        ->and(array_column($response->json('data'), 'is_mine'))->toBe([false, true]);
});

it('el artista borra el suyo', function () {
    $propio = comentarioDelToken(['version_id' => versionConAcceso()->id]);
    impersonarToken(claimsDeToken('artista'));

    $this->deleteJson(urlDeComentario($propio->id))->assertNoContent();

    $this->assertDatabaseMissing('comments', ['id' => $propio->id]);
});

it('el artista no borra el del productor', function () {
    $delProductor = Comment::factory()->create([
        'version_id' => versionConAcceso()->id,
        'author_id' => User::factory()->create()->id,
    ]);
    impersonarToken(claimsDeToken('artista'));

    $this->deleteJson(urlDeComentario($delProductor->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    $this->assertDatabaseHas('comments', ['id' => $delProductor->id]);
});

it('el productor no borra el del artista', function () {
    // El token de productor y el artista no pueden compartir `sub`: el autor es
    // otra cuenta enlazada a un artista, así solo cambia la autoría.
    $otroArtista = User::factory()->create(['auth0_sub' => 'auth0|otro-artista']);
    Artist::factory()->create(['user_id' => $otroArtista->id]);
    $delArtista = Comment::factory()->create([
        'version_id' => versionParaComentar()->id,
        'author_id' => $otroArtista->id,
    ]);
    impersonarToken(claimsDeToken('productor'));

    $this->deleteJson(urlDeComentario($delArtista->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');

    $this->assertDatabaseHas('comments', ['id' => $delArtista->id]);
});

/**
 * Hace la petición de $ruta sobre una versión verificada de $production. Para
 * DELETE, el comentario es del propio artista del token.
 */
function pedirComoArtista(string $ruta, Production $production): TestResponse
{
    $song = Song::factory()->create(['production_id' => $production->id]);
    $version = versionParaComentar(['song_id' => $song->id]);

    return match ($ruta) {
        'listar' => test()->getJson(urlDeComentarios($version->id)),
        'crear' => test()->postJson(urlDeComentarios($version->id), datosDeComentario()),
        'borrar' => test()->deleteJson(urlDeComentario(comentarioDelToken(['version_id' => $version->id])->id)),
    };
}

it('rechaza cada ruta sin acceso efectivo', function (string $ruta, Closure $preparar) {
    /** @var Production $production */
    $production = $preparar();
    impersonarToken(claimsDeToken('artista'));

    pedirComoArtista($ruta, $production)
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN')
        ->assertJsonPath('status', 403);

    // `crear` no deja fila; `borrar` deja intacto el comentario propio que preparó.
    expect(DB::table('comments')->count())->toBe($ruta === 'borrar' ? 1 : 0);
})->with(['listar', 'crear', 'borrar'])->with('sin acceso efectivo');

it('una cuenta sin rol con la cadena completa no comenta', function (string $ruta) {
    $production = artistaConAcceso();
    impersonarToken(claimsDeToken('desconocido'));

    pedirComoArtista($ruta, $production)
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with(['listar', 'crear', 'borrar']);

it('una versión no verificada sigue en 404', function (string $metodo) {
    $version = versionConAcceso(atributos: ['upload_status' => UploadStatus::Pendiente]);
    impersonarToken(claimsDeToken('artista'));

    $this->json($metodo, urlDeComentarios($version->id), $metodo === 'POST' ? datosDeComentario() : [])
        ->assertNotFound();

    expect(DB::table('comments')->count())->toBe(0);
})->with(['GET', 'POST']);
