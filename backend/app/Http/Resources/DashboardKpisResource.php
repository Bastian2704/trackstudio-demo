<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/kpis. El servicio ya da los datos con su
 * forma final; aquí se fija qué claves salen.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardKpisResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'period' => $this->resource['period'],
            'previous_period' => $this->resource['previous_period'],
            'indicators' => $this->resource['indicators'],
            'summary' => $this->resource['summary'],
            'footer' => $this->resource['footer'],
        ];
    }
}
