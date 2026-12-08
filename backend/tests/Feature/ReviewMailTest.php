<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Enums\ChangeCategory;
use App\Mail\VersionInReviewMail;
use App\Mail\VersionReviewedMail;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\Version;
use App\Models\VersionReview;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Log;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-94 — Correos del flujo de revisión
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-94.md §3 y §4 (#1–#17). D6.4 (ampliación de
| 2026-11-17 y enmienda de 2026-12-07). El correo es un doble de
| MailerContract (falsearCorreo); el envío real se prueba en SmtpMailerTest.
|
*/

const INSTANTE_DEL_AVISO = '2026-12-07 15:00:00';
const CORREO_DEL_PRODUCTOR = 'productor@trackstudio.test';

beforeEach(function () {
    config([
        'app.frontend_url' => FRONTEND_DE_PRUEBA,
        'app.studio_producer_email' => CORREO_DEL_PRODUCTOR,
    ]);
    Log::spy();
});

/** Versión pendiente recién firmada en una canción de $production. */
function versionPendienteDe(Production $production): Version
{
    test()->travelTo(CarbonImmutable::parse(INSTANTE_DEL_AVISO));
    $song = Song::factory()->create(['production_id' => $production->id]);

    return Version::factory()->create(['song_id' => $song->id]);
}

/** Producción de un artista invitado sin cuenta, con acceso vigente. */
function produccionDeInvitadoConAcceso(): Production
{
    $artista = Artist::factory()->create(['status' => ArtistStatus::Invitado, 'user_id' => null]);
    $production = Production::factory()->create(['artist_id' => $artista->id]);
    crearAcceso($production);

    return $production;
}

/** El productor confirma la subida dos minutos después, con S3 respondiendo $objeto. */
function confirmarSubida(Version $version, ?array $objeto = ['etag' => ETAG_DE_PRUEBA, 'size_bytes' => 48211200]): TestResponse
{
    test()->travel(2)->minutes();
    falsearVerificadorDeHash($objeto);
    impersonarToken(claimsDeToken('productor'));

    return test()->postJson("/api/v1/versions/{$version->id}/confirm", datosDeConfirmacion());
}

/** El artista del token decide sobre $version. */
function decidir(Version $version, array $datos = []): TestResponse
{
    impersonarToken(claimsDeToken('artista'));

    return test()->postJson(urlDeRevision($version->id), datosDeRevision($datos));
}

/** Comprueba el log del fallo: evento, versión, clase de la excepción y ninguna dirección. */
function esperarFalloRegistrado(string $evento, Version $version): void
{
    Log::shouldHaveReceived('error')
        ->withArgs(fn (string $mensaje, array $contexto = []): bool => $mensaje === 'review_mail.failed'
            && ($contexto['event'] ?? null) === $evento
            && ($contexto['version_id'] ?? null) === $version->id
            && ($contexto['exception'] ?? null) === RuntimeException::class)
        ->once();
}

// --- Aviso «versión en revisión» (§3.2) ---

it('avisa al artista con acceso cuando la versión queda verificada', function () {
    $production = artistaConAcceso();
    $version = versionPendienteDe($production);
    $envios = falsearCorreo();

    confirmarSubida($version)->assertOk();

    $artista = $production->artist()->firstOrFail();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe($artista->email)
        ->and($envios[0]['mail'])->toBeInstanceOf(VersionInReviewMail::class)
        ->and($envios[0]['mail']->version->id)->toBe($version->id);
});

it('no vuelve a avisar en un reintento sobre una versión ya verificada', function () {
    $version = versionPendienteDe(artistaConAcceso());
    $envios = falsearCorreo();

    confirmarSubida($version)->assertOk();
    confirmarSubida($version)->assertOk();

    expect($envios)->toHaveCount(1);
});

it('no avisa si la verificación falla', function (?array $objeto, string $estado) {
    $version = versionPendienteDe(artistaConAcceso());
    $envios = falsearCorreo();

    confirmarSubida($version, $objeto)->assertUnprocessable();

    expect($envios)->toHaveCount(0)
        ->and($version->fresh()?->upload_status->value)->toBe($estado);
})->with([
    'ETag distinto' => [['etag' => str_repeat('0', 32), 'size_bytes' => 48211200], 'fallida'],
    'objeto ausente' => [null, 'pendiente'],
]);

