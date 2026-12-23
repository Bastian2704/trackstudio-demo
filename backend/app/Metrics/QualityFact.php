<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\AudioProblem;
use App\Enums\ReviewDecision;

final readonly class QualityFact
{
    /** @param  ?list<AudioProblem>  $problems  Nulo si la versión no tiene análisis; vacío si no tiene problemas. */
    public function __construct(
        public ?ReviewDecision $decision,
        public bool $hasComments,
        public ?array $problems,
    ) {}
}
