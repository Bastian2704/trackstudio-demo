<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ProductionFormat;

/**
 * Una producción vigente. `finishedOn` es el día en que su última canción se
 * aprobó por primera vez; `songsApprovedNow` e `isOverdueNow` son su estado de hoy;
 * `firstVerifiedOn` es el día de su primera versión verificada y `createdOn`, el de su alta.
 */
final readonly class ProductionFact
{
    public function __construct(
        public string $productionId,
        public string $productionName,
        public string $artistId,
        public string $artistName,
        public ?string $dueDate,
        public ?string $finishedOn,
        public int $songsTotal,
        public int $songsApprovedNow,
        public bool $isOverdueNow,
        public ?string $firstVerifiedOn = null,
        public ?ProductionFormat $format = null,
        public ?string $createdOn = null,
    ) {}

    /**
     * Vencida: la fecha ya pasó y le falta alguna canción por aprobar. Sin
     * canciones también cuenta, porque nada se ha entregado.
     */
    public static function isOverdue(?string $dueDate, string $today, int $songsTotal, int $songsApproved): bool
    {
        return $dueDate !== null && $dueDate < $today && ($songsTotal === 0 || $songsApproved < $songsTotal);
    }
}