it('no avisa al artista sin acceso vigente', function (Closure $produccion) {
    $version = versionPendienteDe($produccion());
    $envios = falsearCorreo();

    confirmarSubida($version)->assertOk();

    expect($envios)->toHaveCount(0);
})->with([
    'sin fila de acceso' => [fn () => Production::factory()->create()],
    'acceso revocado' => [fn () => artistaConAcceso(acceso: ['revoked_at' => now()])],
]);

it('no avisa al artista inactivo', function () {
    $version = versionPendienteDe(artistaConAcceso(['status' => ArtistStatus::Inactivo]));
    $envios = falsearCorreo();

    confirmarSubida($version)->assertOk();

    expect($envios)->toHaveCount(0);
});

it('avisa al artista invitado sin cuenta', function () {
    $production = produccionDeInvitadoConAcceso();
    $version = versionPendienteDe($production);
    $envios = falsearCorreo();

    confirmarSubida($version)->assertOk();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe($production->artist()->firstOrFail()->email);
});

it('un fallo del correo no deshace la verificación', function () {
    Exceptions::fake();
    $version = versionPendienteDe(artistaConAcceso());
    falsearCorreo(new RuntimeException('SMTP caído'));

    confirmarSubida($version)
        ->assertOk()
        ->assertJsonPath('data.upload_status', 'verificada');

    $this->assertDatabaseHas('versions', ['id' => $version->id, 'upload_status' => 'verificada']);
    esperarFalloRegistrado('in_review', $version);
    Exceptions::assertReported(RuntimeException::class);
});

// --- Aviso de decisión (§3.3) ---

it('avisa al productor cuando el artista aprueba', function () {
    $version = versionConAcceso();
    $envios = falsearCorreo();

    $respuesta = decidir($version)->assertCreated();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe(CORREO_DEL_PRODUCTOR)
        ->and($envios[0]['mail'])->toBeInstanceOf(VersionReviewedMail::class)
        ->and($envios[0]['mail']->review->id)->toBe($respuesta->json('data.id'));
});

it('avisa al productor cuando el artista pide cambios', function () {
    $version = versionConAcceso();
    $envios = falsearCorreo();

    decidir($version, ['decision' => 'cambios_pedidos', 'body' => 'Sube la voz en el coro'])->assertCreated();

    expect($envios)->toHaveCount(1)
        ->and($envios[0]['to'])->toBe(CORREO_DEL_PRODUCTOR)
        ->and($envios[0]['mail'])->toBeInstanceOf(VersionReviewedMail::class)
        ->and($envios[0]['mail']->review->version_id)->toBe($version->id);
});

it('no avisa si la decisión se rechaza', function (Closure $preparar) {
    $version = versionConAcceso();
    $preparar($version);
    $envios = falsearCorreo();

    decidir($version)->assertUnprocessable();

    expect($envios)->toHaveCount(0);
})->with([
    'versión ya decidida' => [fn (Version $version) => decidirVersion($version)],
    'versión superada' => [fn (Version $version) => Version::factory()->verificada()->create([
        'song_id' => $version->song_id,
        'version_number' => $version->version_number + 1,
    ])],
]);

it('sin correo del productor no envía y lo registra', function (?string $configurado) {
    config(['app.studio_producer_email' => $configurado]);
    $version = versionConAcceso();
    $envios = falsearCorreo();

    decidir($version)->assertCreated();

    expect($envios)->toHaveCount(0);

    Log::shouldHaveReceived('warning')
        ->withArgs(fn (string $mensaje, array $contexto = []): bool => $mensaje === 'review_mail.skipped'
            && ($contexto['event'] ?? null) === 'reviewed'
            && ($contexto['reason'] ?? null) === 'producer_email_missing')
        ->once();
})->with([
    'nulo' => [null],
    'vacío' => [''],
    'solo espacios' => ['   '],
]);

it('un fallo del correo no deshace la decisión', function () {
    Exceptions::fake();
    $version = versionConAcceso();
    falsearCorreo(new RuntimeException('SMTP caído'));

    $respuesta = decidir($version)->assertCreated();

    $this->assertDatabaseHas('version_reviews', ['id' => $respuesta->json('data.id'), 'version_id' => $version->id]);
    esperarFalloRegistrado('reviewed', $version);
    Exceptions::assertReported(RuntimeException::class);
});

