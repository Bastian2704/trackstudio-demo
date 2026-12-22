<?php

declare(strict_types=1);

namespace App\Metrics;

use App\Enums\PeriodType;
use App\Enums\SessionStatus;
use App\Models\StudioSession;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/** Lee las sesiones y las convierte en hechos. */
final class SessionFactsReader
{
    /**
     * Las que usa SessionStats: las confirmadas del periodo, de esta semana y de
     * las semanas de la media, y las solicitudes futuras.
     *
     * @return list<SessionFact>
     */
    public function forStats(Period $period, CarbonImmutable $now): array
    {
        $week = Period::containing(PeriodType::Week, $now);
        $from = $period->start->min($week->start->subWeeks(SessionStats::AVERAGE_WEEKS));
        $to = $period->end->max($week->end)->addDay();

        return $this->facts(StudioSession::query()
            ->where(fn (Builder $query) => $query
                ->where('status', SessionStatus::Confirmada)
                ->where('starts_at', '>=', $from->utc())
                ->where('starts_at', '<', $to->utc()))
            ->orWhere(fn (Builder $query) => $this->pending($query, $now)));
    }

    /** @return list<SessionFact> */
    public function futureRequests(CarbonImmutable $now): array
    {
        return $this->facts($this->pending(StudioSession::query(), $now));
    }

    public function countConfirmed(Period $period): int
    {
        return StudioSession::query()
            ->where('status', SessionStatus::Confirmada)
            ->where('starts_at', '>=', $period->start->utc())
            ->where('starts_at', '<', $period->end->addDay()->utc())
            ->count();
    }

    /**
     * @param  Builder<StudioSession>  $query
     * @return Builder<StudioSession>
     */
    private function pending(Builder $query, CarbonImmutable $now): Builder
    {
        return $query->where('status', SessionStatus::Solicitada)->where('starts_at', '>', $now->utc());
    }

    /**
     * @param  Builder<StudioSession>  $query
     * @return list<SessionFact>
     */
    private function facts(Builder $query): array
    {
        $sessions = $query
            ->select(['id', 'production_id', 'starts_at', 'ends_at', 'status', 'artist_attendance'])
            // Con borrados: la sesión ocupó el estudio aunque su producción ya no exista.
            ->with([
                'production' => fn ($query) => $query->withTrashed()->select(['id', 'artist_id', 'name']),
                'production.artist' => fn ($query) => $query->withTrashed()->select(['id', 'name']),
            ])
            ->get();

        $facts = [];
        foreach ($sessions as $session) {
            $production = $session->production;
            $facts[] = new SessionFact(
                sessionId: $session->id,
                productionId: $production->id,
                productionName: $production->name,
                artistId: $production->artist->id,
                artistName: $production->artist->name,
                startsAt: $session->starts_at,
                endsAt: $session->ends_at,
                status: $session->status,
                attendance: $session->artist_attendance,
            );
        }

        return $facts;
    }
}
