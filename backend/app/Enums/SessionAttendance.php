<?php

declare(strict_types=1);

namespace App\Enums;

enum SessionAttendance: string
{
    case SinResponder = 'sin_responder';
    case Asistira = 'asistira';
    case NoAsistira = 'no_asistira';
}
