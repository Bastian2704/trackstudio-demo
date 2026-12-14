<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Mail\NotificationMail;
use App\Models\Artist;
use App\Models\Notification;
use App\Models\Production;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Log;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-82 — Generación de avisos y correos
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-82.md §3.2–§3.4 y §4 (#1–#10, #27–#29). Cada
| evento crea un aviso para la otra parte de la producción y le envía un
| correo. El correo es un doble de MailerContract (falsearCorreo).
|
*/

beforeEach(function () {
    config([
        'app.frontend_url' => FRONTEND_DE_PRUEBA,
        'app.studio_producer_email' => CORREO_DEL_ESTUDIO,
    ]);
    Log::spy();
});

/** Versión verificada en una canción nueva de `$production`, con la duración de los tests de comentarios. */
function versionDe(Production $production): Version
{
    $song = Song::factory()->create(['production_id' => $production->id]);

    return Version::factory()->verificada()->create(['song_id' => $song->id, 'duration_ms' => DURACION_PARA_COMENTAR]);
}

function produccionDeLaVersion(Version $version): Production
{
    return $version->song()->firstOrFail()->production()->firstOrFail();
}

/** @return list<stdClass> */
function avisos(): array
{
    return DB::table('notifications')->get()->all();
}

/** Solicitud del artista del token en `$production`; la segunda empieza dos días después para no solaparse. */
function solicitudEn(Production $production, int $dia = 10): string
{
    return crearSesion($production, "2026-12-{$dia}T14:00:00-05:00", "2026-12-{$dia}T16:00:00-05:00", 'solicitada', usuarioDelToken() ?? User::factory()->create());
}

// --- Comentarios (#1–#3) ---

it('el comentario del artista avisa al productor', function () {
    $version = versionConAcceso();
    $production = produccionDeLaVersion($version);
    $envios = falsearCorreo();
    impersonarToken(claimsDeToken('artista'));

    $respuesta = $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(1);

    $aviso = avisos()[0];

    expect($aviso->type)->toBe('comentario_nuevo')
        ->and($aviso->user_id)->toBe(productorDe($production)->id)
        ->and($aviso->artist_id)->toBeNull()
        ->and($aviso->comment_id)->toBe($respuesta->json('data.id'))
        ->and($aviso->production_id)->toBe($production->id)
        ->and($aviso->read_at)->toBeNull();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe(CORREO_DEL_ESTUDIO)
        ->and($envios[0]['mail'])->toBeInstanceOf(NotificationMail::class)
        ->and($envios[0]['mail']->notification->id)->toBe($aviso->id);
});

it('el comentario del productor avisa al artista con acceso', function () {
    $version = versionConAcceso();
    $production = produccionDeLaVersion($version);
    $envios = falsearCorreo();
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(1);

    $aviso = avisos()[0];

    expect($aviso->type)->toBe('comentario_nuevo')
        ->and($aviso->artist_id)->toBe($production->artist_id)
        ->and($aviso->user_id)->toBeNull();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe($production->artist()->firstOrFail()->email)
        ->and($envios[0]['mail']->notification->id)->toBe($aviso->id);
});

it('sin acceso vigente el artista no recibe avisos', function (Closure $produccion, bool $agendable) {
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    $production = $produccion();
    $version = versionDe($production);
    $primera = solicitudEn($production);
    $segunda = solicitudEn($production, 12);
    $envios = falsearCorreo();
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();
    // Con el artista inactivo, confirmar da 422 (HU-23): esa rama la cubre «una acción que falla no avisa».
    if ($agendable) {
        $this->postJson(urlDeConfirmacion($primera))->assertOk();
    }

    $this->postJson(urlDeRechazo($segunda), ['reason' => 'Ese día no hay ingeniero.'])->assertOk();

    expect(avisos())->toHaveCount(0)
        ->and($envios)->toHaveCount(0);
})->with([
    'acceso revocado' => [fn () => artistaConAcceso(acceso: ['revoked_at' => now()]), true],
    'sin fila de acceso' => [fn () => Production::factory()->create(), true],
    'artista inactivo' => [fn () => artistaConAcceso(['status' => ArtistStatus::Inactivo]), false],
]);

// --- Sesiones (#4–#6) ---

it('la solicitud del artista avisa al productor', function () {
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    $production = artistaConAcceso();
    $envios = falsearCorreo();
    impersonarToken(claimsDeToken('artista'));

    $respuesta = $this->postJson(urlDeSesiones(), datosDeSesion($production->id))->assertCreated();

    expect(avisos())->toHaveCount(1);

    $aviso = avisos()[0];

    expect($aviso->type)->toBe('sesion_solicitada')
        ->and($aviso->user_id)->toBe(productorDe($production)->id)
        ->and($aviso->artist_id)->toBeNull()
        ->and($aviso->studio_session_id)->toBe($respuesta->json('data.id'))
        ->and($aviso->comment_id)->toBeNull();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe(CORREO_DEL_ESTUDIO)
        ->and($envios[0]['mail']->notification->id)->toBe($aviso->id);
});

it('la sesión que registra el productor no avisa', function () {
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    $production = artistaConAcceso();
    $envios = falsearCorreo();
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeSesiones(), datosDeSesion($production->id))
        ->assertCreated()
        ->assertJsonPath('data.status', 'confirmada');

    expect(avisos())->toHaveCount(0)
        ->and($envios)->toHaveCount(0);
});

