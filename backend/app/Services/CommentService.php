<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\Role;
use App\Enums\UploadStatus;
use App\Models\Comment;
use App\Models\Notification;
use App\Models\User;
use App\Models\Version;
use Auth0\Laravel\Users\StatelessUserContract;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CommentService
{
    public function __construct(private NotificationService $notifications) {}

    /**
     * @param  array{body: string, timestamp_ms: int}  $datos
     */
    public function addComment(StatelessUserContract $autor, Version $version, array $datos): Comment
    {
        abort_unless($version->upload_status === UploadStatus::Verificada, 404);

        if ($datos['timestamp_ms'] > $version->duration_ms) {
            throw ValidationException::withMessages([
                'timestamp_ms' => 'La marca de tiempo no puede superar la duración de la versión.',
            ]);
        }

        $usuario = User::firstOrCreate(['auth0_sub' => $autor->getAuthIdentifier()]);

        $comment = $version->comments()->create([
            'author_id' => $usuario->id,
            'body' => $datos['body'],
            'timestamp_ms' => $datos['timestamp_ms'],
        ]);

        $this->notifications->commentAdded($comment, $autor->getAttribute('role') === Role::Artista);

        return $comment;
    }

    /** Sus avisos se borran antes: la clave foránea no borra en cascada. */
    public function deleteComment(Comment $comment): void
    {
        DB::transaction(function () use ($comment): void {
            Notification::query()->where('comment_id', $comment->id)->delete();
            $comment->delete();
        });
    }

    /**
     * @return Collection<int, Comment>
     */
    public function listComments(Version $version): Collection
    {
        abort_unless($version->upload_status === UploadStatus::Verificada, 404);

        // sin tope; con miles de comentarios por versión, paginar por cursor sobre (version_id, timestamp_ms).
        return $version->comments()
            ->with(['author.artist' => fn ($artista) => $artista->withTrashed()])
            ->orderBy('timestamp_ms')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();
    }
}
