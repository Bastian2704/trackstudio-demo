<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\ArtistStatus;
use App\Enums\UploadStatus;
use App\Models\Artist;
use App\Models\Version;
use Carbon\CarbonImmutable;

/** Lee cuánto ocupa el audio y en qué estado están los artistas. */
final class StudioStateReader
{
    private const MAX_NAMES = 5;

    /**
     * Límite: sale de la base de datos, no de S3. Las subidas fallidas cuentan
     * por su tamaño declarado, aunque el archivo no llegara a guardarse.
     *
     * @return array{in_use_bytes: int, deleted_bytes: int, failed_bytes: int}
     */
    public function storage(CarbonImmutable $now): array
    {
        $verified = UploadStatus::Verificada->value;

        // Con borradas: su audio sigue guardado. Una pendiente reciente no suma, porque aún puede estar subiendo.
        $sums = Version::withTrashed()
            ->toBase()
            ->selectRaw('sum(size_bytes) filter (where upload_status = ? and deleted_at is null) as in_use', [$verified])
            ->selectRaw('sum(size_bytes) filter (where upload_status = ? and deleted_at is not null) as deleted', [$verified])
            ->selectRaw(
                'sum(size_bytes) filter (where upload_status = ? or (upload_status = ? and created_at <= ?)) as failed',
                [UploadStatus::Fallida->value, UploadStatus::Pendiente->value, $now->utc()->subMinutes(Version::ABANDON_AFTER_MINUTES)],
            )
            ->first();

        // PostgreSQL devuelve las sumas como texto, o nulo si no hay filas.
        return [
            'in_use_bytes' => (int) $sums?->in_use,
            'deleted_bytes' => (int) $sums?->deleted,
            'failed_bytes' => (int) $sums?->failed,
        ];
    }

    /** @return list<ProductionStorageFact> */
    public function usageByProduction(): array
    {
        // El join no descarta artistas borrados, para que la suma cuadre con el espacio en uso.
        $rows = Version::query()
            ->where('upload_status', UploadStatus::Verificada)
            ->join('songs', 'songs.id', '=', 'versions.song_id')
            ->join('productions', 'productions.id', '=', 'songs.production_id')
            ->join('artists', 'artists.id', '=', 'productions.artist_id')
            ->groupBy('productions.id', 'productions.name', 'artists.id', 'artists.name')
            ->toBase()
            ->select([
                'productions.id as production_id',
                'productions.name as production_name',
                'artists.id as artist_id',
                'artists.name as artist_name',
            ])
            ->selectRaw('sum(versions.size_bytes) as bytes')
            ->get();

        $usages = [];
        foreach ($rows as $row) {
            $usages[] = new ProductionStorageFact(
                productionId: $row->production_id,
                productionName: $row->production_name,
                artistId: $row->artist_id,
                artistName: $row->artist_name,
                bytes: (int) $row->bytes,
            );
        }

        return $usages;
    }

    /**
     * Cada artista cuenta en un solo grupo. `not_accepted` nombra a los primeros
     * con la invitación vencida, desde la más antigua.
     *
     * @return array{active: int, invited: int, invitation_expired: int, not_invited: int, inactive: int, not_accepted: list<array{id: string, name: string}>}
     */
    public function artists(CarbonImmutable $now): array
    {
        $artists = Artist::query()
            ->orderBy('invitation_expires_at')
            ->orderBy('id')
            ->get(['id', 'name', 'status', 'invitation_expires_at']);

        $groups = ['active' => 0, 'invited' => 0, 'invitation_expired' => 0, 'not_invited' => 0, 'inactive' => 0];
        $notAccepted = [];

        foreach ($artists as $artist) {
            $expiresAt = $artist->invitation_expires_at;
            $group = match (true) {
                $artist->status === ArtistStatus::Activo => 'active',
                $artist->status === ArtistStatus::Inactivo => 'inactive',
                // El alta no manda el correo: la invitación sale al dar acceso a una producción.
                $expiresAt === null => 'not_invited',
                $expiresAt->lte($now) => 'invitation_expired',
                default => 'invited',
            };
            $groups[$group]++;

            if ($group === 'invitation_expired' && count($notAccepted) < self::MAX_NAMES) {
                $notAccepted[] = ['id' => $artist->id, 'name' => $artist->name];
            }
        }

        return [...$groups, 'not_accepted' => $notAccepted];
    }
}
