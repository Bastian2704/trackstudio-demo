<?php

declare(strict_types=1);

namespace App\Mail;

use App\Enums\NotificationType;
use App\Models\Notification;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Str;

/** Un solo correo para los cuatro tipos de aviso; las líneas se calculan aquí y la vista solo las pinta. */
final class NotificationMail extends Mailable
{
    private const STUDIO_TIMEZONE = 'America/Guayaquil';

    private const BODY_LIMIT = 200;

    public function __construct(public readonly Notification $notification)
    {
        $notification->loadMissing(Notification::relations());
    }

    public function envelope(): Envelope
    {
        $production = $this->notification->production->name;

        return new Envelope(subject: match ($this->notification->type) {
            NotificationType::ComentarioNuevo => $this->commentSubject(),
            NotificationType::SesionSolicitada => "Solicitud de sesión: {$production}",
            NotificationType::SesionConfirmada => "Sesión confirmada: {$production}",
            NotificationType::SesionRechazada => "Solicitud rechazada: {$production}",
        });
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'mail.notification',
            with: [
                'productionName' => $this->notification->production->name,
                ...($this->notification->type === NotificationType::ComentarioNuevo
                    ? $this->commentContent()
                    : $this->sessionContent()),
            ],
        );
    }

    private function commentSubject(): string
    {
        $version = $this->notification->comment->version;

        return "«{$version->song->name}»: comentario nuevo en la versión {$version->version_number}";
    }

    /** @return array{title: string, lines: list<string>, url: string, action: string} */
    private function commentContent(): array
    {
        $comment = $this->notification->comment;
        $version = $comment->version;
        $author = $comment->author->artist->name ?? 'El productor';
        $seconds = intdiv($comment->timestamp_ms, 1000);

        return [
            'title' => "{$author} comentó en la versión {$version->version_number}",
            'lines' => [
                sprintf('%s · %d:%02d', $version->song->name, intdiv($seconds, 60), $seconds % 60),
                Str::limit($comment->body, self::BODY_LIMIT, '…'),
            ],
            'url' => config('app.frontend_url')."/canciones/{$version->song_id}",
            'action' => 'Ver comentario',
        ];
    }

    /** @return array{title: string, lines: list<string>, url: string, action: string} */
    private function sessionContent(): array
    {
        $session = $this->notification->studioSession;
        $starts = $session->starts_at->setTimezone(self::STUDIO_TIMEZONE);
        $ends = $session->ends_at->setTimezone(self::STUDIO_TIMEZONE);
        $lines = [sprintf('%s, de %s a %s', $starts->format('d/m/Y'), $starts->format('H:i'), $ends->format('H:i'))];

        $title = match ($this->notification->type) {
            NotificationType::SesionSolicitada => "{$this->notification->production->artist->name} solicitó una sesión",
            NotificationType::SesionConfirmada => 'El estudio confirmó tu sesión',
            default => 'El estudio rechazó tu solicitud de sesión',
        };

        if ($this->notification->type === NotificationType::SesionSolicitada && $session->notes !== null) {
            $lines[] = "Notas: {$session->notes}";
        }

        if ($this->notification->type === NotificationType::SesionRechazada && $session->rejection_reason !== null) {
            $lines[] = "Motivo: {$session->rejection_reason}";
        }

        return [
            'title' => $title,
            'lines' => $lines,
            'url' => config('app.frontend_url').'/sesiones',
            'action' => 'Ver sesiones',
        ];
    }
}
