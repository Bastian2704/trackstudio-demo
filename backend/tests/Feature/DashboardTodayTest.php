<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Enums\UploadStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-107 — Para hoy: GET /api/v1/dashboard/today (F1-F6)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-107.md §3.5 y §4. Los helpers están en
| tests/Pest.php, secciones TS-105 a TS-107. «Ahora» es el lunes 14 de
| diciembre de 2026 a las 10:42 en Guayaquil.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/** Con acceso vigente a «Primera toma», que no da ningún otro pendiente. */
function artistaConInvitacionQueVence(string $nombre, ?string $vence, ArtistStatus $estado = ArtistStatus::Invitado): Artist
{
    $artista = Artist::factory()->create([
        'name' => $nombre,
        'status' => $estado,
        'invitation_expires_at' => $vence === null ? null : CarbonImmutable::parse($vence),
    ]);
    crearAcceso(produccionDeInvitado($artista, 'Primera toma'));

    return $artista;
}

function produccionDeInvitado(Artist $artista, string $nombre): Production
{
    return Production::factory()->create(['artist_id' => $artista->id, 'name' => $nombre, 'due_date' => null]);
}

/** @return list<string> */
function tiposPendientes(): array
{
    return array_column(consultarParaHoy()['pending'], 'type');
}

/*
| F1 — Forma exacta
*/

