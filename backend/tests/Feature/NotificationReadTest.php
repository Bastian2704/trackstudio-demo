<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Production;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-82 — Marcar avisos como leídos
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-82.md §3.6, §3.7 y §4 (#19–#21). Cada
| destinatario marca solo los suyos; marcar todos usa el mismo filtro que la
| campana.
|
*/

const RUTA_DE_AVISO_LEIDO = 'api/v1/notifications/{notification}/read';

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

function leidoEn(string $id): ?string
{
    return DB::table('notifications')->where('id', $id)->value('read_at');
}

/** Aviso del productor del token, en una producción de un artista que él creó. */
function avisoDelProductor(): string
{
    $production = Production::factory()->create();
    $production->artist()->firstOrFail()->update(['created_by' => usuarioDelProductor()->id]);

    return avisoDeComentario($production, ['user_id' => usuarioDelProductor()->id]);
}

it('marca un aviso como leído y no lo vuelve a marcar', function () {
    $id = avisoDelProductor();
    impersonarToken(claimsDelProductor());

    $respuesta = $this->postJson(urlDeAvisoLeido($id))->assertOk();

    expect(array_keys($respuesta->json('data')))->toEqualCanonicalizing(CAMPOS_DE_AVISO)
        ->and($respuesta->json('data.id'))->toBe($id)
        ->and($respuesta->json('data.read_at'))->toMatch(FORMATO_ISO_8601_CON_OFFSET);

    $primeraLectura = leidoEn($id);

    expect($primeraLectura)->not->toBeNull();

    $this->travel(5)->minutes();

    $this->postJson(urlDeAvisoLeido($id))->assertOk();

    expect(leidoEn($id))->toBe($primeraLectura);
});

it('el artista marca su aviso con acceso vigente', function () {
    $production = artistaConAcceso();
    $id = avisoDeSesion($production, ['artist_id' => $production->artist_id]);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeAvisoLeido($id))->assertOk();

    expect(leidoEn($id))->not->toBeNull();
});

it('el productor marca todos los suyos y solo los suyos', function () {
    $propios = [avisoDelProductor(), avisoDelProductor()];
    $production = artistaConAcceso();
    $delArtista = avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    $deOtroProductor = avisoDeComentario($production, ['user_id' => User::factory()->create()->id]);
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeAvisosLeidos())
        ->assertOk()
        ->assertJsonPath('meta.unread_count', 0);

    expect(leidoEn($propios[0]))->not->toBeNull()
        ->and(leidoEn($propios[1]))->not->toBeNull()
        ->and(leidoEn($delArtista))->toBeNull()
        ->and(leidoEn($deOtroProductor))->toBeNull();

    $this->getJson(urlDeAvisos())->assertOk()->assertJsonPath('meta.unread_count', 0);
});

it('el artista no marca los avisos de una producción sin acceso vigente', function () {
    $conAcceso = artistaConAcceso();
    $visible = avisoDeComentario($conAcceso, ['artist_id' => $conAcceso->artist_id]);
    $revocada = Production::factory()->create(['artist_id' => $conAcceso->artist_id]);
    crearAcceso($revocada, ['revoked_at' => now()]);
    $oculto = avisoDeComentario($revocada, ['artist_id' => $conAcceso->artist_id]);
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeAvisosLeidos())
        ->assertOk()
        ->assertJsonPath('meta.unread_count', 0);

    expect(leidoEn($visible))->not->toBeNull()
        ->and(leidoEn($oculto))->toBeNull();
});

it('solo el destinatario marca su aviso', function (Closure $preparar, ?array $claims, int $estado) {
    exigirRuta('POST', RUTA_DE_AVISO_LEIDO);
    $id = $preparar();

    if ($claims !== null) {
        impersonarToken($claims);
    }

    $this->postJson(urlDeAvisoLeido($id))->assertStatus($estado);

    expect(leidoEn($id))->toBeNull();
})->with([
    'productor sobre un aviso de artista' => [function () {
        $production = artistaConAcceso();

        return avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    }, fn () => claimsDelProductor(), 403],
    'productor sobre el aviso de otro productor' => [fn () => avisoDeComentario(Production::factory()->create(), ['user_id' => User::factory()->create()->id]), fn () => claimsDelProductor(), 403],
    'artista sobre un aviso del productor' => [function () {
        $production = artistaConAcceso();

        return avisoDeComentario($production, ['user_id' => productorDe($production)->id]);
    }, fn () => claimsDeToken('artista'), 403],
    'artista sobre el aviso de otro artista' => [function () {
        artistaConAcceso();
        $otra = Production::factory()->create();

        return avisoDeComentario($otra, ['artist_id' => $otra->artist_id]);
    }, fn () => claimsDeToken('artista'), 403],
    'artista con el acceso revocado' => [function () {
        $production = artistaConAcceso(acceso: ['revoked_at' => now()]);

        return avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    }, fn () => claimsDeToken('artista'), 403],
    'artista inactivo' => [function () {
        $production = artistaConAcceso(['status' => ArtistStatus::Inactivo]);

        return avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    }, fn () => claimsDeToken('artista'), 403],
    'rol desconocido' => [fn () => avisoDelProductor(), fn () => claimsDeToken('invitado'), 403],
    'sin token' => [fn () => avisoDelProductor(), null, 401],
]);

it('responde 404 si el aviso no existe', function () {
    exigirRuta('POST', RUTA_DE_AVISO_LEIDO);
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeAvisoLeido((string) Str::uuid()))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
});
