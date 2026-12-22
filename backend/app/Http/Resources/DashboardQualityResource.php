<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/quality.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardQualityResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'period' => $this->resource['period'],
            'versions' => $this->resource['versions'],
            'technical_check' => $this->resource['technical_check'],
            'problems' => $this->resource['problems'],
            'thresholds' => $this->resource['thresholds'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