it('da la forma exacta con un pendiente de cada tipo', function () {
    $raices = produccionConAvance('Raíces', '2026-12-12', 9, 7, '2026-10-26T15:00:00Z');

    $marea = produccionDeMetricas(['name' => 'Marea alta']);
    $mar = cancionDeMetricas($marea, 1, 'Mar adentro');
    decididaDeMetricas($mar, 1, 'cambios_pedidos', '2026-12-09T19:00:00Z', 31);
    verificadaDeMetricas($mar, 2, '2026-12-10T14:00:00Z');

    $neon = produccionDeMetricas(['name' => 'Neón']);
    $faro = cancionDeMetricas($neon, 1, 'Faro');
    decididaDeMetricas($faro, 3, 'cambios_pedidos', '2026-12-12T15:00:00Z', 31);

    $luz = produccionDeMetricas(['name' => 'Luz']);
    $sesion = crearSesion($luz, '2026-12-15T00:00:00Z', '2026-12-15T02:00:00Z', 'solicitada', asistencia: 'asistira');

    $marco = artistaConInvitacionQueVence('Marco Ríos', '2026-12-11T15:00:00Z');

    $persona = fn (Artist $artista): array => ['id' => $artista->id, 'name' => $artista->name];

    // `toEqual`: 31.0 viaja como 31 en el JSON.
    expect(consultarParaHoy())->toEqual([
        'period' => ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        'pending' => [
            [
                'type' => 'delivery',
                'production' => ['id' => $raices->id, 'name' => 'Raíces'],
                'artist' => $persona($raices->artist),
                'state' => 'overdue',
                'due_date' => '2026-12-12',
                'estimated_finish' => '2026-12-28',
                'songs_total' => 9,
                'songs_pending' => 2,
            ],
            [
                'type' => 'review_overdue',
                'production' => ['id' => $marea->id, 'name' => 'Marea alta'],
                'artist' => $persona($marea->artist),
                'song' => ['id' => $mar->id, 'name' => 'Mar adentro'],
                'version_number' => 2,
                'waiting_since' => '2026-12-10T14:00:00+00:00',
            ],
            [
                'type' => 'changes_requested',
                'production' => ['id' => $neon->id, 'name' => 'Neón'],
                'artist' => $persona($neon->artist),
                'song' => ['id' => $faro->id, 'name' => 'Faro'],
                'version_number' => 3,
                'decided_at' => '2026-12-12T15:00:00+00:00',
            ],
            [
                'type' => 'session_request',
                'production' => ['id' => $luz->id, 'name' => 'Luz'],
                'artist' => $persona($luz->artist),
                'session' => ['id' => $sesion, 'starts_at' => '2026-12-15T00:00:00+00:00', 'ends_at' => '2026-12-15T02:00:00+00:00'],
            ],
            [
                'type' => 'invitation_expired',
                'production' => ['id' => $marco->productions()->sole()->id, 'name' => 'Primera toma'],
                'artist' => $persona($marco),
                'expired_at' => '2026-12-11T15:00:00+00:00',
            ],
        ],
        'waiting' => [
            'artist' => ['hours' => 31, 'inputs' => 2, 'share' => 62],
            'producer' => ['hours' => 19, 'inputs' => 1, 'share' => 38],
        ],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('mantiene la forma con el estudio vacío', function () {
    $vacia = ['hours' => null, 'inputs' => 0, 'share' => null];

    expect(consultarParaHoy())->toBe([
        'period' => ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        'pending' => [],
        'waiting' => ['artist' => $vacia, 'producer' => $vacia],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

/*
| F2 — Se resuelve solo
*/

it('quita el pendiente al resolverse', function (string $caso, string $tipo) {
    $cancion = cancionDeMetricas(produccionDeMetricas(['due_date' => $tipo === 'delivery' ? '2026-12-12' : null]));

    $resolver = match ($caso) {
        'se aprueba lo que falta' => fn () => decididaDeMetricas($cancion, 1, 'aprobada', '2026-12-14T15:00:00Z'),
        'el artista decide' => (function () use ($cancion): Closure {
            $version = verificadaDeMetricas($cancion, 1, '2026-12-10T15:00:00Z');

            return fn () => decidirVersion($version);
        })(),
        'se verifica una versión nueva' => (function () use ($cancion): Closure {
            decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-12-12T15:00:00Z');

            return fn () => verificadaDeMetricas($cancion, 2, '2026-12-14T15:00:00Z');
        })(),
        'se confirma', 'se rechaza' => (function () use ($cancion, $caso): Closure {
            $id = crearSesion($cancion->production, '2026-12-17T15:00:00Z', '2026-12-17T17:00:00Z', 'solicitada');
            $cambios = $caso === 'se confirma' ? ['status' => 'confirmada'] : ['status' => 'rechazada', 'rejected_at' => now()];

            return fn () => DB::table('studio_sessions')->where('id', $id)->update($cambios);
        })(),
        'se renueva', 'se acepta', 'se revoca', 'se borra su producción' => (function () use ($caso): Closure {
            $artista = artistaConInvitacionQueVence('Marco Ríos', '2026-12-11T15:00:00Z');

            return fn () => match ($caso) {
                'se renueva' => $artista->update(['invitation_expires_at' => now()->addDays(7)]),
                'se acepta' => $artista->update(['status' => ArtistStatus::Activo]),
                'se revoca' => $artista->accesses()->update(['revoked_at' => now()]),
                'se borra su producción' => $artista->productions()->sole()->delete(),
            };
        })(),
    };

    expect(tiposPendientes())->toBe([$tipo]);

    $resolver();

    expect(tiposPendientes())->toBe([]);
})->with([
    'entrega' => ['se aprueba lo que falta', 'delivery'],
    'revisión' => ['el artista decide', 'review_overdue'],
    'cambios' => ['se verifica una versión nueva', 'changes_requested'],
    'solicitud confirmada' => ['se confirma', 'session_request'],
    'solicitud rechazada' => ['se rechaza', 'session_request'],
    'invitación renovada' => ['se renueva', 'invitation_expired'],
    'invitación aceptada' => ['se acepta', 'invitation_expired'],
    'invitación con el acceso revocado' => ['se revoca', 'invitation_expired'],
    'invitación a una producción borrada' => ['se borra su producción', 'invitation_expired'],
]);

/*
| F3 — Solo cuentan las versiones verificadas
*/

it('mantiene los cambios pedidos hasta que la versión nueva se verifica', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-12-12T15:00:00Z');
    $nueva = Version::factory()->create(['song_id' => $cancion->id, 'version_number' => 2]);

    expect(tiposPendientes())->toBe(['changes_requested']);

    $nueva->forceFill([
        'upload_status' => UploadStatus::Verificada,
        'etag' => md5('v2'),
        'verified_at' => now(),
        'duration_ms' => 180_000,
    ])->save();

    expect(tiposPendientes())->toBe([]);
});

/*
| F4 — Esperas
*/

it('da la misma espera al artista que su indicador', function (string $periodo, float $productor, int $tramos) {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-12-01T12:00:00Z', 1.04);
    // 24 h y 6 h hasta la versión siguiente. Hasta la última serían muchas más.
    decididaDeMetricas($cancion, 2, 'cambios_pedidos', '2026-12-03T12:00:00Z', 24);
    $tercera = verificadaDeMetricas($cancion, 3, '2026-12-03T18:00:00Z');
    decidirVersion($tercera, 'cambios_pedidos', null, CarbonImmutable::parse('2026-12-14T10:00:00Z'));
    verificadaDeMetricas($cancion, 4, '2026-12-14T12:00:00Z');

    $espera = consultarParaHoy($periodo)['waiting'];
    $indicador = indicadorDeKpis(consultarKpis($periodo), 'artist_response_time');

    expect($indicador['value'])->not->toBeNull()
        ->and($espera['artist']['hours'])->toEqual($indicador['value'])
        ->and($espera['artist']['inputs'])->toBe($indicador['inputs'])
        ->and($espera['producer']['hours'])->toEqual($productor)
        ->and($espera['producer']['inputs'])->toBe($tramos);
})->with([
    'mes' => ['month', 10.7, 3],
    'semana' => ['week', 2.0, 1],
]);

it('mide la espera al productor hasta la siguiente versión vigente', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-12-01T12:00:00Z');
    verificadaDeMetricas($cancion, 2, '2026-12-01T14:00:00Z')->delete();
    Version::factory()->create(['song_id' => $cancion->id, 'version_number' => 3]);
    verificadaDeMetricas($cancion, 4, '2026-12-01T22:00:00Z');

    // Tras una aprobación nadie esperaba al productor: su versión nueva no es una respuesta.
    $aprobada = cancionDeMetricas($cancion->production, 2);
    decididaDeMetricas($aprobada, 1, 'aprobada', '2026-12-02T12:00:00Z');
    verificadaDeMetricas($aprobada, 2, '2026-12-04T12:00:00Z');

    expect(consultarParaHoy()['waiting']['producer'])->toEqual(['hours' => 10, 'inputs' => 1, 'share' => 91]);
});

it('no cambia los pendientes con el periodo', function () {
    // De noviembre: con un filtro por periodo desaparecería.
    decididaDeMetricas(cancionDeMetricas(produccionDeMetricas()), 1, 'cambios_pedidos', '2026-11-10T15:00:00Z');

    $mes = consultarParaHoy('month');
    $semana = consultarParaHoy('week');

    expect($mes['pending'])->toHaveCount(1)
        ->and($semana['pending'])->toBe($mes['pending'])
        ->and($semana['period'])->toBe(['type' => 'week', 'start' => '2026-12-14', 'end' => '2026-12-20']);
});

/*
| F5 — Lo borrado
*/

it('no avisa de lo borrado', function (string $borrar) {
    $produccion = produccionDeMetricas(['due_date' => $borrar === 'producción' ? '2026-12-12' : null]);
    $cancion = cancionDeMetricas($produccion);
    decididaDeMetricas($cancion, 1, 'aprobada', '2026-12-01T15:00:00Z');
    $version = decididaDeMetricas($cancion, 2, 'cambios_pedidos', '2026-12-12T15:00:00Z');
    verificadaDeMetricas(cancionDeMetricas($produccion, 2), 1, '2026-12-10T15:00:00Z');
    $artista = artistaConInvitacionQueVence('Marco Ríos', '2026-12-11T15:00:00Z');

    $antes = tiposPendientes();

    match ($borrar) {
        'producción' => $produccion->delete(),
        'canción' => $cancion->delete(),
        'versión' => $version->delete(),
        'artista' => $artista->delete(),
    };

    $quitados = match ($borrar) {
        'producción' => ['delivery', 'review_overdue', 'changes_requested'],
        'canción', 'versión' => ['changes_requested'],
        'artista' => ['invitation_expired'],
    };

    expect($antes)->toContain(...$quitados)
        ->and(tiposPendientes())->toBe(array_values(array_diff($antes, $quitados)));
})->with(['producción', 'canción', 'versión', 'artista']);

it('mantiene la solicitud de una producción borrada', function () {
    $produccion = produccionDeMetricas(['name' => 'Luz']);
    crearSesion($produccion, '2026-12-17T15:00:00Z', '2026-12-17T17:00:00Z', 'solicitada');
    $artista = $produccion->artist;
    $produccion->delete();
    $artista->delete();

    $pendientes = consultarParaHoy()['pending'];

    expect(array_column($pendientes, 'type'))->toBe(['session_request'])
        ->and($pendientes[0]['production']['name'])->toBe('Luz')
        ->and($pendientes[0]['artist']['name'])->toBe($artista->name);
});

/*
| F6 — Invitaciones y solicitudes
*/

it('avisa solo de las invitaciones vencidas', function (?string $vence, string $estado, bool $avisa) {
    artistaConInvitacionQueVence('Marco Ríos', $vence, ArtistStatus::from($estado));

    expect(tiposPendientes())->toBe($avisa ? ['invitation_expired'] : []);
})->with([
    'vence ahora mismo' => ['2026-12-14T15:42:00Z', 'invitado', true],
    'vence en un minuto' => ['2026-12-14T15:43:00Z', 'invitado', false],
    'sin invitación enviada' => [null, 'invitado', false],
    'activo' => ['2026-12-11T15:00:00Z', 'activo', false],
    'inactivo' => ['2026-12-11T15:00:00Z', 'inactivo', false],
]);

it('enlaza la invitación con la producción de su acceso vigente más reciente', function () {
    $artista = Artist::factory()->create([
        'status' => ArtistStatus::Invitado,
        'invitation_expires_at' => CarbonImmutable::parse('2026-12-11T15:00:00Z'),
    ]);
    $dar = function (string $nombre, string $cuando, ?string $revocado = null) use ($artista): Production {
        $produccion = produccionDeInvitado($artista, $nombre);
        crearAcceso($produccion, ['granted_at' => $cuando, 'revoked_at' => $revocado]);

        return $produccion;
    };
    $reciente = $dar('Reciente', '2026-12-04T15:00:00Z');
    $dar('Antigua', '2026-12-01T15:00:00Z');
    $dar('Revocada', '2026-12-05T15:00:00Z', '2026-12-06T15:00:00Z');
    $dar('Borrada', '2026-12-07T15:00:00Z')->delete();

    $producciones = fn (): array => array_column(array_column(consultarParaHoy()['pending'], 'production'), 'name');

    expect($producciones())->toBe(['Reciente']);

    $reciente->delete();

    expect($producciones())->toBe(['Antigua']);
});

it('avisa solo de las solicitudes que no han empezado', function (string $inicio, string $estado, bool $avisa) {
    crearSesion(produccionDeMetricas(), $inicio, '2026-12-18T15:00:00Z', $estado);

    expect(tiposPendientes())->toBe($avisa ? ['session_request'] : []);
})->with([
    'futura' => ['2026-12-14T15:43:00Z', 'solicitada', true],
    'empieza ahora' => ['2026-12-14T15:42:00Z', 'solicitada', false],
    'confirmada' => ['2026-12-17T15:00:00Z', 'confirmada', false],
    'cancelada' => ['2026-12-17T15:00:00Z', 'cancelada', false],
    'rechazada' => ['2026-12-17T15:00:00Z', 'rechazada', false],
]);
