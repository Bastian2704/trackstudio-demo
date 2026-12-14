<?php

declare(strict_types=1);

namespace App\Services;

use App\Contracts\MailerContract;
use App\Enums\NotificationType;
use App\Mail\NotificationMail;
use App\Models\Comment;
use App\Models\Notification;
use App\Models\Production;
use App\Models\StudioSession;
use Auth0\Laravel\Users\StatelessUserContract;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Cada aviso va a la otra parte de la producción. Los llamadores invocan
 * estos métodos después de guardar la acción, nunca dentro de su
 * transacción: una acción revertida no deja aviso ni correo.
 */
final class NotificationService
{
    private const LIST_LIMIT = 20;

    public function __construct(private MailerContract $mailer) {}

    public function commentAdded(Comment $comment, bool $byArtist): void
    {
        $production = $comment->version->song->production;
        $subject = ['comment_id' => $comment->id];

        if ($byArtist) {
            $this->notifyProducer(NotificationType::ComentarioNuevo, $production, $subject, $comment->author_id);
        } else {
            $this->notifyArtist(NotificationType::ComentarioNuevo, $production, $subject);
        }
    }

    public function sessionRequested(StudioSession $session): void
    {
        $this->notifyProducer(NotificationType::SesionSolicitada, $session->production, ['studio_session_id' => $session->id], $session->created_by);
    }

    public function sessionConfirmed(StudioSession $session): void
    {
        $this->notifyArtist(NotificationType::SesionConfirmada, $session->production, ['studio_session_id' => $session->id]);
    }

    public function sessionRejected(StudioSession $session): void
    {
        $this->notifyArtist(NotificationType::SesionRechazada, $session->production, ['studio_session_id' => $session->id]);
    }

    /**
     * El contador no lleva el límite de la lista.
     *
     * @return array{data: Collection<int, Notification>, unread_count: int}
     */
    public function listFor(StatelessUserContract $user): array
    {
        // Límite: solo los más recientes. Paginar por cursor sobre (created_at, id) si una pantalla pide el historial.
        $data = Notification::query()
            ->visibleTo($user)
            ->with(Notification::relations())
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(self::LIST_LIMIT)
            ->get();

        return [
            'data' => $data,
            'unread_count' => Notification::query()->visibleTo($user)->whereNull('read_at')->count(),
        ];
    }

    /** Idempotente: un aviso ya leído conserva su primera hora de lectura. */
    public function markRead(Notification $notification): Notification
    {
        Notification::query()
            ->whereKey($notification->getKey())
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $notification->refresh()->load(Notification::relations());
    }

    public function markAllRead(StatelessUserContract $user): void
    {
        Notification::query()
            ->visibleTo($user)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    /**
     * El productor destinatario es quien creó al artista de la producción.
     * Si es el mismo que actúa, no se avisa a sí mismo.
     *
     * @param  array{comment_id?: string, studio_session_id?: string}  $subject
     */
    private function notifyProducer(NotificationType $type, Production $production, array $subject, string $actorId): void
    {
        $this->guarded(function () use ($type, $production, $subject, $actorId): void {
            $producerId = $production->artist()->withTrashed()->value('created_by');

            if ($producerId === null || $producerId === $actorId) {
                return;
            }

            $notification = $this->create($type, $production, $subject, ['user_id' => $producerId]);

            $to = trim((string) config('app.studio_producer_email'));

            if ($to === '') {
                Log::warning('notification_mail.skipped', [
                    'type' => $type->value,
                    'reason' => 'producer_email_missing',
                ]);

                return;
            }

            $this->send($notification, $to);
        });
    }

    /**
     * Solo con acceso vigente. El invitado que aún no aceptó también lo
     * recibe: se guarda por `artist_id` y lo verá al entrar.
     *
     * @param  array{comment_id?: string, studio_session_id?: string}  $subject
     */
    private function notifyArtist(NotificationType $type, Production $production, array $subject): void
    {
        $this->guarded(function () use ($type, $production, $subject): void {
            if (! $production->artistHasActiveAccess()) {
                return;
            }

            $notification = $this->create($type, $production, $subject, ['artist_id' => $production->artist_id]);

            $this->send($notification, $production->artist->email);
        });
    }

    /**
     * La acción que dispara el aviso ya está guardada: si el aviso falla, se
     * reporta y la respuesta no cambia. Un 500 llevaría a reintentar la acción
     * y a duplicarla.
     */
    private function guarded(callable $notify): void
    {
        try {
            $notify();
        } catch (Throwable $e) {
            report($e);
        }
    }

    /**
     * @param  array{comment_id?: string, studio_session_id?: string}  $subject
     * @param  array{user_id?: string, artist_id?: string}  $recipient
     */
    private function create(NotificationType $type, Production $production, array $subject, array $recipient): Notification
    {
        return Notification::query()->create([
            ...$recipient,
            ...$subject,
            'type' => $type,
            'production_id' => $production->id,
        ]);
    }

    /** Un fallo del correo no cambia la respuesta: el aviso ya está guardado. Se registra sin la dirección. */
    private function send(Notification $notification, string $to): void
    {
        try {
            $this->mailer->send($to, new NotificationMail($notification));
        } catch (Throwable $e) {
            Log::error('notification_mail.failed', [
                'type' => $notification->type->value,
                'notification_id' => $notification->id,
                'exception' => $e::class,
            ]);
            report($e);
        }
    }
}
