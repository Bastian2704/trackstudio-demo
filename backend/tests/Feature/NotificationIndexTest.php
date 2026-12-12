<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Comment;
use App\Models\Production;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-82 — Campana: GET /api/v1/notifications
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-82.md §3.5, §3.7 y §4 (#13–#18, #22). Cada
| destinatario ve los suyos; el artista, solo de producciones con acceso
| vigente (D6.5). Los 20 más recientes y el total de no leídos.
|
*/

const RUTA_DE_AVISOS = 'api/v1/notifications';

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

/** Producción de un artista creado por el productor del token, para que sus avisos sean de ese productor. */
function produccionDelProductor(): Production
{
    $production = Production::factory()->create();
    $production->artist()->firstOrFail()->update(['created_by' => usuarioDelProductor()->id]);

    return $production;
}

/** @return list<string> */
function idsDeLaRespuesta(TestResponse $respuesta): array
{
    return array_column($respuesta->json('data'), 'id');
}

// --- Productor (#13) ---

it('el productor ve solo sus avisos, del más nuevo al más antiguo', function () {
    $production = produccionDelProductor();
    $productor = ['user_id' => usuarioDelProductor()->id];
    $antiguo = avisoDeComentario($production, $productor, ['created_at' => now()->subHour()]);
    $nuevo = avisoDeSesion($production, $productor, 'sesion_solicitada', null, ['created_at' => now()]);
    $leido = avisoDeComentario($production, $productor, ['created_at' => now()->subDay(), 'read_at' => now()]);
    avisoDeComentario($production, ['user_id' => User::factory()->create()->id]);
    avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    impersonarToken(claimsDelProductor());

    $respuesta = $this->getJson(urlDeAvisos())->assertOk();

    expect(idsDeLaRespuesta($respuesta))->toBe([$nuevo, $antiguo, $leido])
        ->and($respuesta->json('meta.unread_count'))->toBe(2);

    foreach ($respuesta->json('data') as $aviso) {
        expect(array_keys($aviso))->toEqualCanonicalizing(CAMPOS_DE_AVISO);
    }
});

it('el productor sin fila de usuario recibe una lista vacía', function () {
    $production = Production::factory()->create();
    avisoDeComentario($production, ['user_id' => User::factory()->create()->id]);
    impersonarToken(claimsDelProductor());

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);
});

// --- Artista (#14) ---

it('el artista ve solo los suyos de producciones con acceso vigente', function () {
    $production = artistaConAcceso();
    $suyo = avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    $otraProduccion = Production::factory()->create();
    avisoDeComentario($otraProduccion, ['artist_id' => $otraProduccion->artist_id]);
    avisoDeComentario($production, ['user_id' => productorDe($production)->id]);
    impersonarToken(claimsDeToken('artista'));

    $respuesta = $this->getJson(urlDeAvisos())->assertOk();

    expect(idsDeLaRespuesta($respuesta))->toBe([$suyo])
        ->and($respuesta->json('meta.unread_count'))->toBe(1);
});

it('al revocar el acceso sus avisos desaparecen y vuelven al restituirlo', function () {
    $production = artistaConAcceso();
    $suyo = avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    impersonarToken(claimsDeToken('artista'));

    DB::table('production_access')->where('production_id', $production->id)->update(['revoked_at' => now()]);

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);

    crearAcceso($production);

    $respuesta = $this->getJson(urlDeAvisos())->assertOk();

    expect(idsDeLaRespuesta($respuesta))->toBe([$suyo])
        ->and($respuesta->json('meta.unread_count'))->toBe(1);
});

it('el artista inactivo no ve sus avisos', function () {
    $production = artistaConAcceso(['status' => ArtistStatus::Inactivo]);
    avisoDeComentario($production, ['artist_id' => $production->artist_id]);
    impersonarToken(claimsDeToken('artista'));

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);
});

// --- Objetos borrados (#15) ---

it('oculta los avisos de objetos borrados', function (string $borrar) {
    $production = produccionDelProductor();
    $productor = ['user_id' => usuarioDelProductor()->id];
    $aviso = avisoDeComentario($production, $productor);
    $comment = DB::table('notifications')->where('id', $aviso)->value('comment_id');
    $version = Comment::query()->findOrFail($comment)->version()->firstOrFail();

    match ($borrar) {
        'producción' => $production->delete(),
        'canción' => $version->song()->firstOrFail()->delete(),
        'versión' => $version->delete(),
    };
    impersonarToken(claimsDelProductor());

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);
})->with(['producción', 'canción', 'versión']);

it('oculta los avisos de sesión de una producción borrada', function () {
    $production = produccionDelProductor();
    avisoDeSesion($production, ['user_id' => usuarioDelProductor()->id], 'sesion_solicitada');
    $production->delete();
    impersonarToken(claimsDelProductor());

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);
});

// --- Límite (#16) ---

