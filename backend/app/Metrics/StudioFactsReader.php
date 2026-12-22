<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ReviewDecision;
use App\Enums\UploadStatus;
use App\Models\Production;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\Relation;

/**
 * Lee lo vigente del estudio y lo convierte en hechos. Los borrados quedan
 * fuera por los soft deletes de cada modelo, y solo cuentan las versiones
 * verificadas.
 */
final class StudioFactsReader
{
    /** Límite: lee el estudio entero en cada petición; con muchos años de historia convendría guardar resultados por periodo. */
    public function read(CarbonImmutable $now): StudioFacts
    {
        $today = $now->setTimezone(Period::TIMEZONE)->toDateString();

        $productions = Production::query()
            ->select(['id', 'artist_id', 'name', 'due_date'])
            ->with([
                // Con borrados: una producción vigente sigue mostrando a su artista.
                'artist' => fn ($query) => $query->withTrashed()->select(['id', 'name']),
                'songs:id,production_id,name',
                // Sin `analysis`: las series pesan y aquí no se usan.
                'songs.versions' => fn (Relation $query) => $query
                    ->where('upload_status', UploadStatus::Verificada)
                    ->select(['id', 'song_id', 'version_number', 'verified_at']),
                'songs.versions.review:id,version_id,decision,created_at',
            ])
            ->get();

        $songs = [];
        $productionFacts = [];
        $responses = [];
        $verifiedVersions = [];

        foreach ($productions as $production) {
            $artist = $production->artist;
            $firstApprovals = [];
            $verifiedDates = [];
            $songsApprovedNow = 0;

            foreach ($production->songs as $song) {
                $decided = $song->versions
                    ->filter(fn (Version $version): bool => $version->review !== null)
                    ->sortBy(fn (Version $version): int => $version->review->created_at->getTimestamp());
                $firstApproval = $decided
                    ->first(fn (Version $version): bool => $version->review->decision === ReviewDecision::Aprobada)
                    ?->review->created_at->toImmutable();

                // Los cambios pedidos después de aprobar no cuentan: reabrir una canción no mueve un periodo ya cerrado.
                $changes = $decided
                    ->filter(fn (Version $version): bool => $version->review->decision === ReviewDecision::CambiosPedidos
                        && ($firstApproval === null || $version->review->created_at->lt($firstApproval)))
                    ->count();

                $songs[] = new SongFact(
                    songId: $song->id,
                    songName: $song->name,
                    productionId: $production->id,
                    productionName: $production->name,
                    artistId: $artist->id,
                    artistName: $artist->name,
                    firstApprovedAt: $firstApproval,
                    changesBeforeApproval: $changes,
                );
                $firstApprovals[] = $firstApproval;

                // Estado de hoy: aprobada si la última versión verificada lo está.
                $latest = $song->versions->sortByDesc('version_number')->first();
                if ($latest?->review?->decision === ReviewDecision::Aprobada) {
                    $songsApprovedNow++;
                }

                foreach ($song->versions as $version) {
                    if ($version->verified_at === null) {
                        continue;
                    }

                    $verifiedAt = $version->verified_at->toImmutable();
                    $verifiedVersions[] = new VerifiedVersionFact($verifiedAt);
                    $verifiedDates[] = $verifiedAt->setTimezone(Period::TIMEZONE)->toDateString();

                    if ($version->review !== null) {
                        $responses[] = new ResponseFact(
                            versionId: $version->id,
                            versionNumber: $version->version_number,
                            songId: $song->id,
                            songName: $song->name,
                            productionId: $production->id,
                            productionName: $production->name,
                            artistId: $artist->id,
                            artistName: $artist->name,
                            verifiedAt: $verifiedAt,
                            decidedAt: $version->review->created_at->toImmutable(),
                        );
                    }
                }
            }

            $dueDate = $production->due_date?->toDateString();
            $finished = $firstApprovals !== [] && ! in_array(null, $firstApprovals, true);

            $productionFacts[] = new ProductionFact(
                productionId: $production->id,
                productionName: $production->name,
                artistId: $artist->id,
                artistName: $artist->name,
                dueDate: $dueDate,
                // Terminada el día en que se aprobó por primera vez su última canción.
                finishedOn: $finished ? max($firstApprovals)->setTimezone(Period::TIMEZONE)->toDateString() : null,
                songsTotal: count($production->songs),
                songsApprovedNow: $songsApprovedNow,
                isOverdueNow: ProductionFact::isOverdue($dueDate, $today, count($production->songs), $songsApprovedNow),
                firstVerifiedOn: $verifiedDates === [] ? null : min($verifiedDates),
            );
        }

        return new StudioFacts($songs, $productionFacts, $responses, $verifiedVersions);
    }
}
