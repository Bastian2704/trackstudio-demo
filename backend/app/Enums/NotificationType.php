<?php

declare(strict_types=1);

namespace App\Enums;

enum NotificationType: string
{
    case ComentarioNuevo = 'comentario_nuevo';
    case SesionSolicitada = 'sesion_solicitada';
    case SesionConfirmada = 'sesion_confirmada';
    case SesionRechazada = 'sesion_rechazada';
}
