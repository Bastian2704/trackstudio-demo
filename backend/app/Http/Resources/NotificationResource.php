<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Notification;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property Notification $resource */
final class NotificationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $notification = $this->resource;
        $comment = $notification->comment;
        $session = $notification->studioSession;

        return [
            'id' => $notification->id,
            'type' => $notification->type->value,
            'read_at' => $notification->read_at?->toIso8601String(),
            'created_at' => $notification->created_at?->toIso8601String(),
            'production' => [
                'id' => $notification->production->id,
                'name' => $notification->production->name,
            ],
            'comment' => $comment === null ? null : [
                'id' => $comment->id,
                'body' => $comment->body,
                'timestamp_ms' => $comment->timestamp_ms,
                'version_id' => $comment->version_id,
                'version_number' => $comment->version->version_number,
                'song_id' => $comment->version->song_id,
                'song_name' => $comment->version->song->name,
                // Null cuando comenta el productor: el frontend escribe «El productor».
                'author_name' => $comment->author->artist?->name,
            ],
            'session' => $session === null ? null : [
                'id' => $session->id,
                'starts_at' => $session->starts_at->toIso8601String(),
                'ends_at' => $session->ends_at->toIso8601String(),
                'status' => $session->status->value,
                'rejection_reason' => $session->rejection_reason,
            ],
        ];
    }
}
