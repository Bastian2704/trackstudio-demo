<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ArtistStatus;
use App\Enums\ProductionFormat;
use App\Enums\ReviewDecision;
use App\Enums\SongStatus;
use App\Enums\UploadStatus;
use App\Metrics\Period;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\Version;
use App\Support\TechnicalCheck;
use BackedEnum;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\DB;

/*
 * TODO: Agregar filas faltantes.
 */
final class DashboardService
{
    private const RECENT_VERSIONS_LIMIT = 5;

    /** Horas sin decisión del artista tras las que una revisión está vencida */
    public const REVIEW_OVERDUE_AFTER_HOURS = 72;

    /** Zona en la que se calcula «hoy» para la fecha de entrega. */
    private const STUDIO_TIMEZONE = Period::TIMEZONE;

    /**
     * Solo las claves de `analysis` que lee `TechnicalCheck`: las series pesan
     * unos 30 KB por versión y el dashboard no las usa
     */
    private const ANALYSIS_SUMMARY_SQL = <<<'SQL'
        CASE WHEN analysis IS NULL THEN NULL ELSE jsonb_build_object(
            'integrated_lufs', analysis->'integrated_lufs',
            'true_peak_dbtp', analysis->'true_peak_dbtp',
            'clip_events', analysis->'clip_events',
            'silences', analysis->'silences'
        ) END AS analysis
        SQL;

    /**
     * @return array{
     *     artists: array{total: int, by_status: array<string, int>},
     *     productions: array{total: int, by_format: array<string, int>},
     *     songs: array{total: int, by_status: array<string, int>, without_verified_version: int},
     *     versions: array{verified: int, total_size_bytes: int, total_duration_ms: int},
     *     recent_versions: Collection<int, Version>,
     *     process: array{review_overdue_after_hours: int, avg_response_ms: ?int, productions: list<array<string, mixed>>}
     * }
     */
    public function summary(): array
    {
        $artistsByStatus = $this->countBy(Artist::query(), 'status', ArtistStatus::cases());
        $productionsByFormat = $this->countBy(Production::query(), 'format', ProductionFormat::cases());
        $songsByStatus = $this->countBy(Song::query(), 'status', SongStatus::cases());

        $verified = Version::query()
            ->where('upload_status', UploadStatus::Verificada)
            ->toBase()
            ->selectRaw('count(*) as verified, coalesce(sum(size_bytes), 0) as size, coalesce(sum(duration_ms), 0) as duration')
            ->first();

        return [
            'artists' => ['total' => array_sum($artistsByStatus), 'by_status' => $artistsByStatus],
            'productions' => ['total' => array_sum($productionsByFormat), 'by_format' => $productionsByFormat],
            'songs' => [
                'total' => array_sum($songsByStatus),
                'by_status' => $songsByStatus,
                'without_verified_version' => Song::query()
                    ->whereDoesntHave('versions', fn (Builder $query) => $query->where('upload_status', UploadStatus::Verificada))
                    ->count(),
            ],
            'versions' => [
                'verified' => (int) $verified?->verified,
                'total_size_bytes' => (int) $verified?->size,
                'total_duration_ms' => (int) $verified?->duration,
            ],
            'recent_versions' => Version::query()
                ->where('upload_status', UploadStatus::Verificada)
                ->with('song.production.artist')
                ->orderByDesc('verified_at')
                ->orderByDesc('id')
                ->limit(self::RECENT_VERSIONS_LIMIT)
                ->get(),
            'process' => $this->process(),
        ];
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
        $overdueBefore = $now->subHours(self::REVIEW_OVERDUE_AFTER_HOURS);

        $productions = Production::query()
            ->with([
                'artist:id,name',
                'songs' => fn (Relation $query) => $query->orderBy('position'),
                'songs.versions' => fn (Relation $query) => $query
                    ->where('upload_status', UploadStatus::Verificada)
                    ->select(['id', 'song_id', 'version_number', 'change_category', 'duration_ms', 'verified_at'])
                    ->addSelect(DB::raw(self::ANALYSIS_SUMMARY_SQL)),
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
                    'is_review_overdue' => $waitingSince !== null && $waitingSince->lt($overdueBefore),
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
                'is_overdue' => self::isOverdue($dueDate, $today, count($songs), $songsApproved),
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
     * Vencida: la fecha ya pasó y le falta alguna canción por aprobar. Sin
     * canciones también cuenta, porque nada se ha entregado.
     */
    public static function isOverdue(?string $dueDate, string $today, int $songsTotal, int $songsApproved): bool
    {
        return $dueDate !== null && $dueDate < $today && ($songsTotal === 0 || $songsApproved < $songsTotal);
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

    /**
     * Conteo por columna con una clave por caso del enum, aunque valga 0.
     *
     * @param  Builder<covariant \Illuminate\Database\Eloquent\Model>  $query
     * @param  list<BackedEnum>  $cases
     * @return array<string, int>
     */
    private function countBy(Builder $query, string $column, array $cases): array
    {
        $counts = $query->toBase()
            ->selectRaw("{$column}, count(*) as total")
            ->groupBy($column)
            ->pluck('total', $column);

        $result = [];
        foreach ($cases as $case) {
            $result[(string) $case->value] = (int) ($counts[$case->value] ?? 0);
        }

        return $result;
    }
}
