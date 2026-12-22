<?php

declare(strict_types=1);

namespace App\Enums;

enum DeliveryBucket: string
{
    case Overdue = 'overdue';
    case TwoDays = 'two_days';
    case ThisWeek = 'this_week';
    case Later = 'later';
}
