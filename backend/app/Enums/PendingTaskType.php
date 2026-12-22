<?php

declare(strict_types=1);

namespace App\Enums;

/** El orden de los casos es el orden en que se listan los pendientes. */
enum PendingTaskType: string
{
    case Delivery = 'delivery';
    case ReviewOverdue = 'review_overdue';
    case ChangesRequested = 'changes_requested';
    case SessionRequest = 'session_request';
    case InvitationExpired = 'invitation_expired';
}
