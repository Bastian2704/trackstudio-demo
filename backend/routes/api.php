<?php

declare(strict_types=1);

use App\Http\Controllers\ArtistController;
use App\Http\Controllers\CommentController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DashboardDeliveriesController;
use App\Http\Controllers\DashboardIndicatorController;
use App\Http\Controllers\DashboardKpiController;
use App\Http\Controllers\DashboardProductionMixController;
use App\Http\Controllers\DashboardQualityController;
use App\Http\Controllers\DashboardSessionsController;
use App\Http\Controllers\DashboardStudioController;
use App\Http\Controllers\DashboardTodayController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\InvitationController;
use App\Http\Controllers\MeController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ProductionAccessController;
use App\Http\Controllers\ProductionController;
use App\Http\Controllers\RbacCheckController;
use App\Http\Controllers\SongController;
use App\Http\Controllers\StudioSessionController;
use App\Http\Controllers\VersionController;
use App\Http\Controllers\VersionReviewController;
use App\Metrics\Indicators;
use App\Models\Artist;
use App\Models\Comment;
use App\Models\Notification;
use App\Models\Production;
use App\Models\Song;
use App\Models\StudioSession;
use App\Models\Version;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

Route::get('/me', MeController::class)->middleware('auth:auth0-api');

Route::get('/dashboard', DashboardController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/kpis', DashboardKpiController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/deliveries', DashboardDeliveriesController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/today', DashboardTodayController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/sessions', DashboardSessionsController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/quality', DashboardQualityController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/production-mix', DashboardProductionMixController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/dashboard/studio', DashboardStudioController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

// Un indicador que no está en la lista responde 404 desde la ruta.
Route::get('/dashboard/indicators/{indicator}', DashboardIndicatorController::class)
    ->whereIn('indicator', Indicators::ids())
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::post('/rbac-check', RbacCheckController::class)
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::post('/artists', [ArtistController::class, 'store'])
    ->middleware([
        'auth:auth0-api',
        'can:create,'.Artist::class,
    ]);

Route::get('/artists', [ArtistController::class, 'index'])
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Artist::class,
    ]);

Route::get('/artists/{artist}', [ArtistController::class, 'show'])
    ->whereUuid('artist')
    ->middleware([
        'auth:auth0-api',
        'can:view,artist',
    ]);

Route::put('/artists/{artist}', [ArtistController::class, 'update'])
    ->whereUuid('artist')
    ->middleware([
        'auth:auth0-api',
        'can:update,artist',
    ]);

Route::put('/artists/{artist}/status', [ArtistController::class, 'changeStatus'])
    ->whereUuid('artist')
    ->middleware([
        'auth:auth0-api',
        'can:changeStatus,artist',
    ]);

Route::get('/productions', [ProductionController::class, 'index'])
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Production::class,
    ]);

Route::post('/productions', [ProductionController::class, 'store'])
    ->middleware([
        'auth:auth0-api',
        'can:create,'.Production::class,
    ]);

Route::get('/productions/{production}', [ProductionController::class, 'show'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:view,production',
    ]);

Route::put('/productions/{production}', [ProductionController::class, 'update'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:update,production',
    ]);

Route::delete('/productions/{production}', [ProductionController::class, 'destroy'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:delete,production',
    ]);

