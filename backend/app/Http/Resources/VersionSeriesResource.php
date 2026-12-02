<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Version;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Series del análisis de una versión. Las series llegan ya
 * resueltas por VersionService::analysisSeries, que es quien aplica la regla
 * del 404; aquí solo se da forma a la respuesta.
 *
 * @property Version $resource
 */
final class VersionSeriesResource extends JsonResource
{
    /** @param  array<string, list<float|null>>|null  $series */
    public function __construct(Version $resource, private ?array $series)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'version_id' => $this->resource->id,
            // Va con las series para que el frontend dibuje el eje sin cruzarlo con el historial.
            'duration_ms' => $this->resource->duration_ms,
            'series' => $this->series,
        ];
    }
}
