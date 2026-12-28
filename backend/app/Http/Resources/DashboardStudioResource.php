<?php

declare(strict_types=1);

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Salida de GET /api/v1/dashboard/studio.
 *
 * @property array<string, mixed> $resource
 */
final class DashboardStudioResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'storage' => $this->resource['storage'],
            'top' => $this->resource['top'],
            'artists' => $this->resource['artists'],
            'generated_at' => $this->resource['generated_at'],
        ];
    }
}
