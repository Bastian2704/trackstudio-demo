<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ArtistStatus;
use App\Enums\Role;
use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use App\Models\Production;
use App\Models\StudioSession;
use App\Models\User;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class StudioSessionService
{
    private const OVERLAP = 'El horario se superpone con otra sesión confirmada.';

    private const EXCLUSION_VIOLATION = '23P01';

    private const REQUEST_NOTICE_HOURS = 4;

    private const ARTIST_CANCEL_NOTICE_HOURS = 36;

    private const REQUEST_TOO_LATE = 'Las sesiones se solicitan con al menos 4 horas de antelación.';

    private const CANCEL_TOO_LATE = 'Solo puedes cancelar con al menos 36 horas de antelación. Para cancelar antes, contacta con el estudio.';

    public function __construct(private NotificationService $notifications) {}

    /**
     * El productor ve todo. El artista ve completas las sesiones de sus producciones y,
     * de las confirmadas ajenas, solo la franja que ocupan.
     *
     * @return array{sessions: Collection<int, StudioSession>, busy: list<array{starts_at: string, ends_at: string}>}
     */
    public function calendarFor(StatelessUserContract $user, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $enRango = fn (): Builder => StudioSession::query()
            ->where('starts_at', '<', $to->utc())
            ->where('ends_at', '>', $from->utc())
            ->orderBy('starts_at')
            ->orderBy('id');

        if (! $this->isArtist($user)) {
            return ['sessions' => $enRango()->with(self::relations())->get(), 'busy' => []];
        }

        $propias = Production::query()->accessibleBy((string) $user->getAuthIdentifier())->pluck('id');

        // Sin ningún acceso vigente tampoco se enseña la ocupación del estudio.
        if ($propias->isEmpty()) {
            return ['sessions' => new Collection, 'busy' => []];
        }

        $ocupadas = $enRango()
            ->whereNotIn('production_id', $propias)
            ->where('status', SessionStatus::Confirmada->value)
            ->get(['starts_at', 'ends_at'])
            ->map(fn (StudioSession $session): array => [
                'starts_at' => $session->starts_at->toIso8601String(),
                'ends_at' => $session->ends_at->toIso8601String(),
            ])
            ->values()
            ->all();

        return [
            'sessions' => $enRango()->whereIn('production_id', $propias)->with(self::relations())->get(),
            'busy' => $ocupadas,
        ];
    }

    /**
     * El productor registra en `confirmada`; el artista solicita en `solicitada` y, como la
     * pidió él, ya cuenta como que asistirá.
     *
     * @param  array{production_id: string, starts_at: string, ends_at: string, notes?: ?string}  $datos
     */
    public function createSession(StatelessUserContract $user, array $datos): StudioSession
    {
        $esArtista = $this->isArtist($user);

        if ($esArtista) {
            $this->ensureArtistCanUse($user, $datos['production_id']);
        }

        $horario = $this->scheduleFrom($datos);

        if ($esArtista) {
            $this->ensureNotice($horario['starts_at'], self::REQUEST_NOTICE_HOURS, self::REQUEST_TOO_LATE);
        }

        // Una solicitud encima de una confirmada nunca se podría confirmar.
        $this->ensureSlotIsFree($horario['starts_at'], $horario['ends_at']);

        $usuario = User::firstOrCreate(['auth0_sub' => $user->getAuthIdentifier()]);

        $session = $this->withoutOverlap(fn (): StudioSession => StudioSession::query()->create([
            ...$horario,
            'status' => $esArtista ? SessionStatus::Solicitada : SessionStatus::Confirmada,
            'artist_attendance' => $esArtista ? SessionAttendance::Asistira : SessionAttendance::SinResponder,
            'created_by' => $usuario->id,
        ]));

        $session->load(self::relations());

        // La sesión que registra el productor ya nace confirmada: no hay a quién avisar.
        if ($esArtista) {
            $this->notifications->sessionRequested($session);
        }

        return $session;
    }

    /**
     * @param  array{production_id: string, starts_at: string, ends_at: string, notes?: ?string}  $datos
     */
    public function updateSession(StatelessUserContract $user, StudioSession $session, array $datos): StudioSession
    {
        $this->withoutOverlap(function () use ($user, $session, $datos): void {
            $actual = $this->lockedRow($session);
            $esArtista = $this->isArtist($user);

            if ($actual->status === SessionStatus::Cancelada) {
                throw ValidationException::withMessages(['status' => 'No se puede editar una sesión cancelada.']);
            }

            if ($actual->status === SessionStatus::Rechazada) {
                throw ValidationException::withMessages(['status' => 'No se puede editar una solicitud rechazada.']);
            }

            if ($esArtista) {
                if ($actual->status !== SessionStatus::Solicitada) {
                    throw ValidationException::withMessages(['status' => 'Solo puedes editar una solicitud pendiente.']);
                }

                $this->ensureArtistCanUse($user, $datos['production_id']);
            } elseif ($actual->status === SessionStatus::Solicitada && $datos['production_id'] !== $actual->production_id) {
                // La solicitud es del artista que la pidió: en otra producción, sus avisos irían a otro artista.
                throw ValidationException::withMessages(['production_id' => 'No se puede cambiar la producción de una solicitud pendiente.']);
            }

            $horario = $this->scheduleFrom($datos);

            if ($esArtista) {
                $this->ensureNotice($horario['starts_at'], self::REQUEST_NOTICE_HOURS, self::REQUEST_TOO_LATE);
            }

            // Si la edita el productor, una solicitud no ocupa franja hasta que la confirma.
            if ($esArtista || $actual->status === SessionStatus::Confirmada) {
                $this->ensureSlotIsFree($horario['starts_at'], $horario['ends_at'], (string) $actual->getKey());
            }

            $cambios = $horario;

            // Al editar su solicitud, el artista dice cuándo puede ir. Si el productor mueve la
            // sesión, la respuesta anterior deja de valer; las horas se comparan como instantes
            // para que el mismo momento con otro offset no cuente como cambio.
            if ($esArtista) {
                $cambios['artist_attendance'] = SessionAttendance::Asistira;
            } elseif (
                ! $horario['starts_at']->eq($actual->starts_at)
                || ! $horario['ends_at']->eq($actual->ends_at)
                || $horario['production_id'] !== $actual->production_id
            ) {
                $cambios['artist_attendance'] = SessionAttendance::SinResponder;
            }

            $actual->update($cambios);
        });

        return $session->refresh()->load(self::relations());
    }

    public function cancelSession(StatelessUserContract $user, StudioSession $session): StudioSession
    {
        DB::transaction(function () use ($user, $session): void {
            $actual = $this->lockedRow($session);

            if ($actual->status === SessionStatus::Cancelada) {
                throw ValidationException::withMessages(['status' => 'La sesión ya está cancelada.']);
            }

            if ($actual->status === SessionStatus::Rechazada) {
                throw ValidationException::withMessages(['status' => 'No se puede cancelar una solicitud rechazada.']);
            }

            $esArtista = $this->isArtist($user);

            // Si el productor pudiera cancelarla, «cancelada» no diría quién la retiró.
            if (! $esArtista && $actual->status === SessionStatus::Solicitada) {
                throw ValidationException::withMessages(['status' => 'Una solicitud se rechaza, no se cancela.']);
            }

            if ($esArtista) {
                $this->ensureNotice($actual->starts_at, self::ARTIST_CANCEL_NOTICE_HOURS, self::CANCEL_TOO_LATE);
            }

            $actual->update([
                'status' => SessionStatus::Cancelada,
                'cancelled_at' => now(),
            ]);
        });

        return $session->refresh()->load(self::relations());
    }

    /** Sin antelación ni solapes: rechazar nunca ocupa el calendario. */
    public function rejectSession(StudioSession $session, ?string $reason): StudioSession
    {
        DB::transaction(function () use ($session, $reason): void {
            $actual = $this->lockedRow($session);

            if ($actual->status !== SessionStatus::Solicitada) {
                throw ValidationException::withMessages(['status' => 'Solo se puede rechazar una solicitud.']);
            }

            $actual->update([
                'status' => SessionStatus::Rechazada,
                'rejected_at' => now(),
                'rejection_reason' => $reason,
            ]);
        });

        $session->refresh()->load(self::relations());
        $this->notifications->sessionRejected($session);

        return $session;
    }

    /** Sin antelación: el productor puede dejar constancia de una solicitud que ya empezó. */
    public function confirmSession(StudioSession $session): StudioSession
    {
        $this->withoutOverlap(function () use ($session): void {
            $actual = $this->lockedRow($session);

            if ($actual->status !== SessionStatus::Solicitada) {
                throw ValidationException::withMessages(['status' => 'Solo se puede confirmar una solicitud.']);
            }

            $this->ensureProductionIsBookable($actual->production_id);
            $this->ensureSlotIsFree($actual->starts_at, $actual->ends_at, (string) $actual->getKey());

            $actual->update(['status' => SessionStatus::Confirmada]);
        });

        $session->refresh()->load(self::relations());
        $this->notifications->sessionConfirmed($session);

        return $session;
    }

    /** Sin antelación mínima: un aviso tardío es mejor que ninguno. */
    public function respondAttendance(StudioSession $session, SessionAttendance $attendance): StudioSession
    {
        DB::transaction(function () use ($session, $attendance): void {
            $actual = $this->lockedRow($session);

            // Una solicitud ya cuenta como «asistirá»; para retirarla está la cancelación.
            if ($actual->status !== SessionStatus::Confirmada) {
                throw ValidationException::withMessages(['status' => 'Solo se responde a una sesión confirmada.']);
            }

            if ($actual->starts_at->lte(now())) {
                throw ValidationException::withMessages(['starts_at' => 'La sesión ya empezó.']);
            }

            $actual->update(['artist_attendance' => $attendance]);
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
        $this->ensureProductionIsBookable($datos['production_id']);

        return [
            'production_id' => $datos['production_id'],
            'starts_at' => CarbonImmutable::parse($datos['starts_at'])->utc(),
            'ends_at' => CarbonImmutable::parse($datos['ends_at'])->utc(),
            'notes' => $datos['notes'] ?? null,
        ];
    }

    /** Una producción borrada da 404; la de un artista inactivo, 422. */
    private function ensureProductionIsBookable(string $productionId): void
    {
        $production = Production::query()->with('artist')->findOrFail($productionId);

        if ($production->artist?->status === ArtistStatus::Inactivo) {
            throw ValidationException::withMessages([
                'production_id' => 'No se puede agendar una sesión para un artista inactivo.',
            ]);
        }
    }

    /** La producción del cuerpo no pasa por la Policy: sin acceso vigente, 403 como cualquier recurso ajeno. */
    private function ensureArtistCanUse(StatelessUserContract $user, string $productionId): void
    {
        $tieneAcceso = Production::query()
            ->whereKey($productionId)
            ->accessibleBy((string) $user->getAuthIdentifier())
            ->exists();

        if (! $tieneAcceso) {
            throw new AuthorizationException;
        }
    }

    /** El límite exacto es válido. */
    private function ensureNotice(CarbonImmutable $inicio, int $horas, string $mensaje): void
    {
        if ($inicio->lt(now()->addHours($horas))) {
            throw ValidationException::withMessages(['starts_at' => $mensaje]);
        }
    }

    private function isArtist(StatelessUserContract $user): bool
    {
        return $user->getAttribute('role') === Role::Artista;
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
