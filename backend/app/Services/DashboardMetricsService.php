<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\DeliveryState;
use App\Enums\PeriodType;
use App\Metrics\Deliveries;
use App\Metrics\DeliveryForecast;
use App\Metrics\Indicator;
use App\Metrics\IndicatorResult;
use App\Metrics\Indicators;
use App\Metrics\PendingTasks;
use App\Metrics\Period;
use App\Metrics\ProductionMix;
use App\Metrics\QualityFactsReader;
use App\Metrics\QualityStats;
use App\Metrics\ResponseFact;
use App\Metrics\SessionFactsReader;
use App\Metrics\SessionStats;
use App\Metrics\StorageStats;
use App\Metrics\StudioFacts;
use App\Metrics\StudioFactsReader;
use App\Metrics\StudioStateReader;
use App\Metrics\VerifiedVersionFact;
use App\Metrics\WaitingTimes;
use App\Metrics\WrittenSummary;
use App\Support\TechnicalCheck;
use Carbon\CarbonImmutable;

/**
 * KPIs del dashboard, el detalle de cada uno, las entregas, los pendientes de hoy, las sesiones,
 * la calidad, los formatos y el estado del estudio. «Ahora» se toma una sola vez por petición para que todos los cálculos vean el mismo día.
 */
final class DashboardMetricsService
{
    /** Meses que resume «Qué produces», con el actual incluido. */
    private const MIX_MONTHS = 6;

    public function __construct(
        private StudioFactsReader $reader,
        private SessionFactsReader $sessions,
        private QualityFactsReader $quality,
        private StudioStateReader $studio,
    ) {}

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
            'summary' => [...WrittenSummary::pick($indicators), 'urgent' => $this->urgent($facts, $now)],
            'footer' => [
                'versions_verified' => count(array_filter(
                    $facts->verifiedVersions,
                    fn (VerifiedVersionFact $version): bool => $period->contains($version->verifiedAt),
                )),
                'responses' => count(array_filter(
                    $facts->responses,
                    fn (ResponseFact $response): bool => $period->contains($response->decidedAt),
                )),
                'sessions' => $this->sessions->countConfirmed($period),
                'comments' => $this->quality->countComments($period),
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

    /** @return array<string, mixed> */
    public function deliveries(): array
    {
        $now = CarbonImmutable::now();

        return [
            ...Deliveries::build($this->reader->read($now)->productions, $this->studioDate($now)),
            'rules' => [
                'min_approvals' => DeliveryForecast::MIN_APPROVALS,
                'min_days' => DeliveryForecast::MIN_DAYS,
                'tight_days' => DeliveryForecast::TIGHT_DAYS,
            ],
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /**
     * El periodo solo cambia las esperas: los pendientes son el estado de hoy.
     *
     * @return array<string, mixed>
     */
    public function today(PeriodType $type): array
    {
        $now = CarbonImmutable::now();
        $period = Period::containing($type, $now);
        $facts = $this->reader->read($now);

        return [
            'period' => $period->toArray(),
            'pending' => PendingTasks::build(
                $facts,
                $this->sessions->futureRequests($now),
                $this->reader->expiredInvitations($now),
                $now,
            ),
            'waiting' => WaitingTimes::compute($period, $facts),
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function sessions(PeriodType $type): array
    {
        $now = CarbonImmutable::now();
        $period = Period::containing($type, $now);

        return [
            'period' => $period->toArray(),
            ...SessionStats::build($this->sessions->forStats($period, $now), $period, $now),
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function quality(PeriodType $type): array
    {
        $now = CarbonImmutable::now();
        $period = Period::containing($type, $now);

        return [
            'period' => $period->toArray(),
            ...QualityStats::build($this->quality->verifiedIn($period)),
            // Viajan con la respuesta para que el cliente no guarde una copia.
            'thresholds' => TechnicalCheck::THRESHOLDS,
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function productionMix(): array
    {
        $now = CarbonImmutable::now();
        $months = Period::containing(PeriodType::Month, $now)->lastN(self::MIX_MONTHS);
        $first = $months[0];
        $last = $months[self::MIX_MONTHS - 1];

        return [
            'period' => ['start' => $first->start->toDateString(), 'end' => $last->end->toDateString()],
            'formats' => ProductionMix::build($this->reader->read($now), $first, $last),
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    public function studio(): array
    {
        $now = CarbonImmutable::now();

        return [
            'storage' => ['quota_bytes' => StorageStats::QUOTA_BYTES, ...$this->studio->storage($now)],
            'top' => StorageStats::top($this->studio->usageByProduction()),
            'artists' => $this->studio->artists($now),
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /**
     * La primera entrega vencida o, si no hay, la primera que no llega. No
     * depende del periodo: es el estado actual.
     *
     * @return array{id: string, name: string, due_date: string, songs_total: int, songs_pending: int, state: string, estimated_finish: ?string}|null
     */
    private function urgent(StudioFacts $facts, CarbonImmutable $now): ?array
    {
        // La lista ya viene ordenada: primero las vencidas y después las que no llegan.
        $first = Deliveries::build($facts->productions, $this->studioDate($now))['productions'][0] ?? null;
        if ($first === null || ! in_array($first['state'], [DeliveryState::Overdue->value, DeliveryState::Late->value], true)) {
            return null;
        }

        return [
            'id' => $first['id'],
            'name' => $first['name'],
            'due_date' => $first['due_date'],
            'songs_total' => $first['songs_total'],
            'songs_pending' => $first['songs_pending'],
            'state' => $first['state'],
            'estimated_finish' => $first['forecast']['estimated_finish'],
        ];
    }

    private function studioDate(CarbonImmutable $now): string
    {
        return $now->setTimezone(Period::TIMEZONE)->toDateString();
    }
}
