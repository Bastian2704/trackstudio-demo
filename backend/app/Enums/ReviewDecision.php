<?php

declare(strict_types=1);

namespace App\Enums;

/** Decisión del artista sobre una versión en revisión (TS-92) */
enum ReviewDecision: string
{
    case Aprobada = 'aprobada';
    case CambiosPedidos = 'cambios_pedidos';
}
