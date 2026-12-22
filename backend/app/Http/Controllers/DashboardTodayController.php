<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\ShowDashboardMetricsRequest;
use App\Http\Resources\DashboardTodayResource;
use App\Services\DashboardMetricsService;

final class DashboardTodayController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(ShowDashboardMetricsRequest $request): DashboardTodayResource
    {
        return new DashboardTodayResource($this->metrics->today($request->periodType()));
    }
}
