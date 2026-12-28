<?php

declare(strict_types=1);

use Illuminate\Routing\Route;

/*
|--------------------------------------------------------------------------
| TS-15 — Inventario de protección de rutas API
|--------------------------------------------------------------------------
|
| Una ruta nueva no puede quedar protegida «por convención». Este inventario
| obliga a clasificarla como pública, autenticada o autorizada en la spec.
|
*/

it('clasifica y protege todas las rutas de la API', function () {
    $inventario = collect(app('router')->getRoutes()->getRoutes())
        ->filter(fn (Route $ruta): bool => str_starts_with($ruta->uri(), 'api/v1/'))
        ->mapWithKeys(function (Route $ruta): array {
            $metodos = array_values(array_diff($ruta->methods(), ['HEAD']));
            $clave = implode('|', $metodos).' '.$ruta->uri();

            $controles = collect($ruta->gatherMiddleware())
                ->filter(fn (mixed $middleware): bool => is_string($middleware)
                    && (str_starts_with($middleware, 'auth:') || str_starts_with($middleware, 'can:')))
                ->values()
                ->all();

            return [$clave => $controles];
        })
        ->sortKeys()
        ->all();

    // TS-16..TS-27: artistas, producciones, canciones y versiones, solo productor vía sus Policies.
    // Inventario exacto: ninguna ruta PUT/PATCH/DELETE sobre versions/{version} (HU-14 §3.1).
    expect($inventario)->toBe([
        'DELETE api/v1/comments/{comment}' => ['auth:auth0-api', 'can:delete,comment'],
        'DELETE api/v1/productions/{production}' => ['auth:auth0-api', 'can:delete,production'],
        'DELETE api/v1/productions/{production}/access/{access}' => ['auth:auth0-api', 'can:perform-producer-action'],
        'DELETE api/v1/songs/{song}' => ['auth:auth0-api', 'can:delete,song'],
        'GET api/v1/artists' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Artist'],
        'GET api/v1/artists/{artist}' => ['auth:auth0-api', 'can:view,artist'],
        'GET api/v1/dashboard' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/deliveries' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/indicators/{indicator}' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/kpis' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/production-mix' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/quality' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/sessions' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/studio' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/dashboard/today' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/health' => [],
        'GET api/v1/me' => ['auth:auth0-api'],
        'GET api/v1/notifications' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Notification'],
        'GET api/v1/productions' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Production'],
        'GET api/v1/productions/{production}' => ['auth:auth0-api', 'can:view,production'],
        'GET api/v1/productions/{production}/access' => ['auth:auth0-api', 'can:perform-producer-action'],
        'GET api/v1/productions/{production}/songs' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Song,production'],
        'GET api/v1/songs/{song}' => ['auth:auth0-api', 'can:view,song'],
        'GET api/v1/songs/{song}/versions' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Version,song'],
        'GET api/v1/studio-sessions' => ['auth:auth0-api', 'can:viewAny,App\\Models\\StudioSession'],
        'GET api/v1/versions/{version}/comments' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Comment,version'],
        'GET api/v1/versions/{version}/playback-url' => ['auth:auth0-api', 'can:play,version'],
        'GET api/v1/versions/{version}/series' => ['auth:auth0-api', 'can:play,version'],
        'POST api/v1/artists' => ['auth:auth0-api', 'can:create,App\\Models\\Artist'],
        'POST api/v1/invitations/{token}/accept' => ['auth:auth0-api', 'can:perform-artist-action'],
        'POST api/v1/notifications/read-all' => ['auth:auth0-api', 'can:viewAny,App\\Models\\Notification'],
        'POST api/v1/notifications/{notification}/read' => ['auth:auth0-api', 'can:markRead,notification'],
        'POST api/v1/productions' => ['auth:auth0-api', 'can:create,App\\Models\\Production'],
        'POST api/v1/productions/{production}/access' => ['auth:auth0-api', 'can:perform-producer-action'],
        'POST api/v1/productions/{production}/songs' => ['auth:auth0-api', 'can:create,App\\Models\\Song'],
        'POST api/v1/rbac-check' => ['auth:auth0-api', 'can:perform-producer-action'],
        'POST api/v1/songs/{song}/versions' => ['auth:auth0-api', 'can:create,App\\Models\\Version'],
        'POST api/v1/studio-sessions' => ['auth:auth0-api', 'can:create,App\\Models\\StudioSession'],
        'POST api/v1/studio-sessions/{session}/cancel' => ['auth:auth0-api', 'can:cancel,session'],
        'POST api/v1/studio-sessions/{session}/confirm' => ['auth:auth0-api', 'can:confirm,session'],
        'POST api/v1/studio-sessions/{session}/reject' => ['auth:auth0-api', 'can:reject,session'],
        'POST api/v1/versions/{version}/comments' => ['auth:auth0-api', 'can:create,App\\Models\\Comment,version'],
        'POST api/v1/versions/{version}/confirm' => ['auth:auth0-api', 'can:confirm,version'],
        'POST api/v1/versions/{version}/review' => ['auth:auth0-api', 'can:review,version'],
        'PUT api/v1/artists/{artist}' => ['auth:auth0-api', 'can:update,artist'],
        'PUT api/v1/artists/{artist}/status' => ['auth:auth0-api', 'can:changeStatus,artist'],
        'PUT api/v1/productions/{production}' => ['auth:auth0-api', 'can:update,production'],
        'PUT api/v1/songs/{song}' => ['auth:auth0-api', 'can:update,song'],
        'PUT api/v1/studio-sessions/{session}' => ['auth:auth0-api', 'can:update,session'],
        'PUT api/v1/studio-sessions/{session}/attendance' => ['auth:auth0-api', 'can:respond,session'],
    ]);
});

