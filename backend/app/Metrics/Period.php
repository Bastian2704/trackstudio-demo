<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\PeriodType;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Mes natural o semana de lunes a domingo, en fechas del estudio. El periodo
 * en curso llega hasta su último día aunque no haya terminado.
 */
final readonly class Period
{
    /** Zona del estudio: decide a qué día pertenece cada instante. */
    public const TIMEZONE = 'America/Guayaquil';

    private string $from;

    private string $to;

    private function __construct(
        public PeriodType $type,
        public CarbonImmutable $start,
        public CarbonImmutable $end,
    ) {
        $this->from = $start->toDateString();
        $this->to = $end->toDateString();
    }

    public static function containing(PeriodType $type, CarbonInterface $instant): self
    {
        $day = CarbonImmutable::instance($instant)->setTimezone(self::TIMEZONE)->startOfDay();

        return self::startingAt(
            $type,
            $type === PeriodType::Month ? $day->startOfMonth() : $day->startOfWeek(CarbonInterface::MONDAY),
        );
    }

    public function previous(): self
    {
        return self::startingAt(
            $this->type,
            $this->type === PeriodType::Month ? $this->start->subMonthNoOverflow() : $this->start->subWeek(),
        );
    }

    /** @return list<self> Los `$n` periodos que acaban en este, del más antiguo al actual. */
    public function lastN(int $n): array
    {
        $periods = [$this];

        while (count($periods) < $n) {
            array_unshift($periods, $periods[0]->previous());
        }

        return $periods;
    }

    public function contains(CarbonInterface $instant): bool
    {
        return $this->containsDate(CarbonImmutable::instance($instant)->setTimezone(self::TIMEZONE)->toDateString());
    }

    /** `$date` en `Y-m-d`: la comparación de cadenas equivale a la de fechas. */
    public function containsDate(string $date): bool
    {
        return $date >= $this->from && $date <= $this->to;
    }

    /** @return array{type: string, start: string, end: string} */
    public function toArray(): array
    {
        return ['type' => $this->type->value, 'start' => $this->from, 'end' => $this->to];
    }

    private static function startingAt(PeriodType $type, CarbonImmutable $start): self
    {
        $end = $type === PeriodType::Month ? $start->endOfMonth()->startOfDay() : $start->addDays(6);

        return new self($type, $start, $end);
    }
}
