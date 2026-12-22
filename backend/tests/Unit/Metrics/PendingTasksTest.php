<?php

declare(strict_types=1);

use App\Enums\ReviewDecision;
use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use App\Metrics\ExpiredInvitationFact;
use App\Metrics\LatestVersionFact;
use App\Metrics\PendingTasks;
use App\Metrics\ProductionFact;
use App\Metrics\SessionFact;
use App\Metrics\SongFact;
use App\Metrics\StudioFacts;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-107 — Por hacer (U1-U3)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-107.md §3.2 y §4. Sin base de datos. «Ahora» es
| el lunes 14 de diciembre de 2026 a las 10:42 en Guayaquil.
|
*/

const AHORA_DE_PENDIENTES = '2026-12-14T15:42:00Z';

function produccionPendiente(string $id, string $vence, int $total = 5, int $aprobadas = 0, ?string $primera = null): ProductionFact
{
    return new ProductionFact(
        productionId: $id,
        productionName: 'Neón',
        artistId: 'artist-pumas',
        artistName: 'Los Pumas',
        dueDate: $vence,
        finishedOn: null,
        songsTotal: $total,
        songsApprovedNow: $aprobadas,
        isOverdueNow: ProductionFact::isOverdue($vence, '2026-12-14', $total, $aprobadas),
        firstVerifiedOn: $primera,
    );
}

/** Canción cuya última versión se verificó en `$verificada` y, si hay `$decision`, se decidió en `$decidida`. */
function cancionPendiente(string $id, ?string $verificada, ?ReviewDecision $decision = null, ?string $decidida = null): SongFact
{
    return new SongFact(
        songId: $id,
        songName: 'Faro',
        productionId: 'prod-neon',
        productionName: 'Neón',
        artistId: 'artist-pumas',
        artistName: 'Los Pumas',
        firstApprovedAt: null,
        changesBeforeApproval: 0,
        latest: $verificada === null ? null : new LatestVersionFact(
            versionNumber: 3,
            verifiedAt: CarbonImmutable::parse($verificada),
            decision: $decision,
            decidedAt: $decidida === null ? null : CarbonImmutable::parse($decidida),
        ),
    );
}

function solicitudHecha(string $id, string $inicio): SessionFact
{
    $empieza = CarbonImmutable::parse($inicio);

    return new SessionFact(
        sessionId: $id,
        productionId: 'prod-luz',
        productionName: 'Luz',
        artistId: 'artist-duo',
        artistName: 'Dúo Sal',
        startsAt: $empieza,
        endsAt: $empieza->addHours(2),
        status: SessionStatus::Solicitada,
        attendance: SessionAttendance::Asistira,
    );
}

function invitacionVencida(string $id, string $vencio): ExpiredInvitationFact
{
    return new ExpiredInvitationFact(
        artistId: $id,
        artistName: 'Marco Ríos',
        productionId: 'prod-toma',
        productionName: 'Primera toma',
        expiredAt: CarbonImmutable::parse($vencio),
    );
}

/**
 * @param  list<ProductionFact>  $producciones
 * @param  list<SongFact>  $canciones
 * @param  list<SessionFact>  $solicitudes
 * @param  list<ExpiredInvitationFact>  $invitaciones
 * @return list<array<string, mixed>>
 */
function pendientesDe(array $producciones = [], array $canciones = [], array $solicitudes = [], array $invitaciones = []): array
{
    return PendingTasks::build(
        new StudioFacts(songs: $canciones, productions: $producciones, responses: [], verifiedVersions: []),
        $solicitudes,
        $invitaciones,
        CarbonImmutable::parse(AHORA_DE_PENDIENTES),
    );
}

/** El id de lo que hay que atender: la canción, la sesión, la producción o el artista. */
function idDelPendiente(array $pendiente): string
{
    return $pendiente['type'] === 'invitation_expired'
        ? $pendiente['artist']['id']
        : $pendiente['song']['id'] ?? $pendiente['session']['id'] ?? $pendiente['production']['id'];
}

/*
| U1 — Orden
*/

it('ordena por tipo y, dentro, del más antiguo al más nuevo', function (): void {
    // Todo al revés del orden esperado, y con ids que contradicen las fechas.
    $pendientes = pendientesDe(
        producciones: [
            produccionPendiente('prod-a', '2026-12-16', 5, 3, '2026-11-23'),
            produccionPendiente('prod-b', '2026-12-12'),
        ],
        canciones: [
            cancionPendiente('song-a', '2026-12-09T15:00:00Z', ReviewDecision::CambiosPedidos, '2026-12-13T15:00:00Z'),
            // Verificada antes que la anterior y decidida antes: manda la decisión.
            cancionPendiente('song-b', '2026-12-10T15:00:00Z', ReviewDecision::CambiosPedidos, '2026-12-12T15:00:00Z'),
            cancionPendiente('song-c', '2026-12-10T15:00:00Z'),
            cancionPendiente('song-d', '2026-12-08T15:00:00Z'),
        ],
        solicitudes: [
            solicitudHecha('session-a', '2026-12-17T20:00:00Z'),
            solicitudHecha('session-b', '2026-12-15T00:00:00Z'),
        ],
        invitaciones: [
            invitacionVencida('artist-a', '2026-12-13T15:00:00Z'),
            invitacionVencida('artist-b', '2026-12-11T15:00:00Z'),
        ],
    );

    expect(array_map(fn (array $p): array => [$p['type'], idDelPendiente($p)], $pendientes))->toBe([
        ['delivery', 'prod-b'],
        ['delivery', 'prod-a'],
        ['review_overdue', 'song-d'],
        ['review_overdue', 'song-c'],
        ['changes_requested', 'song-b'],
        ['changes_requested', 'song-a'],
        ['session_request', 'session-b'],
        ['session_request', 'session-a'],
        ['invitation_expired', 'artist-b'],
        ['invitation_expired', 'artist-a'],
    ]);
});

