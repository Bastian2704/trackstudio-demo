<?php

declare(strict_types=1);

namespace App\Metrics;

use Carbon\CarbonImmutable;

/**
 * Producciones del periodo cuya fecha de entrega ya llegó, y cuántas
 * terminaron a más tardar ese día.
 */
final class OnTimeDeliveries extends PeriodIndicator
{
    public function id(): string
    {
        return 'on_time_deliveries';
    }

    public function higherIsBetter(): bool
    {
        return true;
    }

    protected function precision(): int
    {
        return 0;
    }

    protected function measure(Period $period, StudioFacts $facts, CarbonImmutable $now): array
    {
        $today = $now->setTimezone(Period::TIMEZONE)->toDateString();
        $hits = 0;
        $inputs = 0;
        $late = [];

        foreach ($facts->productions as $production) {
            $due = $production->dueDate;
            // Las que vencen más adelante no cuentan aunque estén terminadas: subirían el porcentaje antes de tiempo.
            if ($due === null || ! $period->containsDate($due) || $due > $today) {
                continue;
            }

            // La de hoy sin terminar aún puede llegar a tiempo.
            if ($due === $today && $production->finishedOn === null) {
                continue;
            }

            $inputs++;
            if ($production->finishedOn !== null && $production->finishedOn <= $due) {
                $hits++;

                continue;
            }

            $late[] = [
                'production' => ['id' => $production->productionId, 'name' => $production->productionName],
                'artist' => ['id' => $production->artistId, 'name' => $production->artistName],
                'due_date' => $due,
                'finished_on' => $production->finishedOn,
                'days_late' => (int) CarbonImmutable::parse($due)->diffInDays(CarbonImmutable::parse($production->finishedOn ?? $today)),
            ];
        }

        usort($late, fn (array $a, array $b): int => [$b['days_late'], $a['due_date'], $a['production']['name'], $a['production']['id']]
            <=> [$a['days_late'], $b['due_date'], $b['production']['name'], $b['production']['id']]);

        return ['value' => $this->percentage($hits, $inputs), 'hits' => $hits, 'inputs' => $inputs, 'contributors' => $late];
    }
}
