<?php

declare(strict_types=1);

use App\Enums\NotificationType;
use App\Models\Notification;
use App\Models\Production;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-82 — Modelo y restricciones de notifications
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-82.md §3.1 y §4 (#23, #24). El destinatario es
| una sola columna (`user_id` del productor o `artist_id` del artista) y el
| objeto corresponde al tipo.
|
*/

it('la base exige destinatario y objeto coherentes', function (Closure $cambios) {
    $production = Production::factory()->create();
    $comment = comentarioEn($production);
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');

    $valida = [
        'user_id' => User::factory()->create()->id,
        'type' => 'comentario_nuevo',
        'production_id' => $production->id,
        'comment_id' => $comment->id,
    ];

    expect(fn () => DB::transaction(fn () => crearAviso(array_merge($valida, $cambios($production, $sessionId)))))
        ->toThrow(QueryException::class, '23514');

    expect(DB::table('notifications')->count())->toBe(0);
})->with([
    'sin destinatario' => [fn () => ['user_id' => null]],
    'con los dos destinatarios' => [fn (Production $production) => ['artist_id' => $production->artist_id]],
    'comentario sin comment_id' => [fn () => ['comment_id' => null]],
    'comentario con sesión' => [fn (Production $production, string $sessionId) => ['studio_session_id' => $sessionId]],
    'sesión con comment_id' => [fn (Production $production, string $sessionId) => ['type' => 'sesion_confirmada', 'studio_session_id' => $sessionId]],
    'sesión sin studio_session_id' => [fn () => ['type' => 'sesion_rechazada', 'comment_id' => null]],
    // Cumple el check de objeto: solo el check de tipo debe rechazarlo.
    'tipo desconocido' => [fn (Production $production, string $sessionId) => ['type' => 'version_aprobada', 'comment_id' => null, 'studio_session_id' => $sessionId]],
]);

it('acepta un aviso válido para cada destinatario y cada objeto', function () {
    $production = Production::factory()->create();
    $comment = comentarioEn($production);
    $sessionId = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');

    crearAviso(['user_id' => User::factory()->create()->id, 'production_id' => $production->id, 'comment_id' => $comment->id]);
    crearAviso(['artist_id' => $production->artist_id, 'production_id' => $production->id, 'comment_id' => $comment->id]);
    crearAviso(['artist_id' => $production->artist_id, 'type' => 'sesion_confirmada', 'production_id' => $production->id, 'studio_session_id' => $sessionId]);

    expect(DB::table('notifications')->count())->toBe(3);
});

it('castea el tipo del aviso', function () {
    $production = Production::factory()->create();
    $id = avisoDeSesion($production, ['artist_id' => $production->artist_id], 'sesion_rechazada');

    $notification = Notification::query()->findOrFail($id);

    expect($notification->type)->toBe(NotificationType::SesionRechazada);
});
