<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ArtistStatus;
use App\Enums\SessionStatus;
use App\Models\Production;
use App\Models\StudioSession;
use App\Models\User;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class StudioSessionService
{
    private const OVERLAP = 'El horario se superpone con otra sesión confirmada.';

    private const EXCLUSION_VIOLATION = '23P01';

    /** @return Collection<int, StudioSession> */
    public function listInRange(CarbonImmutable $from, CarbonImmutable $to): Collection
    {
        return StudioSession::query()
            ->where('starts_at', '<', $to->utc())
            ->where('ends_at', '>', $from->utc())
            ->with(self::relations())
            ->orderBy('starts_at')
            ->orderBy('id')
            ->get();
    }

    /**
     * @param  array{production_id: string, starts_at: string, ends_at: string, notes?: ?string}  $datos
     */
    public function createSession(StatelessUserContract $productor, array $datos): StudioSession
    {
        $horario = $this->scheduleFrom($datos);
        $this->ensureSlotIsFree($horario['starts_at'], $horario['ends_at']);

        $usuario = User::firstOrCreate(['auth0_sub' => $productor->getAuthIdentifier()]);

        $session = $this->withoutOverlap(fn (): StudioSession => StudioSession::query()->create([
            ...$horario,
            'status' => SessionStatus::Confirmada,
            'created_by' => $usuario->id,
        ]));

        return $session->load(self::relations());
    }

    /**
     * @param  array{production_id: string, starts_at: string, ends_at: string, notes?: ?string}  $datos
     */
    public function updateSession(StudioSession $session, array $datos): StudioSession
    {
        $this->withoutOverlap(function () use ($session, $datos): void {
            $actual = $this->lockedRow($session);

            if ($actual->status === SessionStatus::Cancelada) {
                throw ValidationException::withMessages(['status' => 'No se puede editar una sesión cancelada.']);
            }

            $horario = $this->scheduleFrom($datos);

            if ($actual->status === SessionStatus::Confirmada) {
                $this->ensureSlotIsFree($horario['starts_at'], $horario['ends_at'], (string) $actual->getKey());
            }

            $actual->update($horario);
        });

        return $session->refresh()->load(self::relations());
    }

    public function cancelSession(StudioSession $session): StudioSession
    {
        DB::transaction(function () use ($session): void {
            $actual = $this->lockedRow($session);

            if ($actual->status === SessionStatus::Cancelada) {
                throw ValidationException::withMessages(['status' => 'La sesión ya está cancelada.']);
            }

            $actual->update([
                'status' => SessionStatus::Cancelada,
                'cancelled_at' => now(),
            ]);
        });

        return $session->refresh()->load(self::relations());
    }

    /** El estado se decide con la fila bloqueada: otra petición pudo cambiarla tras cargar el modelo. */
    private function lockedRow(StudioSession $session): StudioSession
    {
        return StudioSession::query()->lockForUpdate()->findOrFail($session->getKey());
    }

    /**
     * Las fechas pasan a UTC: al guardarlas, Eloquent descarta el offset.
     *
     * @param  array{production_id: string, starts_at: string, ends_at: string, notes?: ?string}  $datos
     * @return array{production_id: string, starts_at: CarbonImmutable, ends_at: CarbonImmutable, notes: ?string}
     */
    private function scheduleFrom(array $datos): array
    {
        $production = Production::query()->with('artist')->findOrFail($datos['production_id']);

        if ($production->artist?->status === ArtistStatus::Inactivo) {
            throw ValidationException::withMessages([
                'production_id' => 'No se puede agendar una sesión para un artista inactivo.',
            ]);
        }

        return [
            'production_id' => $datos['production_id'],
            'starts_at' => CarbonImmutable::parse($datos['starts_at'])->utc(),
            'ends_at' => CarbonImmutable::parse($datos['ends_at'])->utc(),
            'notes' => $datos['notes'] ?? null,
        ];
    }

    private function ensureSlotIsFree(CarbonImmutable $inicio, CarbonImmutable $fin, ?string $ignorar = null): void
    {
        $ocupado = StudioSession::query()
            ->where('status', SessionStatus::Confirmada->value)
            ->where('starts_at', '<', $fin)
            ->where('ends_at', '>', $inicio)
            ->when($ignorar !== null, fn ($query) => $query->whereKeyNot($ignorar))
            ->exists();

        if ($ocupado) {
            throw ValidationException::withMessages(['starts_at' => self::OVERLAP]);
        }
    }

    /**
     * Dos escrituras concurrentes pueden pasar `ensureSlotIsFree`; la restricción de
     * exclusión rechaza la segunda. La transacción la envuelve en un savepoint para que
     * el fallo no deje abortada una transacción exterior.
     *
     * @template T
     *
     * @param  Closure(): T  $guardar
     * @return T
     */
    private function withoutOverlap(Closure $guardar): mixed
    {
        try {
            return DB::transaction($guardar);
        } catch (QueryException $exception) {
            if ($exception->getCode() !== self::EXCLUSION_VIOLATION) {
                throw $exception;
            }

            throw ValidationException::withMessages(['starts_at' => self::OVERLAP]);
        }
    }

    /**
     * La producción y el artista se cargan aunque estén borrados: sus sesiones son historial.
     *
     * @return array<string, Closure>
     */
    private static function relations(): array
    {
        return [
            'production' => fn ($production) => $production->withTrashed(),
            'production.artist' => fn ($artista) => $artista->withTrashed(),
            'creator.artist' => fn ($artista) => $artista->withTrashed(),
        ];
    }
}
