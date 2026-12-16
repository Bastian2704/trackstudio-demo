<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\PeriodType;
use App\Metrics\Indicator;
use App\Metrics\IndicatorResult;
use App\Metrics\Indicators;
use App\Metrics\Period;
use App\Metrics\ProductionFact;
use App\Metrics\ResponseFact;
use App\Metrics\StudioFacts;
use App\Metrics\StudioFactsReader;
use App\Metrics\VerifiedVersionFact;
use App\Metrics\WrittenSummary;
use Carbon\CarbonImmutable;

/**
 * KPIs del dashboard y el detalle de cada uno. «Ahora» se toma una sola vez
 * por petición para que todos los cálculos vean el mismo día.
 */
final class DashboardMetricsService
{
    public function __construct(private StudioFactsReader $reader) {}

    /** @return array<string, mixed> */
    public function kpis(PeriodType $type): array
    {
        $now = CarbonImmutable::now();
        $period = Period::containing($type, $now);
        $facts = $this->reader->read($now);

        $indicators = array_map(function (Indicator $indicator) use ($period, $facts, $now): array {
            $result = $indicator->compute($period, $facts, $now);

            return [
                'id' => $indicator->id(),
                'higher_is_better' => $indicator->higherIsBetter(),
                'value' => $result->value,
                'previous' => $result->previous,
                'variation' => $result->variation,
                'hits' => $result->hits,
                'inputs' => $result->inputs,
                'trend' => $result->trend,
            ];
        }, Indicators::all());

        return [
            'period' => $period->toArray(),
            'previous_period' => $period->previous()->toArray(),
            'indicators' => $indicators,
            'summary' => [...WrittenSummary::pick($indicators), 'urgent' => $this->urgent($facts)],
            'footer' => [
                'versions_verified' => count(array_filter(
                    $facts->verifiedVersions,
                    fn (VerifiedVersionFact $version): bool => $period->contains($version->verifiedAt),
                )),
                'responses' => count(array_filter(
                    $facts->responses,
                    fn (ResponseFact $response): bool => $period->contains($response->decidedAt),
                )),
                'generated_at' => $now->toIso8601String(),
            ],
        ];
    }

    /** @return array{indicator: Indicator, period: Period, result: IndicatorResult} */
    public function indicator(string $id, PeriodType $type): array
    {
        $now = CarbonImmutable::now();
        $period = Period::containing($type, $now);
        $indicator = Indicators::find($id);

        return [
            'indicator' => $indicator,
            'period' => $period,
            'result' => $indicator->compute($period, $this->reader->read($now), $now),
        ];
    }

    /**
     * La producción vencida más antigua, con lo que le falta hoy. No depende
     * del periodo: es el estado actual.
     *
     * @return array{id: string, name: string, due_date: string, songs_total: int, songs_pending: int}|null
     */
    private function urgent(StudioFacts $facts): ?array
    {
        $overdue = array_filter($facts->productions, fn (ProductionFact $production): bool => $production->isOverdueNow);
        if ($overdue === []) {
            return null;
        }

        usort($overdue, fn (ProductionFact $a, ProductionFact $b): int => [$a->dueDate, $a->productionName, $a->productionId]
            <=> [$b->dueDate, $b->productionName, $b->productionId]);
        $first = $overdue[0];

        return [
            'id' => $first->productionId,
            'name' => $first->productionName,
            'due_date' => (string) $first->dueDate,
            'songs_total' => $first->songsTotal,
            'songs_pending' => $first->songsTotal - $first->songsApprovedNow,
        ];
    }
}
