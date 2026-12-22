<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\DeliveryState;
use App\Enums\PendingTaskType;
use App\Enums\ReviewDecision;
use Carbon\CarbonImmutable;

/**
 * Lo que el productor tiene por hacer hoy. Cada pendiente sale del estado
 * actual, así que desaparece solo al resolverse.
 */
final class PendingTasks
{
    /**
     * @param  list<SessionFact>  $requests  Solicitudes que aún no han empezado.
     * @param  list<ExpiredInvitationFact>  $expiredInvitations
     * @return list<array<string, mixed>>
     */
    public static function build(StudioFacts $facts, array $requests, array $expiredInvitations, CarbonImmutable $now): array
    {
        // Se concatenan en el orden de PendingTaskType.
        return [
            ...self::deliveries($facts->productions, $now),
            ...self::overdueReviews($facts->songs, $now),
            ...self::requestedChanges($facts->songs),
            ...self::sessionRequests($requests),
            ...self::expiredInvitations($expiredInvitations),
        ];
    }

    /**
     * @param  list<ProductionFact>  $productions
     * @return list<array<string, mixed>>
     */
    private static function deliveries(array $productions, CarbonImmutable $now): array
    {
        $today = $now->setTimezone(Period::TIMEZONE)->toDateString();
        $tasks = [];

        // Deliveries ya las devuelve ordenadas.
        foreach (Deliveries::build($productions, $today)['productions'] as $delivery) {
            if (! in_array($delivery['state'], [DeliveryState::Overdue->value, DeliveryState::Late->value], true)) {
                continue;
            }

            $tasks[] = [
                'type' => PendingTaskType::Delivery->value,
                'production' => ['id' => $delivery['id'], 'name' => $delivery['name']],
                'artist' => $delivery['artist'],
                'state' => $delivery['state'],
                'due_date' => $delivery['due_date'],
                'estimated_finish' => $delivery['forecast']['estimated_finish'],
                'songs_total' => $delivery['songs_total'],
                'songs_pending' => $delivery['songs_pending'],
            ];
        }

        return $tasks;
    }

    /**
     * @param  list<SongFact>  $songs
     * @return list<array<string, mixed>>
     */
    private static function overdueReviews(array $songs, CarbonImmutable $now): array
    {
        $overdue = array_filter($songs, fn (SongFact $song): bool => $song->latest?->isReviewOverdue($now) === true);
        usort($overdue, fn (SongFact $a, SongFact $b): int => [$a->latest?->verifiedAt, $a->songId]
            <=> [$b->latest?->verifiedAt, $b->songId]);

        return array_map(fn (SongFact $song): array => [
            ...self::songTask(PendingTaskType::ReviewOverdue, $song),
            'waiting_since' => $song->latest?->verifiedAt->toIso8601String(),
        ], $overdue);
    }

    /**
     * @param  list<SongFact>  $songs
     * @return list<array<string, mixed>>
     */
    private static function requestedChanges(array $songs): array
    {
        $requested = array_filter($songs, fn (SongFact $song): bool => $song->latest?->decision === ReviewDecision::CambiosPedidos);
        usort($requested, fn (SongFact $a, SongFact $b): int => [$a->latest?->decidedAt, $a->songId]
            <=> [$b->latest?->decidedAt, $b->songId]);

        return array_map(fn (SongFact $song): array => [
            ...self::songTask(PendingTaskType::ChangesRequested, $song),
            'decided_at' => $song->latest?->decidedAt?->toIso8601String(),
        ], $requested);
    }

    /** @return array<string, mixed> */
    private static function songTask(PendingTaskType $type, SongFact $song): array
    {
        return [
            'type' => $type->value,
            'production' => ['id' => $song->productionId, 'name' => $song->productionName],
            'artist' => ['id' => $song->artistId, 'name' => $song->artistName],
            'song' => ['id' => $song->songId, 'name' => $song->songName],
            'version_number' => $song->latest?->versionNumber,
        ];
    }

    /**
     * Primero la sesión más próxima, no la solicitud más antigua: la de hoy es la más urgente.
     *
     * @param  list<SessionFact>  $requests
     * @return list<array<string, mixed>>
     */
    private static function sessionRequests(array $requests): array
    {
        usort($requests, fn (SessionFact $a, SessionFact $b): int => [$a->startsAt, $a->sessionId] <=> [$b->startsAt, $b->sessionId]);

        return array_map(fn (SessionFact $session): array => [
            'type' => PendingTaskType::SessionRequest->value,
            'production' => ['id' => $session->productionId, 'name' => $session->productionName],
            'artist' => ['id' => $session->artistId, 'name' => $session->artistName],
            'session' => [
                'id' => $session->sessionId,
                'starts_at' => $session->startsAt->toIso8601String(),
                'ends_at' => $session->endsAt->toIso8601String(),
            ],
        ], $requests);
    }

    /**
     * @param  list<ExpiredInvitationFact>  $invitations
     * @return list<array<string, mixed>>
     */
    private static function expiredInvitations(array $invitations): array
    {
        usort($invitations, fn (ExpiredInvitationFact $a, ExpiredInvitationFact $b): int => [$a->expiredAt, $a->artistId]
            <=> [$b->expiredAt, $b->artistId]);

        return array_map(fn (ExpiredInvitationFact $invitation): array => [
            'type' => PendingTaskType::InvitationExpired->value,
            'production' => ['id' => $invitation->productionId, 'name' => $invitation->productionName],
            'artist' => ['id' => $invitation->artistId, 'name' => $invitation->artistName],
            'expired_at' => $invitation->expiredAt->toIso8601String(),
        ], $invitations);
    }
}
