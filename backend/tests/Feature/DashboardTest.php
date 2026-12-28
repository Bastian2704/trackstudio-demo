<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Enums\ProductionFormat;
use App\Enums\SongStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\Version;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-85 — Dashboard parcial del productor: GET /api/v1/dashboard
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-85.md §4 (#7–#9) y TS-109.md §3.7 (F10): solo
| queda el proceso, y sus cifras se prueban en DashboardProcessTest.
|
| Las factories de Song y Version crean en cascada producción y artista si
| no se les pasa el padre. Aquí siempre se pasa, para que cada conteo sea
| exactamente el que el test construye.
|
*/

const RUTA_DEL_DASHBOARD = '/api/v1/dashboard';

function artistaDelDashboard(ArtistStatus $estado): Artist
{
    return Artist::factory()->create(['status' => $estado]);
}

function produccionDelDashboard(Artist $artista, ProductionFormat $formato): Production
{
    return Production::factory()->create(['artist_id' => $artista->id, 'format' => $formato]);
}

function cancionDelDashboard(Production $produccion, SongStatus $estado, int $posicion = 1): Song
{
    return Song::factory()->create([
        'production_id' => $produccion->id,
        'status' => $estado,
        'position' => $posicion,
    ]);
}

/** @param  array<string, mixed>  $cambios */
function versionVerificadaDelDashboard(Song $cancion, int $numero, array $cambios = []): Version
{
    return Version::factory()->verificada()->create(array_merge([
        'song_id' => $cancion->id,
        'version_number' => $numero,
    ], $cambios));
}

it('solo lleva el proceso', function () {
    impersonarToken(claimsDeToken('productor'));

    // TS-95 §3.3 reglas 14 y 15.
    expect($this->getJson(RUTA_DEL_DASHBOARD)->assertOk()->json('data'))->toBe([
        'process' => [
            'review_overdue_after_hours' => 72,
            'avg_response_ms' => null,
            'productions' => [],
        ],
    ]);
});

it('rechaza sin token con 401 UNAUTHENTICATED', function () {
    $this->getJson(RUTA_DEL_DASHBOARD)
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('rechaza sin rol productor con 403 FORBIDDEN', function (string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson(RUTA_DEL_DASHBOARD)
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with([
    'rol artista' => ['artista'],
    'rol desconocido' => ['desconocido'],
]);

it('mantiene constante el número de consultas', function () {
    exigirRuta('GET', 'api/v1/dashboard');
    impersonarToken(claimsDeToken('productor'));

    $consultasDelDashboard = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson(RUTA_DEL_DASHBOARD)->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    $artista = artistaDelDashboard(ArtistStatus::Activo);
    versionVerificadaDelDashboard(
        cancionDelDashboard(produccionDelDashboard($artista, ProductionFormat::Sencillo), SongStatus::PorHacer),
        1,
    );
    // Calentamiento: lo que se resuelva una sola vez por proceso no cuenta.
    $consultasDelDashboard();
    $conUna = $consultasDelDashboard();

    // Cuatro versiones más, cada una en su propia canción y producción.
    foreach (range(1, 4) as $_) {
        versionVerificadaDelDashboard(
            cancionDelDashboard(produccionDelDashboard($artista, ProductionFormat::Ep), SongStatus::EnProgreso),
            1,
        );
    }
    $conCinco = $consultasDelDashboard();

    expect($conCinco)->toBe($conUna);
});