it('el log del fallo no lleva direcciones de correo', function () {
    Exceptions::fake();
    falsearCorreo(new RuntimeException('SMTP caído'));

    // Artista invitado sin cuenta: el del token lo crea versionConAcceso().
    confirmarSubida(versionPendienteDe(produccionDeInvitadoConAcceso()))->assertOk();
    decidir(versionConAcceso())->assertCreated();

    Log::shouldHaveReceived('error')
        ->withArgs(fn (string $mensaje, array $contexto = []): bool => $mensaje === 'review_mail.failed')
        ->twice();
    Log::shouldNotHaveReceived('error', fn (string $mensaje, array $contexto = []): bool => $mensaje === 'review_mail.failed'
        && str_contains((string) json_encode($contexto), '@'));
});

// --- Plantillas (§3.2, §3.3) ---

/** Versión verificada con nombres conocidos para leerlos en el correo. */
function versionConNombres(array $atributos = []): Version
{
    $production = Production::factory()->create(['name' => 'Disco Aurora']);
    $song = Song::factory()->create(['production_id' => $production->id, 'name' => 'Luz de Marzo']);

    return Version::factory()->verificada()->create(array_merge([
        'song_id' => $song->id,
        'version_number' => 3,
    ], $atributos));
}

it('el aviso de revisión lleva canción, versión, motivo y enlace', function () {
    $version = versionConNombres([
        'label' => 'Mezcla final',
        'description' => 'Subí la voz en el coro',
        'change_category' => ChangeCategory::Voz,
    ]);

    $mail = new VersionInReviewMail($version);

    $mail->assertHasSubject('Nueva versión para revisar: Luz de Marzo');
    $mail->assertSeeInHtml('Hay una versión nueva de Luz de Marzo');
    $mail->assertSeeInHtml('Disco Aurora');
    $mail->assertSeeInHtml('Versión 3');
    $mail->assertSeeInHtml('Mezcla final');
    $mail->assertSeeInHtml('Subí la voz en el coro');
    $mail->assertSeeInHtml('Revisar versión');
    $mail->assertSeeInHtml(FRONTEND_DE_PRUEBA."/canciones/{$version->song_id}", false);

    $sinMotivo = new VersionInReviewMail(versionConNombres(['label' => null, 'description' => null]));

    $sinMotivo->assertSeeInHtml('Versión 3');
});

it('el aviso de decisión distingue aprobación y cambios', function (string $decision, ?string $body, string $asunto, string $titulo) {
    $version = versionConNombres();
    $review = VersionReview::query()->findOrFail(decidirVersion($version, $decision, $body));

    $mail = new VersionReviewedMail($review);

    $mail->assertHasSubject($asunto);
    $mail->assertSeeInHtml($titulo);
    $mail->assertSeeInHtml('Disco Aurora');
    $mail->assertSeeInHtml('Ver versión');
    $mail->assertSeeInHtml(FRONTEND_DE_PRUEBA."/canciones/{$version->song_id}", false);

    if ($body !== null) {
        $mail->assertSeeInHtml($body);
    }
})->with([
    'aprobada sin texto' => ['aprobada', null, 'Luz de Marzo: versión 3 aprobada', 'El artista aprobó la versión 3'],
    'aprobada con texto' => ['aprobada', 'Suena perfecta', 'Luz de Marzo: versión 3 aprobada', 'El artista aprobó la versión 3'],
    'cambios pedidos' => ['cambios_pedidos', 'Baja el bajo en el puente', 'Luz de Marzo: piden cambios en la versión 3', 'El artista pidió cambios en la versión 3'],
]);

it('escapa el texto del artista', function () {
    $version = versionConNombres([
        'label' => '<script>alert(1)</script>',
        'description' => '<script>alert(3)</script>',
    ]);
    $review = VersionReview::query()->findOrFail(
        decidirVersion($version, 'cambios_pedidos', '<script>alert(2)</script>'),
    );

    $revision = new VersionInReviewMail($version);
    $decision = new VersionReviewedMail($review);

    $revision->assertDontSeeInHtml('<script>', false);
    $revision->assertSeeInHtml('&lt;script&gt;alert(1)', false);
    $revision->assertSeeInHtml('&lt;script&gt;alert(3)', false);
    $decision->assertDontSeeInHtml('<script>', false);
    $decision->assertSeeInHtml('&lt;script&gt;alert(2)', false);
});

// --- Configuración (§3.1) ---

it('env.example declara la clave sin valor', function () {
    $contenido = (string) file_get_contents(base_path('.env.example'));

    expect($contenido)->toMatch('/^STUDIO_PRODUCER_EMAIL=$/m');
});
