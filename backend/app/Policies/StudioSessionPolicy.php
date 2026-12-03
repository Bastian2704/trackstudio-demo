<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\StudioSession;
use Auth0\Laravel\Users\StatelessUserContract;

final class StudioSessionPolicy
{
    public function viewAny(StatelessUserContract $user): bool
    {
        return $this->isProducer($user);
    }

    public function create(StatelessUserContract $user): bool
    {
        return $this->isProducer($user);
    }

    public function update(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user);
    }

    public function cancel(StatelessUserContract $user, StudioSession $session): bool
    {
        return $this->isProducer($user);
    }

    private function isProducer(StatelessUserContract $user): bool
    {
        return $user->getAttribute('role') === Role::Productor;
    }
}