it('confirmar y rechazar una solicitud avisan al artista', function (string $accion, string $tipo) {
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    $production = artistaConAcceso();
    $id = solicitudEn($production);
    $envios = falsearCorreo();
    impersonarToken(claimsDelProductor());

    $url = $accion === 'confirmar' ? urlDeConfirmacion($id) : urlDeRechazo($id);
    $this->postJson($url, $accion === 'confirmar' ? [] : ['reason' => 'Ese día no hay ingeniero.'])->assertOk();

    expect(avisos())->toHaveCount(1);

    $aviso = avisos()[0];

    expect($aviso->type)->toBe($tipo)
        ->and($aviso->artist_id)->toBe($production->artist_id)
        ->and($aviso->user_id)->toBeNull()
        ->and($aviso->studio_session_id)->toBe($id);

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe($production->artist()->firstOrFail()->email)
        ->and($envios[0]['mail']->notification->id)->toBe($aviso->id);
})->with([
    'confirmar' => ['confirmar', 'sesion_confirmada'],
    'rechazar con motivo' => ['rechazar', 'sesion_rechazada'],
]);

// --- Acciones que fallan y fallos del correo (#7–#9) ---

it('una acción que falla no avisa', function (Closure $accion) {
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    $envios = falsearCorreo();

    $accion()->assertUnprocessable();

    expect(avisos())->toHaveCount(0)
        ->and($envios)->toHaveCount(0);
})->with([
    'confirmar sobre un hueco ocupado' => [function () {
        $id = solicitudEn(artistaConAcceso());
        crearSesion(Production::factory()->create(), '2026-12-10T15:00:00-05:00', '2026-12-10T17:00:00-05:00');
        impersonarToken(claimsDelProductor());

        return test()->postJson(urlDeConfirmacion($id));
    }],
    'rechazar una sesión confirmada' => [function () {
        $id = crearSesion(artistaConAcceso(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');
        impersonarToken(claimsDelProductor());

        return test()->postJson(urlDeRechazo($id), ['reason' => 'No.']);
    }],
    'comentar fuera de la duración' => [function () {
        $version = versionConAcceso();
        impersonarToken(claimsDeToken('artista'));

        return test()->postJson(urlDeComentarios($version->id), datosDeComentario(['timestamp_ms' => DURACION_PARA_COMENTAR + 1]));
    }],
]);

it('si el correo falla la acción y el aviso se guardan', function () {
    Exceptions::fake();
    $version = versionConAcceso();
    falsearCorreo(new RuntimeException('SMTP caído'));
    impersonarToken(claimsDeToken('artista'));

    $respuesta = $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    $this->assertDatabaseHas('comments', ['id' => $respuesta->json('data.id')]);
    expect(avisos())->toHaveCount(1);

    $aviso = avisos()[0];

    Log::shouldHaveReceived('error')
        ->withArgs(fn (string $mensaje, array $contexto = []): bool => $mensaje === 'notification_mail.failed'
            && ($contexto['type'] ?? null) === 'comentario_nuevo'
            && ($contexto['notification_id'] ?? null) === $aviso->id
            && ($contexto['exception'] ?? null) === RuntimeException::class
            && ! str_contains(json_encode($contexto, JSON_THROW_ON_ERROR), CORREO_DEL_ESTUDIO))
        ->once();
    Exceptions::assertReported(RuntimeException::class);
});

it('si falla el aviso la acción ya guardada responde igual', function (string $accion) {
    Exceptions::fake();
    $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES));
    Notification::creating(fn () => throw new RuntimeException('INSERT caído'));
    $envios = falsearCorreo();

    if ($accion === 'comentar') {
        $version = versionConAcceso();
        impersonarToken(claimsDeToken('artista'));

        $id = $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated()->json('data.id');

        expect(DB::table('comments')->where('id', $id)->count())->toBe(1);
    } else {
        $id = solicitudEn(artistaConAcceso());
        impersonarToken(claimsDelProductor());

        $url = $accion === 'confirmar' ? urlDeConfirmacion($id) : urlDeRechazo($id);
        $this->postJson($url, $accion === 'confirmar' ? [] : ['reason' => 'Ese día no hay ingeniero.'])->assertOk();

        expect(DB::table('studio_sessions')->where('id', $id)->value('status'))
            ->toBe($accion === 'confirmar' ? 'confirmada' : 'rechazada');
    }

    expect(avisos())->toBeEmpty()
        ->and($envios)->toHaveCount(0);
    Exceptions::assertReported(fn (RuntimeException $e): bool => $e->getMessage() === 'INSERT caído');
})->with(['comentar', 'confirmar', 'rechazar']);

