<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Version;
use App\Support\TechnicalCheck;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;

/**
 * @property Version $resource
 */
final class VersionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $analysis = $this->resource->analysis;
        $reviewStatus = $this->resource->reviewStatus();
        $review = $reviewStatus === null ? null : $this->resource->review;

        return [
            'id' => $this->resource->id,
            'song_id' => $this->resource->song_id,
            'version_number' => $this->resource->version_number,
            'label' => $this->resource->label,
            'description' => $this->resource->description,
            'change_category' => $this->resource->change_category?->value,
            'content_type' => $this->resource->content_type->value,
            'size_bytes' => $this->resource->size_bytes,
            'duration_ms' => $this->resource->duration_ms,
            'upload_status' => $this->resource->upload_status->value,
            'verified_at' => $this->resource->verified_at?->toIso8601String(),
            'created_at' => $this->resource->created_at?->toIso8601String(),
            'updated_at' => $this->resource->updated_at?->toIso8601String(),
            // Las series se guardan, pero solo las lee la comparación A/B.
            'analysis' => $analysis === null ? null : Arr::except($analysis, 'series'),
            'technical_check' => $analysis === null ? null : [
                'checks' => TechnicalCheck::evaluate($this->resource),
                'thresholds' => TechnicalCheck::THRESHOLDS,
            ],
            'review_status' => $reviewStatus,
            'review' => $review === null
                ? null
                : Arr::except((new VersionReviewResource($review))->resolve($request), ['id', 'version_id']),
        ];
    }
}
