<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\AudioProblem;
use App\Enums\ReviewDecision;

/** Cifras de las respuestas y del estado técnico de un grupo de versiones. */
final class QualityStats
{
    /**
     * @param  list<QualityFact>  $facts
     * @return array{versions: array<string, int>, technical_check: array<string, int>, problems: list<array{type: string, versions: int}>}
     */
    public static function build(array $facts): array
    {
        $count = fn (callable $matches): int => count(array_filter($facts, $matches));

        return [
            'versions' => [
                'total' => count($facts),
                'approved' => $count(fn (QualityFact $fact): bool => $fact->decision === ReviewDecision::Aprobada),
                'changes_requested' => $count(fn (QualityFact $fact): bool => $fact->decision === ReviewDecision::CambiosPedidos),
                'unanswered' => $count(fn (QualityFact $fact): bool => $fact->decision === null),
                'without_comments' => $count(fn (QualityFact $fact): bool => ! $fact->hasComments),
            ],
            'technical_check' => [
                'clean' => $count(fn (QualityFact $fact): bool => $fact->problems === []),
                'with_problems' => $count(fn (QualityFact $fact): bool => $fact->problems !== null && $fact->problems !== []),
                'not_reviewed' => $count(fn (QualityFact $fact): bool => $fact->problems === null),
            ],
            'problems' => self::problems($facts),
        ];
    }

    /**
     * Una versión con varios problemas cuenta una vez en cada uno.
     *
     * @param  list<QualityFact>  $facts
     * @return list<array{type: string, versions: int}>
     */
    private static function problems(array $facts): array
    {
        $problems = array_map(fn (AudioProblem $problem): array => [
            'type' => $problem->value,
            'versions' => count(array_filter($facts, fn (QualityFact $fact): bool => in_array($problem, $fact->problems ?? [], true))),
        ], AudioProblem::cases());

        // El orden es estable: los empates se quedan como en el enum.
        usort($problems, fn (array $a, array $b): int => $b['versions'] <=> $a['versions']);

        return $problems;
    }
}
