<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\ShowDashboardMetricsRequest;
use App\Http\Resources\IndicatorDetailResource;
use App\Services\DashboardMetricsService;

final class DashboardIndicatorController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(ShowDashboardMetricsRequest $request, string $indicator): IndicatorDetailResource
    {
        return new IndicatorDetailResource($this->metrics->indicator($indicator, $request->periodType()));
    }
}