Route::post('/productions/{production}/access', [ProductionAccessController::class, 'store'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::get('/productions/{production}/access', [ProductionAccessController::class, 'index'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::delete('/productions/{production}/access/{access}', [ProductionAccessController::class, 'destroy'])
    ->whereUuid(['production', 'access'])
    ->scopeBindings()
    ->middleware([
        'auth:auth0-api',
        'can:perform-producer-action',
    ]);

Route::post('/productions/{production}/songs', [SongController::class, 'store'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:create,'.Song::class,
    ]);

Route::get('/productions/{production}/songs', [SongController::class, 'index'])
    ->whereUuid('production')
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Song::class.',production',
    ]);

Route::get('/songs/{song}', [SongController::class, 'show'])
    ->whereUuid('song')
    ->middleware([
        'auth:auth0-api',
        'can:view,song',
    ]);

Route::put('/songs/{song}', [SongController::class, 'update'])
    ->whereUuid('song')
    ->middleware([
        'auth:auth0-api',
        'can:update,song',
    ]);

Route::delete('/songs/{song}', [SongController::class, 'destroy'])
    ->whereUuid('song')
    ->middleware([
        'auth:auth0-api',
        'can:delete,song',
    ]);

Route::post('/songs/{song}/versions', [VersionController::class, 'store'])
    ->whereUuid('song')
    ->middleware([
        'auth:auth0-api',
        'can:create,'.Version::class,
        'throttle:uploads',
    ]);

Route::get('/songs/{song}/versions', [VersionController::class, 'index'])
    ->whereUuid('song')
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Version::class.',song',
    ]);

Route::post('/versions/{version}/confirm', [VersionController::class, 'confirm'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:confirm,version',
    ]);

Route::post('/versions/{version}/review', [VersionReviewController::class, 'store'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:review,version',
    ]);

Route::get('/versions/{version}/playback-url', [VersionController::class, 'playbackUrl'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:play,version',
    ]);

// Quien puede escuchar la versión puede ver sus curvas: misma Policy que la reproducción.
Route::get('/versions/{version}/series', [VersionController::class, 'series'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:play,version',
    ]);

Route::get('/versions/{version}/comments', [CommentController::class, 'index'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Comment::class.',version',
    ]);

Route::post('/versions/{version}/comments', [CommentController::class, 'store'])
    ->whereUuid('version')
    ->middleware([
        'auth:auth0-api',
        'can:create,'.Comment::class.',version',
    ]);

Route::delete('/comments/{comment}', [CommentController::class, 'destroy'])
    ->whereUuid('comment')
    ->middleware([
        'auth:auth0-api',
        'can:delete,comment',
    ]);

Route::post('/invitations/{token}/accept', [InvitationController::class, 'accept'])
    ->where('token', '[A-Za-z0-9]{64}')
    ->middleware([
        'auth:auth0-api',
        'can:perform-artist-action',
    ]);

Route::get('/studio-sessions', [StudioSessionController::class, 'index'])
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.StudioSession::class,
    ]);

Route::post('/studio-sessions', [StudioSessionController::class, 'store'])
    ->middleware([
        'auth:auth0-api',
        'can:create,'.StudioSession::class,
    ]);

Route::put('/studio-sessions/{session}', [StudioSessionController::class, 'update'])
    ->whereUuid('session')
    ->middleware([
        'auth:auth0-api',
        'can:update,session',
    ]);

Route::post('/studio-sessions/{session}/cancel', [StudioSessionController::class, 'cancel'])
    ->whereUuid('session')
    ->middleware([
        'auth:auth0-api',
        'can:cancel,session',
    ]);

Route::post('/studio-sessions/{session}/confirm', [StudioSessionController::class, 'confirm'])
    ->whereUuid('session')
    ->middleware([
        'auth:auth0-api',
        'can:confirm,session',
    ]);

Route::post('/studio-sessions/{session}/reject', [StudioSessionController::class, 'reject'])
    ->whereUuid('session')
    ->middleware([
        'auth:auth0-api',
        'can:reject,session',
    ]);

Route::put('/studio-sessions/{session}/attendance', [StudioSessionController::class, 'attendance'])
    ->whereUuid('session')
    ->middleware([
        'auth:auth0-api',
        'can:respond,session',
    ]);

Route::get('/notifications', [NotificationController::class, 'index'])
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Notification::class,
    ]);

Route::post('/notifications/read-all', [NotificationController::class, 'readAll'])
    ->middleware([
        'auth:auth0-api',
        'can:viewAny,'.Notification::class,
    ]);

Route::post('/notifications/{notification}/read', [NotificationController::class, 'read'])
    ->whereUuid('notification')
    ->middleware([
        'auth:auth0-api',
        'can:markRead,notification',
    ]);
