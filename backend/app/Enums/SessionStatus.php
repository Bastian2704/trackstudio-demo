<?php

declare(strict_types=1);

namespace App\Enums;

enum SessionStatus: string
{
    case Solicitada = 'solicitada';
    case Confirmada = 'confirmada';
    case Cancelada = 'cancelada';
    case Rechazada = 'rechazada';
}
