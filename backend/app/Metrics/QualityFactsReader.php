<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\AudioProblem;
use App\Enums\UploadStatus;
use App\Models\Comment;
use App\Models\Version;
use App\Support\TechnicalCheck;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** Lee las respuestas, los comentarios y el estado técnico de las versiones. */
final class QualityFactsReader
{
    /**
     * Las versiones verificadas en el periodo. Se filtran en la base para no
     * traer el análisis de todo el historial.
     *
     * @return list<QualityFact>
     */
    public function verifiedIn(Period $period): array
    {
        $versions = $this->current(Version::query())
            ->where('verified_at', '>=', $period->start->utc())
            ->where('verified_at', '<', $period->end->addDay()->utc())
            ->select(['id', 'change_category', 'duration_ms'])
            ->addSelect(DB::raw(TechnicalCheck::ANALYSIS_SUMMARY_SQL))
            ->withExists('comments')
            ->with('review:id,version_id,decision')
            ->get();

        $facts = [];
        foreach ($versions as $version) {
            $facts[] = new QualityFact(
                decision: $version->review?->decision,
                hasComments: (bool) $version->getAttribute('comments_exists'),
                problems: $version->analysis === null ? null : $this->problems($version),
            );
        }

        return $facts;
    }

    /** Los comentarios escritos en el periodo, sea cual sea la fecha de su versión. */
    public function countComments(Period $period): int
    {
        return Comment::query()
            ->whereIn('version_id', $this->current(Version::query())->select('id'))
            ->where('created_at', '>=', $period->start->utc())
            ->where('created_at', '<', $period->end->addDay()->utc())
            ->count();
    }

    /**
     * Verificadas y sin nada borrado: `whereHas` ya descarta las canciones y
     * producciones eliminadas.
     *
     * @param  Builder<Version>  $query
     * @return Builder<Version>
     */
    private function current(Builder $query): Builder
    {
        return $query->where('upload_status', UploadStatus::Verificada)->whereHas('song.production');
    }

    /** @return list<AudioProblem> */
    private function problems(Version $version): array
    {
        $check = TechnicalCheck::evaluate($version);
        // El chequeo avisa de que el volumen se sale del margen, pero no de por qué lado.
        $volume = ($version->analysis['integrated_lufs'] ?? 0) < TechnicalCheck::THRESHOLDS['integrated_lufs_target']
            ? AudioProblem::VolumeLow
            : AudioProblem::VolumeHigh;

        return array_values(array_filter([
            $check['integrated_lufs'] === 'warning' ? $volume : null,
            $check['true_peak'] === 'warning' ? AudioProblem::TruePeak : null,
            $check['clipping'] === 'warning' ? AudioProblem::Clipping : null,
            $check['silence'] === 'warning' ? AudioProblem::Silence : null,
        ]));
    }
}
