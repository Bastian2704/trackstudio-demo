<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ArtistStatus;
use App\Enums\ReviewDecision;
use App\Enums\UploadStatus;
use App\Models\Artist;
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
            ->select(['id', 'artist_id', 'name', 'format', 'due_date', 'created_at'])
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
        $producerWaits = [];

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

                $versions = $song->versions->sortBy('version_number')->values();
                $latest = $versions->last();

                $songs[] = new SongFact(
                    songId: $song->id,
                    songName: $song->name,
                    productionId: $production->id,
                    productionName: $production->name,
                    artistId: $artist->id,
                    artistName: $artist->name,
                    firstApprovedAt: $firstApproval,
                    changesBeforeApproval: $changes,
                    latest: $this->latestVersion($latest),
                );
                $firstApprovals[] = $firstApproval;

                // Estado de hoy: aprobada si la última versión verificada lo está.
                if ($latest?->review?->decision === ReviewDecision::Aprobada) {
                    $songsApprovedNow++;
                }

                foreach ($versions as $index => $version) {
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

                        // Sin versión siguiente, la espera al productor sigue abierta y no se puede medir.
                        $answeredAt = $versions->get($index + 1)?->verified_at;
                        if ($version->review->decision === ReviewDecision::CambiosPedidos && $answeredAt !== null) {
                            $producerWaits[] = new ProducerWaitFact(
                                requestedAt: $version->review->created_at->toImmutable(),
                                answeredAt: $answeredAt->toImmutable(),
                            );
                        }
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
                format: $production->format,
                createdOn: $production->created_at?->toImmutable()->setTimezone(Period::TIMEZONE)->toDateString(),
            );
        }

        return new StudioFacts($songs, $productionFacts, $responses, $verifiedVersions, $producerWaits);
    }

    /**
     * Solo se renuevan desde una producción: sin un acceso vigente no hay nada que renovar.
     *
     * @return list<ExpiredInvitationFact>
     */
    public function expiredInvitations(CarbonImmutable $now): array
    {
        $artists = Artist::query()
            ->where('status', ArtistStatus::Invitado)
            ->where('invitation_expires_at', '<=', $now->utc())
            ->with(['accesses' => fn (Relation $query) => $query
                ->whereNull('revoked_at')
                ->whereHas('production')
                ->with('production:id,name')
                ->orderByDesc('granted_at')])
            ->get(['id', 'name', 'invitation_expires_at']);

        $facts = [];
        foreach ($artists as $artist) {
            // El acceso más reciente, si el artista tiene varios.
            $production = $artist->accesses->first()?->production;
            if ($artist->invitation_expires_at === null || $production === null) {
                continue;
            }

            $facts[] = new ExpiredInvitationFact(
                artistId: $artist->id,
                artistName: $artist->name,
                productionId: $production->id,
                productionName: $production->name,
                expiredAt: $artist->invitation_expires_at,
            );
        }

        return $facts;
    }

    private function latestVersion(?Version $version): ?LatestVersionFact
    {
        if ($version?->verified_at === null) {
            return null;
        }

        return new LatestVersionFact(
            versionNumber: $version->version_number,
            verifiedAt: $version->verified_at->toImmutable(),
            decision: $version->review?->decision,
            decidedAt: $version->review?->created_at->toImmutable(),
        );
    }
}
