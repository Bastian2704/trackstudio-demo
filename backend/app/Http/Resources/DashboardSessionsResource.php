<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/sessions.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardSessionsResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'period' => $this->resource['period'],
            'today' => $this->resource['today'],
            'this_week' => $this->resource['this_week'],
            'pending_requests' => $this->resource['pending_requests'],
            'weekly_average' => $this->resource['weekly_average'],
            'studio_hours' => $this->resource['studio_hours'],
            'attendance' => $this->resource['attendance'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
