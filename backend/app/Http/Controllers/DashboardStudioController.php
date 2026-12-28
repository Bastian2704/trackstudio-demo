<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\DashboardStudioResource;
use App\Services\DashboardMetricsService;

final class DashboardStudioController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(): DashboardStudioResource
    {
        return new DashboardStudioResource($this->metrics->studio());
    }
}
