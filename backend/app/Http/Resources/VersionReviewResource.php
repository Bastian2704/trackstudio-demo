<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\VersionReview;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property VersionReview $resource */
final class VersionReviewResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->resource->id,
            'version_id' => $this->resource->version_id,
            'decision' => $this->resource->decision->value,
            'body' => $this->resource->body,
            'created_at' => $this->resource->created_at?->toIso8601String(),
        ];
    }
}
