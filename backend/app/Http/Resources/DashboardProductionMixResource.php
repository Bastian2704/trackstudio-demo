<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/production-mix.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardProductionMixResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'period' => $this->resource['period'],
            'formats' => $this->resource['formats'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
