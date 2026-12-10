<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\Role;
use App\Models\StudioSession;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property StudioSession $resource */
final class StudioSessionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $session = $this->resource;
        $artista = $session->creator->artist;
        $artistaDeLaProduccion = $session->production->artist;

        return [
            'id' => $session->id,
            'production_id' => $session->production_id,
            'production' => [
                'id' => $session->production->id,
                'name' => $session->production->name,
                'artist' => [
                    'id' => $artistaDeLaProduccion->id,
                    'name' => $artistaDeLaProduccion->name,
                ],
            ],
            'starts_at' => $session->starts_at->toIso8601String(),
            'ends_at' => $session->ends_at->toIso8601String(),
            'status' => $session->status->value,
            'notes' => $session->notes,
            'created_by' => $session->created_by,
            'creator' => [
                'role' => $artista === null ? Role::Productor->value : Role::Artista->value,
                'name' => $artista?->name,
            ],
            'cancelled_at' => $session->cancelled_at?->toIso8601String(),
            'rejected_at' => $session->rejected_at?->toIso8601String(),
            'rejection_reason' => $session->rejection_reason,
            'artist_attendance' => $session->artist_attendance->value,
            'created_at' => $session->created_at?->toIso8601String(),
            'updated_at' => $session->updated_at?->toIso8601String(),
        ];
    }
}
