<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\PeriodType;
use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use Carbon\CarbonImmutable;

/**
 * Cifras de las sesiones del estudio. Cada sesión pertenece al día en que
 * empieza, aunque acabe pasada la medianoche.
 */
final class SessionStats
{
    /** Semanas completas que entran en la media semanal. */
    public const AVERAGE_WEEKS = 4;

    private const MS_PER_HOUR = 3_600_000;

    /**
     * Solo `studio_hours` y `attendance` dependen del periodo; el resto parte de hoy.
     *
     * @param  list<SessionFact>  $sessions
     * @return array{today: list<array<string, mixed>>, this_week: int, pending_requests: int, weekly_average: float, studio_hours: float, attendance: array<string, int>}
     */
    public static function build(array $sessions, Period $period, CarbonImmutable $now): array
    {
        $confirmed = array_values(array_filter($sessions, fn (SessionFact $session): bool => $session->status === SessionStatus::Confirmada));
        // Una solicitud cuya hora ya pasó no se puede atender: no sale ni en la agenda ni en la cuenta.
        $requests = array_values(array_filter($sessions, fn (SessionFact $session): bool => $session->status === SessionStatus::Solicitada
            && $session->startsAt->gt($now)));

        $week = Period::containing(PeriodType::Week, $now);
        $lastWeeks = $week->previous()->lastN(self::AVERAGE_WEEKS);
        $inLastWeeks = array_sum(array_map(fn (Period $past): int => count(self::within($confirmed, $past)), $lastWeeks));

        $attendance = array_fill_keys(array_column(SessionAttendance::cases(), 'value'), 0);
        $milliseconds = 0;
        foreach (self::within($confirmed, $period) as $session) {
            $attendance[$session->attendance->value]++;
            $milliseconds += $session->startsAt->diffInMilliseconds($session->endsAt, true);
        }

        return [
            'today' => self::agenda([...$confirmed, ...$requests], $now),
            'this_week' => count(self::within($confirmed, $week)),
            'pending_requests' => count($requests),
            // Límite: un estudio con menos de cuatro semanas de uso ve una media baja.
            'weekly_average' => round($inLastWeeks / self::AVERAGE_WEEKS, 1),
            'studio_hours' => round($milliseconds / self::MS_PER_HOUR, 1),
            'attendance' => $attendance,
        ];
    }

    /**
     * @param  list<SessionFact>  $sessions
     * @return list<SessionFact>
     */
    private static function within(array $sessions, Period $period): array
    {
        return array_values(array_filter($sessions, fn (SessionFact $session): bool => $period->contains($session->startsAt)));
    }

    /**
     * @param  list<SessionFact>  $sessions
     * @return list<array<string, mixed>>
     */
    private static function agenda(array $sessions, CarbonImmutable $now): array
    {
        $today = $now->setTimezone(Period::TIMEZONE)->toDateString();
        $agenda = array_filter($sessions, fn (SessionFact $session): bool => $session->startsAt->setTimezone(Period::TIMEZONE)->toDateString() === $today);
        usort($agenda, fn (SessionFact $a, SessionFact $b): int => [$a->startsAt, $a->sessionId] <=> [$b->startsAt, $b->sessionId]);

        return array_map(fn (SessionFact $session): array => [
            'id' => $session->sessionId,
            'production' => ['id' => $session->productionId, 'name' => $session->productionName],
            'artist' => ['id' => $session->artistId, 'name' => $session->artistName],
            'starts_at' => $session->startsAt->toIso8601String(),
            'ends_at' => $session->endsAt->toIso8601String(),
            'status' => $session->status->value,
            'artist_attendance' => $session->attendance->value,
        ], $agenda);
    }
}
