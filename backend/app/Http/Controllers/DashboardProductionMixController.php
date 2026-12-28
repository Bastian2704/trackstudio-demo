<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\DashboardProductionMixResource;
use App\Services\DashboardMetricsService;

final class DashboardProductionMixController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(): DashboardProductionMixResource
    {
        return new DashboardProductionMixResource($this->metrics->productionMix());
    }
}
