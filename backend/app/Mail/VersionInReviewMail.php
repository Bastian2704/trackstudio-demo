<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Version;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Aviso al artista que hay una versión en revisión */
final class VersionInReviewMail extends Mailable
{
    public function __construct(public readonly Version $version) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Nueva versión para revisar: {$this->version->song->name}");
    }

    public function content(): Content
    {
        $song = $this->version->song;

        return new Content(
            markdown: 'mail.version-in-review',
            with: [
                'songName' => $song->name,
                'productionName' => $song->production->name,
                'versionNumber' => $this->version->version_number,
                'label' => $this->version->label,
                'description' => $this->version->description,
                'url' => config('app.frontend_url')."/canciones/{$song->id}",
            ],
        );
    }
}