it('restringe a UUID las rutas parametrizadas de producciones', function (string $method) {
    $route = collect(app('router')->getRoutes()->getRoutes())->first(
        fn (Route $candidate): bool => $candidate->uri() === 'api/v1/productions/{production}'
            && in_array($method, $candidate->methods(), true),
    );

    expect($route)->not->toBeNull()
        ->and($route->wheres)->toHaveKey('production');
})->with([
    'consulta' => ['GET'],
    'edición' => ['PUT'],
    'borrado' => ['DELETE'],
]);

it('restringe a UUID las rutas parametrizadas de canciones', function (string $method, string $uri, string $parameter) {
    $route = collect(app('router')->getRoutes()->getRoutes())->first(
        fn (Route $candidate): bool => $candidate->uri() === $uri
            && in_array($method, $candidate->methods(), true),
    );

    expect($route)->not->toBeNull()
        ->and($route->wheres)->toHaveKey($parameter);
})->with([
    'alta' => ['POST', 'api/v1/productions/{production}/songs', 'production'],
    'listado' => ['GET', 'api/v1/productions/{production}/songs', 'production'],
    'consulta' => ['GET', 'api/v1/songs/{song}', 'song'],
    'edición' => ['PUT', 'api/v1/songs/{song}', 'song'],
    'borrado' => ['DELETE', 'api/v1/songs/{song}', 'song'],
    'subida' => ['POST', 'api/v1/songs/{song}/versions', 'song'],
    'historial' => ['GET', 'api/v1/songs/{song}/versions', 'song'],
    'confirmación' => ['POST', 'api/v1/versions/{version}/confirm', 'version'],
    'reproducción' => ['GET', 'api/v1/versions/{version}/playback-url', 'version'],
    'series del análisis' => ['GET', 'api/v1/versions/{version}/series', 'version'],
    'comentar' => ['POST', 'api/v1/versions/{version}/comments', 'version'],
    'listar comentarios' => ['GET', 'api/v1/versions/{version}/comments', 'version'],
    'borrar comentario' => ['DELETE', 'api/v1/comments/{comment}', 'comment'],
    'decidir la revisión' => ['POST', 'api/v1/versions/{version}/review', 'version'],
    'otorgar acceso' => ['POST', 'api/v1/productions/{production}/access', 'production'],
    'historial de accesos' => ['GET', 'api/v1/productions/{production}/access', 'production'],
    'revocar acceso (producción)' => ['DELETE', 'api/v1/productions/{production}/access/{access}', 'production'],
    'revocar acceso (acceso)' => ['DELETE', 'api/v1/productions/{production}/access/{access}', 'access'],
    'aceptar invitación' => ['POST', 'api/v1/invitations/{token}/accept', 'token'],
    'editar sesión' => ['PUT', 'api/v1/studio-sessions/{session}', 'session'],
    'cancelar sesión' => ['POST', 'api/v1/studio-sessions/{session}/cancel', 'session'],
    'confirmar sesión' => ['POST', 'api/v1/studio-sessions/{session}/confirm', 'session'],
    'rechazar sesión' => ['POST', 'api/v1/studio-sessions/{session}/reject', 'session'],
    'responder asistencia' => ['PUT', 'api/v1/studio-sessions/{session}/attendance', 'session'],
    'marcar aviso como leído' => ['POST', 'api/v1/notifications/{notification}/read', 'notification'],
]);
