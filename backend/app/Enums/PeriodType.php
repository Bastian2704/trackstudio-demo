<?php

declare(strict_types=1);

namespace App\Enums;

enum PeriodType: string
{
    case Week = 'week';
    case Month = 'month';
}
