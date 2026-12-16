<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\ShowDashboardMetricsRequest;
use App\Http\Resources\DashboardKpisResource;
use App\Services\DashboardMetricsService;

final class DashboardKpiController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(ShowDashboardMetricsRequest $request): DashboardKpisResource
    {
        return new DashboardKpisResource($this->metrics->kpis($request->periodType()));
    }
}
