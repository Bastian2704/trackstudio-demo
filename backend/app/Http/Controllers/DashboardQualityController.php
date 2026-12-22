<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\ShowDashboardMetricsRequest;
use App\Http\Resources\DashboardQualityResource;
use App\Services\DashboardMetricsService;

final class DashboardQualityController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(ShowDashboardMetricsRequest $request): DashboardQualityResource
    {
        return new DashboardQualityResource($this->metrics->quality($request->periodType()));
    }
}
