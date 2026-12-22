<?php

declare(strict_types=1);

namespace App\Enums;

/** El orden de los casos desempata la lista de problemas más comunes. */
enum AudioProblem: string
{
    case VolumeLow = 'volume_low';
    case VolumeHigh = 'volume_high';
    case TruePeak = 'true_peak';
    case Clipping = 'clipping';
    case Silence = 'silence';
}
