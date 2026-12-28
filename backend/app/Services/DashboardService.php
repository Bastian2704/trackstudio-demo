<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ReviewDecision;
use App\Enums\UploadStatus;
use App\Metrics\LatestVersionFact;
use App\Metrics\Period;
use App\Metrics\ProductionFact;
use App\Models\Production;
use App\Models\Version;
use App\Support\TechnicalCheck;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\DB;

/*
 * TODO: Agregar filas faltantes.
 */
final class DashboardService
{
    /** Horas sin decisión del artista tras las que una revisión está vencida */
    public const REVIEW_OVERDUE_AFTER_HOURS = LatestVersionFact::REVIEW_OVERDUE_AFTER_HOURS;

    /** Zona en la que se calcula «hoy» para la fecha de entrega. */
    private const STUDIO_TIMEZONE = Period::TIMEZONE;

    /** @return array{process: array{review_overdue_after_hours: int, avg_response_ms: ?int, productions: list<array<string, mixed>>}} */
    public function summary(): array
    {
        return ['process' => $this->process()];
    }

    /**
     * Estado del proceso por producción vigente todo se deriva
     * de lo cargado, en un número constante de consultas.
     *
     * @return array{review_overdue_after_hours: int, avg_response_ms: ?int, productions: list<array<string, mixed>>}
     */
    private function process(): array
    {
        $now = CarbonImmutable::now();
        $today = $now->setTimezone(self::STUDIO_TIMEZONE)->toDateString();

        $productions = Production::query()
            ->with([
                'artist:id,name',
                'songs' => fn (Relation $query) => $query->orderBy('position'),
                'songs.versions' => fn (Relation $query) => $query
                    ->where('upload_status', UploadStatus::Verificada)
                    ->select(['id', 'song_id', 'version_number', 'change_category', 'duration_ms', 'verified_at'])
                    ->addSelect(DB::raw(TechnicalCheck::ANALYSIS_SUMMARY_SQL)),
                'songs.versions.review',
            ])
            ->get();

        $allResponses = [];
        $rows = [];

        foreach ($productions as $production) {
            $songs = [];
            $responses = [];
            $versionsVerified = 0;
            $versionsWithWarnings = 0;

            foreach ($production->songs as $song) {
                $latest = $song->versions->sortByDesc('version_number')->first();
                $waitingSince = $latest !== null && $latest->review === null ? $latest->verified_at : null;

                foreach ($song->versions as $version) {
                    $versionsVerified++;
                    if ($version->analysis !== null && in_array('warning', TechnicalCheck::evaluate($version), true)) {
                        $versionsWithWarnings++;
                    }
                    if ($version->review !== null && $version->verified_at !== null) {
                        $responses[] = $version->verified_at->diffInMilliseconds($version->review->created_at, true);
                    }
                }

                $songs[] = [
                    'id' => $song->id,
                    'name' => $song->name,
                    'rounds' => $song->versions
                        ->filter(fn (Version $version): bool => $version->review?->decision === ReviewDecision::CambiosPedidos)
                        ->count(),
                    'is_approved' => $latest?->review?->decision === ReviewDecision::Aprobada,
                    'waiting_since' => $waitingSince?->toIso8601String(),
                    'is_review_overdue' => $waitingSince !== null
                        && (new LatestVersionFact($latest->version_number, $waitingSince->toImmutable()))->isReviewOverdue($now),
                ];
            }

            $songsApproved = count(array_filter(array_column($songs, 'is_approved')));
            $dueDate = $production->due_date?->toDateString();
            $allResponses = [...$allResponses, ...$responses];

            $rows[] = [
                'id' => $production->id,
                'name' => $production->name,
                'artist' => ['id' => $production->artist->id, 'name' => $production->artist->name],
                'due_date' => $dueDate,
                'is_overdue' => ProductionFact::isOverdue($dueDate, $today, count($songs), $songsApproved),
                'songs_total' => count($songs),
                'songs_approved' => $songsApproved,
                'versions_verified' => $versionsVerified,
                'versions_with_warnings' => $versionsWithWarnings,
                'avg_response_ms' => $this->average($responses),
                'songs_review_overdue' => count(array_filter(array_column($songs, 'is_review_overdue'))),
                'songs' => $songs,
            ];
        }

        // Atrasadas, con revisiones vencidas, por fecha y sin fecha al final
        usort($rows, fn (array $a, array $b): int => $this->sortKey($a) <=> $this->sortKey($b));

        return [
            'review_overdue_after_hours' => self::REVIEW_OVERDUE_AFTER_HOURS,
            'avg_response_ms' => $this->average($allResponses),
            'productions' => $rows,
        ];
    }

    /**
     * @param  array<string, mixed>  $row
     * @return list<bool|string>
     */
    private function sortKey(array $row): array
    {
        return [
            ! $row['is_overdue'],
            $row['songs_review_overdue'] === 0,
            $row['due_date'] === null,
            (string) $row['due_date'],
            (string) $row['name'],
            (string) $row['id'],
        ];
    }

    /** @param  list<float>  $values */
    private function average(array $values): ?int
    {
        return $values === [] ? null : (int) round(array_sum($values) / count($values));
    }
}
