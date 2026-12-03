<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ArtistStatus;
use App\Enums\ProductionFormat;
use App\Enums\Role;
use App\Enums\SessionStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Version;
use Auth0\Laravel\Users\StatelessUserContract;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class ProductionService
{
    /**
     * Listado por rol donde el productor ve todas y el artista, solo las
     * de acceso efectivo.
     *
     * @return LengthAwarePaginator<int, Production>
     */
    public function listFor(StatelessUserContract $user, int $perPage = 15): LengthAwarePaginator
    {
        $query = Production::query();

        if ($user->getAttribute('role') !== Role::Productor) {
            $query->accessibleBy((string) $user->getAuthIdentifier());
        }

        return $query
            ->with(['artist' => fn ($artista) => $artista->withTrashed()])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * @param  array{artist_id: string, name: string, format: string, due_date?: ?string}  $datos
     */
    public function createProduction(array $datos): Production
    {
        $artist = Artist::query()->findOrFail($datos['artist_id']);
        if ($artist->status === ArtistStatus::Inactivo) {
            throw ValidationException::withMessages(['artist_id' => 'No se puede registrar una producción para un artista inactivo.']);
        }

        $production = Production::query()->create([
            'artist_id' => (string) $artist->getKey(),
            'name' => $datos['name'],
            'format' => $datos['format'],
            'due_date' => $datos['due_date'] ?? null,
        ]);

        return $production->refresh();
    }

    /**
     * Sin `due_date` en los datos, la fecha se conserva; con `null` se borra
     *
     * @param  array{name: string, format: string, due_date?: ?string}  $datos
     */
    public function updateProduction(Production $production, array $datos): Production
    {
        $format = ProductionFormat::from($datos['format']);
        $maxSongs = $format->maxSongs();

        if ($format !== $production->format && $maxSongs !== null) {
            $songsCount = $production->songs()->count();

            if ($songsCount > $maxSongs) {
                throw ValidationException::withMessages([
                    'format' => sprintf(
                        'La producción tiene %d canciones y un %s admite como máximo %d.',
                        $songsCount,
                        $format->label(),
                        $maxSongs,
                    ),
                ]);
            }
        }

        $cambios = ['name' => $datos['name'], 'format' => $datos['format']];
        if (array_key_exists('due_date', $datos)) {
            $cambios['due_date'] = $datos['due_date'];
        }

        $production->update($cambios);

        return $production->refresh();
    }

    public function deleteProduction(Production $production): void
    {
        DB::transaction(function () use ($production): void {
            Version::query()
                ->whereIn('song_id', $production->songs()->select('id'))
                ->delete();

            $production->songs()->delete();

            // Una producción borrada ya no se puede editar: sus sesiones futuras se cancelan para liberar esos horarios sin cancelarlas una a una.
            $production->studioSessions()
                ->whereIn('status', [SessionStatus::Confirmada->value, SessionStatus::Solicitada->value])
                ->where('starts_at', '>', now())
                ->update(['status' => SessionStatus::Cancelada->value, 'cancelled_at' => now()]);

            $production->delete();
        });
    }
}