it('devuelve los 20 más recientes y cuenta todos los no leídos', function () {
    $production = produccionDelProductor();
    $productor = ['user_id' => usuarioDelProductor()->id];
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    $ids = [];

    foreach (range(1, 25) as $minuto) {
        $ids[] = avisoDeSesion($production, $productor, 'sesion_solicitada', $sessionId, ['created_at' => now()->addMinutes($minuto)]);
    }
    impersonarToken(claimsDelProductor());

    $respuesta = $this->getJson(urlDeAvisos())->assertOk();

    expect(idsDeLaRespuesta($respuesta))->toBe(array_slice(array_reverse($ids), 0, 20))
        ->and($respuesta->json('meta.unread_count'))->toBe(25);
});

// --- Resource (#17) ---

it('el aviso de un comentario trae el comentario y su autor', function (bool $delArtista) {
    $production = artistaConAcceso(['name' => 'Luna Rivera']);
    $production->artist()->firstOrFail()->update(['created_by' => usuarioDelProductor()->id]);
    $autor = $delArtista ? usuarioDelToken() : usuarioDelProductor();
    $comment = comentarioEn($production, $autor, ['body' => 'Sube la voz en el coro', 'timestamp_ms' => 83500]);
    $version = $comment->version()->firstOrFail();
    $song = $version->song()->firstOrFail();
    $destinatario = $delArtista ? ['user_id' => usuarioDelProductor()->id] : ['artist_id' => $production->artist_id];
    crearAviso([...$destinatario, 'production_id' => $production->id, 'comment_id' => $comment->id]);
    impersonarToken($delArtista ? claimsDelProductor() : claimsDeToken('artista'));

    $aviso = $this->getJson(urlDeAvisos())->assertOk()->json('data.0');

    expect($aviso['type'])->toBe('comentario_nuevo')
        ->and($aviso['production'])->toBe(['id' => $production->id, 'name' => $production->name])
        ->and($aviso['session'])->toBeNull()
        ->and(array_keys($aviso['comment']))->toEqualCanonicalizing(CAMPOS_DE_COMENTARIO_DEL_AVISO)
        ->and($aviso['comment'])->toMatchArray([
            'id' => $comment->id,
            'body' => 'Sube la voz en el coro',
            'timestamp_ms' => 83500,
            'version_id' => $version->id,
            'version_number' => $version->version_number,
            'song_id' => $song->id,
            'song_name' => $song->name,
            'author_name' => $delArtista ? 'Luna Rivera' : null,
        ]);
})->with([
    'del artista' => [true],
    'del productor' => [false],
]);

it('el aviso de una sesión rechazada trae la sesión y el motivo', function () {
    $production = artistaConAcceso();
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'rechazada');
    DB::table('studio_sessions')->where('id', $sessionId)->update(['rejection_reason' => 'Ese día no hay ingeniero.']);
    avisoDeSesion($production, ['artist_id' => $production->artist_id], 'sesion_rechazada', $sessionId);
    impersonarToken(claimsDeToken('artista'));

    $aviso = $this->getJson(urlDeAvisos())->assertOk()->json('data.0');

    expect($aviso['type'])->toBe('sesion_rechazada')
        ->and($aviso['comment'])->toBeNull()
        ->and(array_keys($aviso['session']))->toEqualCanonicalizing(CAMPOS_DE_SESION_DEL_AVISO)
        ->and($aviso['session']['id'])->toBe($sessionId)
        ->and($aviso['session']['status'])->toBe('rechazada')
        ->and($aviso['session']['rejection_reason'])->toBe('Ese día no hay ingeniero.')
        ->and($aviso['session']['starts_at'])->toMatch(FORMATO_ISO_8601_CON_OFFSET)
        ->and($aviso['read_at'])->toBeNull()
        ->and($aviso['created_at'])->toMatch(FORMATO_ISO_8601_CON_OFFSET);
});

// --- Consultas (#18) ---

it('lista sin N+1', function () {
    $production = produccionDelProductor();
    $productor = ['user_id' => usuarioDelProductor()->id];
    // Una sola sesión para todos: varias confirmadas en la misma franja chocan con el solape.
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada');
    impersonarToken(claimsDelProductor());

    $consultas = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson(urlDeAvisos())->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    avisoDeComentario($production, $productor);
    avisoDeSesion($production, $productor, 'sesion_solicitada', $sessionId);
    $conDos = $consultas();

    foreach (range(1, 9) as $i) {
        avisoDeComentario($production, $productor);
        avisoDeSesion($production, $productor, 'sesion_solicitada', $sessionId);
    }
    $conVeinte = $consultas();

    expect($conVeinte)->toBe($conDos);
});

// --- Roles (#22) ---

it('rol desconocido y sin token no listan ni marcan todos', function (?string $rol, int $estado, string $metodo, string $url) {
    exigirRuta($metodo, $url);

    if ($rol !== null) {
        impersonarToken(claimsDeToken($rol));
    }

    $this->json($metodo, '/'.$url)->assertStatus($estado);
})->with([
    'rol desconocido, listar' => ['invitado', 403, 'GET', RUTA_DE_AVISOS],
    'rol desconocido, marcar todos' => ['invitado', 403, 'POST', RUTA_DE_AVISOS.'/read-all'],
    'sin token, listar' => [null, 401, 'GET', RUTA_DE_AVISOS],
    'sin token, marcar todos' => [null, 401, 'POST', RUTA_DE_AVISOS.'/read-all'],
]);
