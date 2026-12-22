<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\DeliveryState;
use Carbon\CarbonImmutable;

/**
 * Cuándo acabaría una producción sin terminar si sigue al ritmo que lleva.
 * Límite: el ritmo es lineal desde la primera versión, así que una pausa larga lo baja.
 */
final readonly class DeliveryForecast
{
    public const MIN_APPROVALS = 2;

    public const MIN_DAYS = 7;

    public const TIGHT_DAYS = 2;

    private function __construct(
        public DeliveryState $state,
        public ?int $daysElapsed,
        public ?float $pacePerWeek,
        public ?string $estimatedFinish,
        public ?int $daysFromDue,
    ) {}

    /** Las fechas van en `Y-m-d`. */
    public static function compute(
        string $dueDate,
        string $today,
        int $songsTotal,
        int $songsApproved,
        ?string $firstVerifiedOn,
    ): self {
        $overdue = ProductionFact::isOverdue($dueDate, $today, $songsTotal, $songsApproved);
        $daysElapsed = $firstVerifiedOn === null ? null : self::daysBetween($firstVerifiedOn, $today);

        // Con 2 canciones, la segunda aprobación ya termina la producción: solo se puede medir con la primera.
        $minApprovals = $songsTotal === 2 ? 1 : self::MIN_APPROVALS;

        if ($daysElapsed === null || $daysElapsed < self::MIN_DAYS || $songsApproved < $minApprovals) {
            return new self($overdue ? DeliveryState::Overdue : DeliveryState::InsufficientData, $daysElapsed, null, null, null);
        }

        // División entera hacia arriba, sobre los conteos: el ritmo redondeado desviaría la fecha.
        $daysLeft = intdiv(($songsTotal - $songsApproved) * $daysElapsed + $songsApproved - 1, $songsApproved);
        $estimatedFinish = CarbonImmutable::parse($today)->addDays($daysLeft)->toDateString();
        $daysFromDue = self::daysBetween($dueDate, $estimatedFinish);

        return new self(
            state: match (true) {
                $overdue => DeliveryState::Overdue,
                $daysFromDue > 0 => DeliveryState::Late,
                $daysFromDue >= -self::TIGHT_DAYS => DeliveryState::Tight,
                default => DeliveryState::OnTime,
            },
            daysElapsed: $daysElapsed,
            pacePerWeek: round($songsApproved * 7 / $daysElapsed, 1),
            estimatedFinish: $estimatedFinish,
            daysFromDue: $daysFromDue,
        );
    }

    private static function daysBetween(string $from, string $to): int
    {
        return (int) CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to));
    }
}
