<?php

declare(strict_types=1);

use App\Enums\PeriodType;
use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use App\Metrics\Period;
use App\Metrics\SessionFact;
use App\Metrics\SessionStats;
use Carbon\CarbonImmutable;

/*
|--------------------------------------------------------------------------
| TS-107 — Cifras de sesiones (U6-U8)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-107.md §3.4 y §4. Sin base de datos. «Ahora» es
| el lunes 14 de diciembre de 2026 a las 10:42 en Guayaquil, así que la semana
| va del 14 al 20. Medianoche en Guayaquil son las 05:00 en UTC.
|
*/

function sesionHecha(
    string $id,
    string $inicio,
    SessionStatus $estado = SessionStatus::Confirmada,
    int $minutos = 60,
    SessionAttendance $asistencia = SessionAttendance::SinResponder,
): SessionFact {
    $empieza = CarbonImmutable::parse($inicio);

    return new SessionFact(
        sessionId: $id,
        productionId: 'prod-neon',
        productionName: 'Neón',
        artistId: 'artist-pumas',
        artistName: 'Los Pumas',
        startsAt: $empieza,
        endsAt: $empieza->addMinutes($minutos),
        status: $estado,
        attendance: $asistencia,
    );
}

/**
 * @param  list<SessionFact>  $sesiones
 * @return array<string, mixed>
 */
function cifrasDeSesiones(array $sesiones, PeriodType $periodo = PeriodType::Month): array
{
    $ahora = CarbonImmutable::parse('2026-12-14T15:42:00Z');

    return SessionStats::build($sesiones, Period::containing($periodo, $ahora), $ahora);
}

/*
| U6 — Agenda de hoy
*/

it('da la agenda de hoy por hora', function (): void {
    $cifras = cifrasDeSesiones([
        // Las 23:30 de hoy en Guayaquil: en UTC ya es mañana.
        sesionHecha('a-noche', '2026-12-15T04:30:00Z'),
        sesionHecha('b-solicitada', '2026-12-14T21:00:00Z', SessionStatus::Solicitada),
        sesionHecha('c-terminada', '2026-12-14T13:00:00Z'),
        sesionHecha('d-solicitada-pasada', '2026-12-14T15:00:00Z', SessionStatus::Solicitada),
        sesionHecha('e-cancelada', '2026-12-14T18:00:00Z', SessionStatus::Cancelada),
        sesionHecha('f-rechazada', '2026-12-14T19:00:00Z', SessionStatus::Rechazada),
        // Las 23:30 de ayer en Guayaquil: en UTC ya es hoy.
        sesionHecha('g-ayer', '2026-12-14T04:30:00Z'),
        sesionHecha('h-manana', '2026-12-15T15:00:00Z'),
    ]);

    expect(array_column($cifras['today'], 'id'))->toBe(['c-terminada', 'b-solicitada', 'a-noche']);
});

it('desempata la agenda por id', function (): void {
    $cifras = cifrasDeSesiones([
        sesionHecha('b', '2026-12-14T21:00:00Z', SessionStatus::Solicitada),
        sesionHecha('a', '2026-12-14T21:00:00Z', SessionStatus::Solicitada),
    ]);

    expect(array_column($cifras['today'], 'id'))->toBe(['a', 'b']);
});

/*
| U7 — Cifras que no dependen del periodo
*/

it('cuenta las confirmadas de lunes a domingo', function (PeriodType $periodo): void {
    $cifras = cifrasDeSesiones([
        sesionHecha('domingo-anterior', '2026-12-14T04:59:00Z'),
        sesionHecha('lunes', '2026-12-14T05:00:00Z'),
        sesionHecha('domingo', '2026-12-21T04:59:00Z'),
        sesionHecha('lunes-siguiente', '2026-12-21T05:00:00Z'),
        sesionHecha('solicitada', '2026-12-16T15:00:00Z', SessionStatus::Solicitada),
    ], $periodo);

    expect($cifras['this_week'])->toBe(2);
})->with(['mes' => [PeriodType::Month], 'semana' => [PeriodType::Week]]);

it('cuenta todas las solicitudes que aún no han empezado', function (): void {
    $cifras = cifrasDeSesiones([
        sesionHecha('ahora-mismo', '2026-12-14T15:42:00Z', SessionStatus::Solicitada),
        sesionHecha('en-un-minuto', '2026-12-14T15:43:00Z', SessionStatus::Solicitada),
        sesionHecha('en-febrero', '2027-02-10T15:00:00Z', SessionStatus::Solicitada),
        sesionHecha('confirmada', '2026-12-16T15:00:00Z'),
    ]);

    expect($cifras['pending_requests'])->toBe(2);
});

it('promedia las cuatro últimas semanas completas', function (): void {
    // 20 en la primera semana y dos en los bordes: 22 entre 4, aunque haya semanas vacías.
    $sesiones = array_map(
        fn (int $i): SessionFact => sesionHecha("s{$i}", CarbonImmutable::parse('2026-11-17T05:00:00Z')->addHours($i)->toIso8601String()),
        range(1, 20),
    );

    $cifras = cifrasDeSesiones([
        ...$sesiones,
        sesionHecha('primer-instante', '2026-11-16T05:00:00Z'),
        sesionHecha('ultimo-instante', '2026-12-14T04:59:00Z'),
        // Fuera: el 15 de noviembre, la semana en curso y una solicitada.
        sesionHecha('antes', '2026-11-16T04:59:00Z'),
        sesionHecha('esta-semana', '2026-12-14T05:00:00Z'),
        sesionHecha('solicitada', '2026-12-01T15:00:00Z', SessionStatus::Solicitada),
    ]);

    expect($cifras['weekly_average'])->toEqual(5.5);
});

/*
| U8 — Cifras del periodo
*/

it('suma las horas y la asistencia del periodo', function (PeriodType $periodo, float $horas, array $asistencia): void {
    $cifras = cifrasDeSesiones([
        sesionHecha('noviembre', '2026-12-01T04:59:00Z', minutos: 600, asistencia: SessionAttendance::Asistira),
        sesionHecha('pasada', '2026-12-02T15:00:00Z', minutos: 120, asistencia: SessionAttendance::NoAsistira),
        sesionHecha('de-hoy', '2026-12-14T13:00:00Z', minutos: 90, asistencia: SessionAttendance::Asistira),
        sesionHecha('futura', '2026-12-18T15:00:00Z', minutos: 60, asistencia: SessionAttendance::Asistira),
        sesionHecha('ultimo-dia', '2027-01-01T04:00:00Z', minutos: 120),
        sesionHecha('enero', '2027-01-01T05:00:00Z', minutos: 600),
        sesionHecha('solicitada', '2026-12-17T15:00:00Z', SessionStatus::Solicitada, 600, SessionAttendance::Asistira),
        sesionHecha('cancelada', '2026-12-17T15:00:00Z', SessionStatus::Cancelada, 600, SessionAttendance::Asistira),
    ], $periodo);

    expect($cifras['studio_hours'])->toEqual($horas)
        ->and($cifras['attendance'])->toBe($asistencia);
})->with([
    'mes' => [PeriodType::Month, 6.5, ['sin_responder' => 1, 'asistira' => 2, 'no_asistira' => 1]],
    'semana' => [PeriodType::Week, 2.5, ['sin_responder' => 0, 'asistira' => 2, 'no_asistira' => 0]],
]);
