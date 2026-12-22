<?php

declare(strict_types=1);

use App\Enums\AudioProblem;
use App\Enums\ReviewDecision;
use App\Metrics\QualityFact;
use App\Metrics\QualityStats;

/*
|--------------------------------------------------------------------------
| TS-108 — Cifras de revisiones y calidad (U1-U3)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-108.md §3.2 y §4. Sin base de datos.
|
*/

/** @param  ?list<AudioProblem>  $problemas  Nulo si la versión no tiene análisis. */
function versionMedida(?ReviewDecision $decision = null, bool $comentada = false, ?array $problemas = []): QualityFact
{
    return new QualityFact(decision: $decision, hasComments: $comentada, problems: $problemas);
}

/*
| U1 — Reparto de las versiones
*/

it('reparte las versiones por respuesta, comentarios y revisión técnica', function (): void {
    $cifras = QualityStats::build([
        ...array_fill(0, 4, versionMedida(ReviewDecision::Aprobada, comentada: true)),
        ...array_fill(0, 3, versionMedida(ReviewDecision::CambiosPedidos, problemas: [AudioProblem::Clipping])),
        ...array_fill(0, 2, versionMedida(problemas: null)),
        versionMedida(comentada: true, problemas: [AudioProblem::Silence]),
    ]);

    expect($cifras['versions'])->toBe([
        'total' => 10,
        'approved' => 4,
        'changes_requested' => 3,
        'unanswered' => 3,
        'without_comments' => 5,
    ])
        ->and($cifras['technical_check'])->toBe(['clean' => 4, 'with_problems' => 4, 'not_reviewed' => 2]);
});

/*
| U2 — Problemas más comunes
*/

it('ordena los problemas de más a menos y cuenta versiones', function (): void {
    $cifras = QualityStats::build([
        versionMedida(problemas: [AudioProblem::Silence, AudioProblem::VolumeHigh, AudioProblem::Clipping]),
        versionMedida(problemas: [AudioProblem::Clipping]),
        versionMedida(problemas: null),
    ]);

    // El silencio y el volumen alto empatan a 1, y los otros dos a 0: decide el orden del enum.
    expect($cifras['problems'])->toBe([
        ['type' => 'clipping', 'versions' => 2],
        ['type' => 'volume_high', 'versions' => 1],
        ['type' => 'silence', 'versions' => 1],
        ['type' => 'volume_low', 'versions' => 0],
        ['type' => 'true_peak', 'versions' => 0],
    ])
        ->and($cifras['technical_check']['with_problems'])->toBe(2);
});

/*
| U3 — Vacío
*/

it('sin versiones deja todo en cero', function (): void {
    expect(QualityStats::build([]))->toBe([
        'versions' => ['total' => 0, 'approved' => 0, 'changes_requested' => 0, 'unanswered' => 0, 'without_comments' => 0],
        'technical_check' => ['clean' => 0, 'with_problems' => 0, 'not_reviewed' => 0],
        'problems' => [
            ['type' => 'volume_low', 'versions' => 0],
            ['type' => 'volume_high', 'versions' => 0],
            ['type' => 'true_peak', 'versions' => 0],
            ['type' => 'clipping', 'versions' => 0],
            ['type' => 'silence', 'versions' => 0],
        ],
    ]);
});
