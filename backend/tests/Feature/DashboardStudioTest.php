<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-109 — Estudio: GET /api/v1/dashboard/studio (F4-F9)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-109.md §3.3-§3.8 y §4. «Ahora» es el lunes 14 de
| diciembre de 2026 a las 10:42 en Guayaquil.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/**
 * Una producción con una versión de cada tamaño, todas verificadas.
 *
 * @param  array<string, mixed>  $atributos
 */
function produccionQueOcupa(array $atributos, int ...$tamanos): Production
{
    $produccion = produccionDeMetricas($atributos);
    $cancion = cancionDeMetricas($produccion);
    foreach (array_values($tamanos) as $indice => $bytes) {
        Version::factory()->verificada()->create(['song_id' => $cancion->id, 'version_number' => $indice + 1, 'size_bytes' => $bytes]);
    }

    return $produccion;
}

/** Un artista cuya invitación vence en el instante dado; nulo si no se le ha invitado. */
function artistaConInvitacion(string $nombre, ?CarbonImmutable $vence): Artist
{
    return Artist::factory()->create(['name' => $nombre, 'status' => ArtistStatus::Invitado, 'invitation_expires_at' => $vence]);
}

/*
| F4 — Forma exacta
*/

it('da la forma exacta', function () {
    $raices = produccionQueOcupa(['name' => 'Raíces'], 3000, 500);
    $cancion = $raices->songs()->firstOrFail();
    Version::factory()->verificada()->create(['song_id' => $cancion->id, 'version_number' => 3, 'size_bytes' => 200])->delete();
    Version::factory()->fallida()->create(['song_id' => $cancion->id, 'version_number' => 4, 'size_bytes' => 70]);
    $marco = artistaConInvitacion('Marco Ríos', now()->toImmutable()->subDay());
    $artista = ['id' => $raices->artist->id, 'name' => $raices->artist->name];

    // `toBe`: una suma sin convertir llegaría como cadena.
    expect(consultarEstudio())->toBe([
        'storage' => ['quota_bytes' => 107374182400, 'in_use_bytes' => 3500, 'deleted_bytes' => 200, 'failed_bytes' => 70],
        'top' => [
            'by_production' => [
                'items' => [['id' => $raices->id, 'name' => 'Raíces', 'artist' => $artista, 'bytes' => 3500]],
                'others' => ['count' => 0, 'bytes' => 0],
            ],
            'by_artist' => [
                'items' => [[...$artista, 'bytes' => 3500]],
                'others' => ['count' => 0, 'bytes' => 0],
            ],
        ],
        'artists' => [
            'active' => 1,
            'invited' => 0,
            'invitation_expired' => 1,
            'not_invited' => 0,
            'inactive' => 0,
            'not_accepted' => [['id' => $marco->id, 'name' => 'Marco Ríos']],
        ],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('mantiene la forma sin datos', function () {
    $sinNada = ['items' => [], 'others' => ['count' => 0, 'bytes' => 0]];

    expect(consultarEstudio())->toBe([
        'storage' => ['quota_bytes' => 107374182400, 'in_use_bytes' => 0, 'deleted_bytes' => 0, 'failed_bytes' => 0],
        'top' => ['by_production' => $sinNada, 'by_artist' => $sinNada],
        'artists' => ['active' => 0, 'invited' => 0, 'invitation_expired' => 0, 'not_invited' => 0, 'inactive' => 0, 'not_accepted' => []],
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

/*
| F5 — Cada versión, en un solo grupo
*/

it('cada versión cae en un solo grupo', function (string $estado, int $minutos, bool $borrada, ?string $grupo) {
    // La base no admite una verificada sin etag ni duración: los pone el estado de la factory.
    $fabrica = $estado === 'verificada' ? Version::factory()->verificada() : Version::factory()->state(['upload_status' => $estado]);
    $version = $fabrica->create([
        'song_id' => cancionDeMetricas(produccionDeMetricas())->id,
        'size_bytes' => 1000,
        'created_at' => now()->subMinutes($minutos),
    ]);
    if ($borrada) {
        $version->delete();
    }

    $esperado = ['in_use_bytes' => 0, 'deleted_bytes' => 0, 'failed_bytes' => 0];
    if ($grupo !== null) {
        $esperado[$grupo] = 1000;
    }

    expect(consultarEstudio()['storage'])->toBe(['quota_bytes' => 107374182400, ...$esperado]);
})->with([
    'verificada' => ['verificada', 60, false, 'in_use_bytes'],
    'verificada y borrada' => ['verificada', 60, true, 'deleted_bytes'],
    'fallida' => ['fallida', 60, false, 'failed_bytes'],
    'fallida y borrada' => ['fallida', 60, true, 'failed_bytes'],
    'pendiente de 20 minutos justos' => ['pendiente', 20, false, 'failed_bytes'],
    'pendiente vieja y borrada' => ['pendiente', 60, true, 'failed_bytes'],
    'pendiente de 19 minutos' => ['pendiente', 19, false, null],
    'pendiente reciente y borrada' => ['pendiente', 19, true, null],
]);

/*
| F6 — Lo que ocupa más cuadra con lo que está en uso
*/

it('lo que ocupa más cuadra con lo que está en uso', function () {
    $raices = produccionQueOcupa(['name' => 'Raíces'], 500, 400);
    $neon = produccionQueOcupa(['name' => 'Neón'], 300);
    foreach (range(1, 5) as $numero) {
        produccionQueOcupa(['name' => "Pequeña {$numero}"], $numero);
    }
    // Nada de esto está en uso: borrada, fallida y una producción eliminada con la cascada del Service.
    $cancion = $neon->songs()->firstOrFail();
    Version::factory()->verificada()->create(['song_id' => $cancion->id, 'version_number' => 2, 'size_bytes' => 7000])->delete();
    Version::factory()->fallida()->create(['song_id' => $cancion->id, 'version_number' => 3, 'size_bytes' => 9000]);
    $eliminada = produccionQueOcupa(['name' => 'Eliminada'], 8000);
    $eliminada->songs()->firstOrFail()->versions()->delete();
    $eliminada->songs()->delete();
    $eliminada->delete();
    $raices->artist->delete();

    $estudio = consultarEstudio();
    $total = fn (array $vista): int => array_sum(array_column($vista['items'], 'bytes')) + $vista['others']['bytes'];

    expect($estudio['storage']['in_use_bytes'])->toBe(1215)
        ->and(array_column($estudio['top']['by_production']['items'], 'bytes', 'name'))
        ->toBe(['Raíces' => 900, 'Neón' => 300, 'Pequeña 5' => 5, 'Pequeña 4' => 4, 'Pequeña 3' => 3])
        ->and($estudio['top']['by_production']['others'])->toBe(['count' => 2, 'bytes' => 3])
        ->and($estudio['top']['by_artist']['items'][0])->toBe(['id' => $raices->artist_id, 'name' => $raices->artist->name, 'bytes' => 900])
        ->and($total($estudio['top']['by_production']))->toBe(1215)
        ->and($total($estudio['top']['by_artist']))->toBe(1215);
});

/*
| F7 — Artistas por grupo
*/

it('separa a los artistas', function (string $estado, ?int $segundos, string $grupo) {
    $atributos = ['status' => $estado, 'invitation_expires_at' => $segundos === null ? null : now()->addSeconds($segundos)];
    Artist::factory()->create($atributos);
    Artist::factory()->create($atributos)->delete();

    $grupos = consultarEstudio()['artists'];
    unset($grupos['not_accepted']);

    expect($grupos)->toBe([
        ...['active' => 0, 'invited' => 0, 'invitation_expired' => 0, 'not_invited' => 0, 'inactive' => 0],
        $grupo => 1,
    ]);
})->with([
    'activo' => ['activo', null, 'active'],
    'activo con una fecha pasada' => ['activo', -60, 'active'],
    'inactivo con una fecha pasada' => ['inactivo', -60, 'inactive'],
    'inactivo sin invitar' => ['inactivo', null, 'inactive'],
    'la invitación vence en un segundo' => ['invitado', 1, 'invited'],
    'la invitación vence ahora' => ['invitado', 0, 'invitation_expired'],
    'sin invitar' => ['invitado', null, 'not_invited'],
]);

/*
| F8 — Quién no aceptó
*/

it('nombra a quien no aceptó', function () {
    // Creados en desorden, y ninguno tiene acceso a una producción.
    foreach ([3, 6, 1, 5, 2, 4] as $dias) {
        artistaConInvitacion("Hace {$dias}", now()->toImmutable()->subDays($dias));
    }
    artistaConInvitacion('Vigente', now()->toImmutable()->addDay());
    artistaConInvitacion('Sin invitar', null);

    $artistas = consultarEstudio()['artists'];

    expect($artistas['invitation_expired'])->toBe(6)
        ->and(array_column($artistas['not_accepted'], 'name'))->toBe(['Hace 6', 'Hace 5', 'Hace 4', 'Hace 3', 'Hace 2']);
});

/*
| F9 — Solo el productor y consultas constantes
*/

it('rechaza sin token con 401 UNAUTHENTICATED', function (string $ruta) {
    $this->getJson("/api/v1/dashboard/{$ruta}")->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
})->with(['production-mix', 'studio']);

it('rechaza sin rol productor con 403 FORBIDDEN', function (string $ruta, ?string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson("/api/v1/dashboard/{$ruta}")->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
})->with(['production-mix', 'studio'])->with(['rol artista' => ['artista'], 'sin rol' => [null]]);

it('no crece en consultas', function () {
    $contar = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        consultarEstudio();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };
    $llenar = function (): void {
        produccionQueOcupa([], 100);
        artistaConInvitacion(fake()->unique()->name(), now()->toImmutable()->subDay());
    };

    $llenar();
    $contar(); // Calentamiento.
    $conUna = $contar();

    foreach (range(1, 3) as $_) {
        $llenar();
    }

    expect($contar())->toBe($conUna);
});
