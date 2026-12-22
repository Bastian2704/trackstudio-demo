<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/deliveries.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardDeliveriesResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'counts' => $this->resource['counts'],
            'productions' => $this->resource['productions'],
            'undated' => $this->resource['undated'],
            'rules' => $this->resource['rules'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
