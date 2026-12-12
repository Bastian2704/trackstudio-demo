<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\Notification;
use Auth0\Laravel\Users\StatelessUserContract;

final class NotificationPolicy
{
    public function viewAny(StatelessUserContract $user): bool
    {
        return in_array($user->getAttribute('role'), [Role::Productor, Role::Artista], true);
    }

    /** Solo quien lo ve en su campana puede marcarlo: misma regla que el listado. */
    public function markRead(StatelessUserContract $user, Notification $notification): bool
    {
        return $this->viewAny($user)
            && Notification::query()->whereKey($notification->getKey())->visibleTo($user)->exists();
    }
}
