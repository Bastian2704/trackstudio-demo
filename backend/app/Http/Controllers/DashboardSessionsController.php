<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\ShowDashboardMetricsRequest;
use App\Http\Resources\DashboardSessionsResource;
use App\Services\DashboardMetricsService;

final class DashboardSessionsController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(ShowDashboardMetricsRequest $request): DashboardSessionsResource
    {
        return new DashboardSessionsResource($this->metrics->sessions($request->periodType()));
    }
}