it('sin dirección del productor se guarda el aviso y no se envía', function () {
    config(['app.studio_producer_email' => '']);
    $version = versionConAcceso();
    $envios = falsearCorreo();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(1)
        ->and($envios)->toHaveCount(0);

    Log::shouldHaveReceived('warning')
        ->withArgs(fn (string $mensaje, array $contexto = []): bool => $mensaje === 'notification_mail.skipped'
            && ($contexto['type'] ?? null) === 'comentario_nuevo'
            && ($contexto['reason'] ?? null) === 'producer_email_missing')
        ->once();
});

// --- Borrar el comentario (#10) ---

it('borrar el comentario borra sus avisos', function () {
    $version = versionConAcceso();
    $production = produccionDeLaVersion($version);
    $propio = comentarioDelToken(['version_id' => $version->id]);
    $avisoPropio = crearAviso(['user_id' => productorDe($production)->id, 'production_id' => $production->id, 'comment_id' => $propio->id]);
    $otro = avisoDeComentario($production, ['user_id' => productorDe($production)->id]);
    impersonarToken(claimsDeToken('artista'));

    $this->deleteJson(urlDeComentario($propio->id))->assertNoContent();

    $this->assertDatabaseMissing('comments', ['id' => $propio->id]);
    $this->assertDatabaseMissing('notifications', ['id' => $avisoPropio]);
    $this->assertDatabaseHas('notifications', ['id' => $otro]);
});

// --- Destinatarios (#27, #28) ---

it('nadie recibe aviso de su propia acción', function () {
    $version = versionConAcceso();
    // El productor destinatario sería el mismo usuario que comenta.
    produccionDeLaVersion($version)->artist()->firstOrFail()->update(['created_by' => usuarioDelToken()->id]);
    $envios = falsearCorreo();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(0)
        ->and($envios)->toHaveCount(0);
});

it('el aviso del productor va a quien creó al artista', function () {
    $version = versionConAcceso();
    $production = produccionDeLaVersion($version);
    $creador = productorDe($production);
    $otroProductor = usuarioDelProductor();
    falsearCorreo();
    impersonarToken(claimsDeToken('artista'));

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(1)
        ->and(avisos()[0]->user_id)->toBe($creador->id)
        ->and($creador->id)->not->toBe($otroProductor->id);

    impersonarToken(claimsDelProductor());

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('meta.unread_count', 0);

    $this->postJson(urlDeAvisoLeido(avisos()[0]->id))->assertForbidden();
});

it('el artista invitado sin cuenta recibe el aviso', function () {
    $artista = Artist::factory()->create(['status' => ArtistStatus::Invitado, 'user_id' => null]);
    $production = Production::factory()->create(['artist_id' => $artista->id]);
    crearAcceso($production);
    $version = versionDe($production);
    $envios = falsearCorreo();
    impersonarToken(claimsDelProductor());

    $this->postJson(urlDeComentarios($version->id), datosDeComentario())->assertCreated();

    expect(avisos())->toHaveCount(1)
        ->and(avisos()[0]->artist_id)->toBe($artista->id)
        ->and($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe($artista->email);

    // Acepta la invitación: el aviso de antes aparece en su campana.
    $artista->update([
        'user_id' => User::query()->firstOrCreate(['auth0_sub' => claimsDeToken()['sub']])->id,
        'status' => ArtistStatus::Activo,
        'invitation_token' => null,
        'invitation_expires_at' => null,
    ]);
    impersonarToken(claimsDeToken('artista'));

    $this->getJson(urlDeAvisos())
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', avisos()[0]->id);
});
