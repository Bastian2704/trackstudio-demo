<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Resources\DashboardDeliveriesResource;
use App\Services\DashboardMetricsService;

final class DashboardDeliveriesController
{
    public function __construct(private DashboardMetricsService $metrics) {}

    public function __invoke(): DashboardDeliveriesResource
    {
        return new DashboardDeliveriesResource($this->metrics->deliveries());
    }
}
