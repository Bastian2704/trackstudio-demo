<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\Production;
use App\Models\StudioSession;
use Auth0\Laravel\Users\StatelessUserContract;

/**
 * El estado de la sesión y la antelación los decide el Service con la fila
 * bloqueada; aquí solo se mira el rol y el acceso a la producción.
 */
final class StudioSessionPolicy
{
    public function viewAny(StatelessUserContract $user): bool
    {
        return $this->isProducer($user) || $this->isArtist($user);
    }

    /** La producción viene en el cuerpo: el Service comprueba el acceso del artista a ella. */
    public function create(StatelessUserContract $user): bool
    {
        return $this->isProducer($user) || $this->isArtist($user);
    }

    public function update(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user) || $this->artistCanUse($user, $session->production_id);
    }

    public function cancel(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user) || $this->artistCanUse($user, $session->production_id);
    }

    public function confirm(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user);
    }

    public function reject(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user);
    }

    private function artistCanUse(StatelessUserContract $user, string $productionId): bool
    {
        return $this->isArtist($user)
            && Production::query()->whereKey($productionId)->accessibleBy((string) $user->getAuthIdentifier())->exists();
    }

    private function isProducer(StatelessUserContract $user): bool
    {
        return $user->getAttribute('role') === Role::Productor;
    }

    private function isArtist(StatelessUserContract $user): bool
    {
        return $user->getAttribute('role') === Role::Artista;
    }
}
