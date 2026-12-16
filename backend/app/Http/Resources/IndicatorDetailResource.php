<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Metrics\Indicator;
use App\Metrics\IndicatorResult;
use App\Metrics\Period;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/indicators/{indicator}: los mismos números
 * que el KPI más la lista completa de lo que más pesó.
 *
 * @property array{indicator: Indicator, period: Period, result: IndicatorResult} $resource
 */
final class IndicatorDetailResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        ['indicator' => $indicator, 'period' => $period, 'result' => $result] = $this->resource;

        return [
            'id' => $indicator->id(),
            'higher_is_better' => $indicator->higherIsBetter(),
            'period' => $period->toArray(),
            'previous_period' => $period->previous()->toArray(),
            'value' => $result->value,
            'previous' => $result->previous,
            'variation' => $result->variation,
            'hits' => $result->hits,
            'previous_hits' => $result->previousHits,
            'inputs' => $result->inputs,
            'previous_inputs' => $result->previousInputs,
            'contributors' => $result->contributors,
        ];
    }
}
