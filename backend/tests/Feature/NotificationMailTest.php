<?php

declare(strict_types=1);

use App\Mail\NotificationMail;
use App\Models\Notification;
use App\Models\Production;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-82 — Correo de cada aviso
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-82.md §3.3 y §4 (#11, #12, #30). Un solo Mailable
| para los cuatro tipos; las horas en la zona del estudio (D3.2).
|
*/

beforeEach(fn () => config(['app.frontend_url' => FRONTEND_DE_PRUEBA]));

/** Producción «Disco Norte» de «Luna Rivera», con acceso vigente del artista del token. */
function produccionDelCorreo(): Production
{
    $production = artistaConAcceso(['name' => 'Luna Rivera']);
    $production->update(['name' => 'Disco Norte']);

    return $production->refresh();
}

function correoDelAviso(string $id): NotificationMail
{
    return new NotificationMail(Notification::query()->findOrFail($id));
}

/** Aviso de un comentario en «Luz de Abril», con el autor y el texto dados. */
function avisoDelComentario(Production $production, bool $delArtista, string $body = 'Sube la voz en el coro'): array
{
    $comment = comentarioEn($production, $delArtista ? usuarioDelToken() : usuarioDelProductor(), [
        'body' => $body,
        'timestamp_ms' => 83500,
    ]);
    $version = $comment->version()->firstOrFail();
    $song = $version->song()->firstOrFail();
    $song->update(['name' => 'Luz de Abril']);

    $destinatario = $delArtista ? ['user_id' => productorDe($production)->id] : ['artist_id' => $production->artist_id];
    $id = crearAviso([...$destinatario, 'production_id' => $production->id, 'comment_id' => $comment->id]);

    return [$id, $song->id, $version->version_number];
}

it('el correo de un comentario lleva su asunto, sus datos y su enlace', function (bool $delArtista, string $autor) {
    $production = produccionDelCorreo();
    [$id, $songId, $numero] = avisoDelComentario($production, $delArtista);

    $mail = correoDelAviso($id);
    $html = $mail->render();

    expect($mail->envelope()->subject)->toBe("«Luz de Abril»: comentario nuevo en la versión {$numero}")
        ->and($html)->toContain($autor)
        ->toContain('1:23')
        ->toContain('Sube la voz en el coro')
        ->toContain('Disco Norte')
        ->toContain(FRONTEND_DE_PRUEBA."/canciones/{$songId}");
})->with([
    'del artista' => [true, 'Luna Rivera'],
    'del productor' => [false, 'El productor'],
]);

it('el correo de una sesión lleva su asunto, el horario del estudio y su enlace', function (string $tipo, string $asunto, ?string $motivo) {
    $production = produccionDelCorreo();
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', $tipo === 'sesion_rechazada' ? 'rechazada' : 'confirmada');

    if ($motivo !== null) {
        DB::table('studio_sessions')->where('id', $sessionId)->update(['rejection_reason' => $motivo]);
    }

    $destinatario = $tipo === 'sesion_solicitada' ? ['user_id' => productorDe($production)->id] : ['artist_id' => $production->artist_id];
    $id = avisoDeSesion($production, $destinatario, $tipo, $sessionId);

    $mail = correoDelAviso($id);
    $html = $mail->render();

    // 19:00 UTC son las 14:00 en el estudio: la hora en UTC no debe aparecer.
    expect($mail->envelope()->subject)->toBe($asunto)
        ->and($html)->toContain('10/12/2026')
        ->toContain('14:00')
        ->toContain('16:00')
        ->not->toContain('19:00')
        ->toContain(FRONTEND_DE_PRUEBA.'/sesiones');

    if ($tipo === 'sesion_solicitada') {
        expect($html)->toContain('Luna Rivera');
    }

    if ($motivo !== null) {
        expect($html)->toContain($motivo);
    }
})->with([
    'solicitada' => ['sesion_solicitada', 'Solicitud de sesión: Disco Norte', null],
    'confirmada' => ['sesion_confirmada', 'Sesión confirmada: Disco Norte', null],
    'rechazada con motivo' => ['sesion_rechazada', 'Solicitud rechazada: Disco Norte', 'Ese día no hay ingeniero'],
]);

it('el texto del comentario se corta a 200 caracteres', function (string $body, string $esperado, bool $cortado) {
    $production = produccionDelCorreo();
    [$id] = avisoDelComentario($production, true, $body);

    $html = correoDelAviso($id)->render();

    expect($html)->toContain($esperado);

    if ($cortado) {
        expect($html)->toContain($esperado.'…')->not->toContain($esperado.'b');
    } else {
        expect($html)->not->toContain('…');
    }
})->with([
    '250 caracteres' => [str_repeat('a', 200).str_repeat('b', 50), str_repeat('a', 200), true],
    '200 caracteres' => [str_repeat('a', 200), str_repeat('a', 200), false],
]);

it('el texto del usuario no se convierte en enlace dentro del correo', function (string $origen) {
    $production = produccionDelCorreo();
    $trampa = '[Descargar master](https://phishing.test/master) <https://phishing.test/auto>';

    if ($origen === 'comentario') {
        [$id] = avisoDelComentario($production, true, $trampa);
    } else {
        $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'rechazada');
        DB::table('studio_sessions')->where('id', $sessionId)->update(['rejection_reason' => $trampa]);
        $id = avisoDeSesion($production, ['artist_id' => $production->artist_id], 'sesion_rechazada', $sessionId);
    }

    $html = correoDelAviso($id)->render();

    expect($html)->not->toContain('href="https://phishing.test')
        ->toContain('Descargar master');
})->with(['comentario', 'motivo del rechazo']);
