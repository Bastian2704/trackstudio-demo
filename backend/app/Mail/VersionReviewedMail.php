<?php

declare(strict_types=1);

namespace App\Mail;

use App\Enums\ReviewDecision;
use App\Models\VersionReview;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Aviso al productor que el artista aprobó o pidió cambios */
final class VersionReviewedMail extends Mailable
{
    public function __construct(public readonly VersionReview $review) {}

    public function envelope(): Envelope
    {
        $version = $this->review->version;
        $song = $version->song->name;

        return new Envelope(subject: $this->isApproval()
            ? "{$song}: versión {$version->version_number} aprobada"
            : "{$song}: piden cambios en la versión {$version->version_number}");
    }

    public function content(): Content
    {
        $version = $this->review->version;
        $song = $version->song;

        return new Content(
            markdown: 'mail.version-reviewed',
            with: [
                'title' => $this->isApproval()
                    ? "El artista aprobó la versión {$version->version_number}"
                    : "El artista pidió cambios en la versión {$version->version_number}",
                'songName' => $song->name,
                'productionName' => $song->production->name,
                'body' => $this->review->body,
                'url' => config('app.frontend_url')."/canciones/{$song->id}",
            ],
        );
    }

    private function isApproval(): bool
    {
        return $this->review->decision === ReviewDecision::Aprobada;
    }
}
