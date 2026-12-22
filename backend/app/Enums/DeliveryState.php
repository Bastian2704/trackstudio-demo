<?php

declare(strict_types=1);

namespace App\Enums;

/** El orden de los casos es el orden en que se listan las entregas. */
enum DeliveryState: string
{
    case Overdue = 'overdue';
    case Late = 'late';
    case Tight = 'tight';
    case OnTime = 'on_time';
    case InsufficientData = 'insufficient_data';
}
