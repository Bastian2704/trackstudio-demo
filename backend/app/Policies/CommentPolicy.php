<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\Comment;
use App\Models\Production;
use App\Models\Version;
use Auth0\Laravel\Users\StatelessUserContract;

final class CommentPolicy
{
    /** Productor, o artista con acceso efectivo a la producción de $version. */
    public function create(StatelessUserContract $user, Version $version): bool
    {
        return $this->canUse($user, $version);
    }

    /** Listar los comentarios de $version (HU-18). Mismo criterio que create. */
    public function viewAny(StatelessUserContract $user, Version $version): bool
    {
        return $this->canUse($user, $version);
    }

    /** Cada usuario borra solo los suyos; el artista, además, solo con acceso vigente. */
    public function delete(StatelessUserContract $user, Comment $comment): bool
    {
        return $this->canUse($user, $comment->version)
            && $comment->isAuthoredBy((string) $user->getAuthIdentifier());
    }

    private function canUse(StatelessUserContract $user, Version $version): bool
    {
        return $this->isProducer($user)
            || $this->artistCanRead($user, $version->song->production_id);
    }

    private function artistCanRead(StatelessUserContract $user, string $productionId): bool
    {
        return $user->getAttribute('role') === Role::Artista
            && Production::query()->whereKey($productionId)->accessibleBy((string) $user->getAuthIdentifier())->exists();
    }

    private function isProducer(StatelessUserContract $user): bool
    {
        return $user->getAttribute('role') === Role::Productor;
    }
}