it('desempata por id', function (): void {
    $pendientes = pendientesDe(
        canciones: [
            cancionPendiente('song-2', '2026-12-08T15:00:00Z'),
            cancionPendiente('song-1', '2026-12-08T15:00:00Z'),
            cancionPendiente('song-4', '2026-12-08T15:00:00Z', ReviewDecision::CambiosPedidos, '2026-12-09T15:00:00Z'),
            cancionPendiente('song-3', '2026-12-08T15:00:00Z', ReviewDecision::CambiosPedidos, '2026-12-09T15:00:00Z'),
        ],
        solicitudes: [solicitudHecha('session-2', '2026-12-17T20:00:00Z'), solicitudHecha('session-1', '2026-12-17T20:00:00Z')],
        invitaciones: [invitacionVencida('artist-2', '2026-12-11T15:00:00Z'), invitacionVencida('artist-1', '2026-12-11T15:00:00Z')],
    );

    expect(array_map(idDelPendiente(...), $pendientes))
        ->toBe(['song-1', 'song-2', 'song-3', 'song-4', 'session-1', 'session-2', 'artist-1', 'artist-2']);
});

/*
| U2 — Condiciones
*/

it('avisa solo de las entregas vencidas o que no llegan', function (string $vence, int $total, int $aprobadas, ?string $primera, ?string $estado): void {
    $pendientes = pendientesDe(producciones: [produccionPendiente('prod-a', $vence, $total, $aprobadas, $primera)]);

    expect(array_column($pendientes, 'state'))->toBe($estado === null ? [] : [$estado]);
})->with([
    'vencida' => ['2026-12-13', 5, 0, null, 'overdue'],
    'no llega' => ['2026-12-16', 5, 3, '2026-11-23', 'late'],
    'justo' => ['2026-12-21', 7, 6, '2026-11-02', null],
    'a tiempo' => ['2026-12-24', 7, 6, '2026-11-02', null],
    'sin datos' => ['2026-12-16', 5, 0, null, null],
    'terminada' => ['2026-12-13', 2, 2, '2026-11-02', null],
]);

it('avisa de una revisión pasadas las 72 horas', function (?string $verificada, ?ReviewDecision $decision, array $tipos): void {
    $decidida = $decision === null ? null : '2026-12-12T15:00:00Z';

    expect(array_column(pendientesDe(canciones: [cancionPendiente('song-a', $verificada, $decision, $decidida)]), 'type'))->toBe($tipos);
})->with([
    '72 horas justas' => ['2026-12-11T15:42:00Z', null, []],
    '72 horas y un segundo' => ['2026-12-11T15:41:59Z', null, ['review_overdue']],
    'aprobada' => ['2026-12-01T15:00:00Z', ReviewDecision::Aprobada, []],
    'con cambios pedidos' => ['2026-12-01T15:00:00Z', ReviewDecision::CambiosPedidos, ['changes_requested']],
    'sin versiones' => [null, null, []],
]);

/*
| U3 — Campos de cada tipo
*/

it('da los campos de cada tipo', function (): void {
    $pendientes = pendientesDe(
        [produccionPendiente('prod-a', '2026-12-16', 5, 3, '2026-11-23')],
        [
            cancionPendiente('song-a', '2026-12-10T15:00:00Z'),
            cancionPendiente('song-b', '2026-12-10T15:00:00Z', ReviewDecision::CambiosPedidos, '2026-12-12T15:00:00Z'),
        ],
        [solicitudHecha('session-a', '2026-12-15T00:00:00Z')],
        [invitacionVencida('artist-a', '2026-12-11T15:00:00Z')],
    );

    $pumas = ['id' => 'artist-pumas', 'name' => 'Los Pumas'];

    expect($pendientes)->toEqual([
        [
            'type' => 'delivery',
            'production' => ['id' => 'prod-a', 'name' => 'Neón'],
            'artist' => $pumas,
            'state' => 'late',
            'due_date' => '2026-12-16',
            'estimated_finish' => '2026-12-28',
            'songs_total' => 5,
            'songs_pending' => 2,
        ],
        [
            'type' => 'review_overdue',
            'production' => ['id' => 'prod-neon', 'name' => 'Neón'],
            'artist' => $pumas,
            'song' => ['id' => 'song-a', 'name' => 'Faro'],
            'version_number' => 3,
            'waiting_since' => '2026-12-10T15:00:00+00:00',
        ],
        [
            'type' => 'changes_requested',
            'production' => ['id' => 'prod-neon', 'name' => 'Neón'],
            'artist' => $pumas,
            'song' => ['id' => 'song-b', 'name' => 'Faro'],
            'version_number' => 3,
            'decided_at' => '2026-12-12T15:00:00+00:00',
        ],
        [
            'type' => 'session_request',
            'production' => ['id' => 'prod-luz', 'name' => 'Luz'],
            'artist' => ['id' => 'artist-duo', 'name' => 'Dúo Sal'],
            'session' => ['id' => 'session-a', 'starts_at' => '2026-12-15T00:00:00+00:00', 'ends_at' => '2026-12-15T02:00:00+00:00'],
        ],
        [
            'type' => 'invitation_expired',
            'production' => ['id' => 'prod-toma', 'name' => 'Primera toma'],
            'artist' => ['id' => 'artist-a', 'name' => 'Marco Ríos'],
            'expired_at' => '2026-12-11T15:00:00+00:00',
        ],
    ]);
});
