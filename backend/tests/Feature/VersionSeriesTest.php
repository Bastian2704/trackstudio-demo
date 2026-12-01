<?php

declare(strict_types=1);

use App\Enums\UploadStatus;
use App\Models\Production;
use App\Models\Song;
use App\Models\Version;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-93 — Series del análisis: GET /api/v1/versions/{version}/series
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-93.md §3 y §4 (#1–#6). Quien puede escuchar la
| versión (VersionPolicy::play) puede leer sus series; el historial sigue sin
| devolverlas (TS-91 §1).
|
*/

/**
 * Análisis válido para DURACION_PARA_COMENTAR con valores distintos por tramo
 * y un tramo en silencio, para que el orden y los `null` cuenten. Ningún valor
 * es entero: así la comparación estricta no depende de cómo se serialice `-30.0`.
 *
 * @return array<string, mixed>
 */
function analisisConSeriesDistintas(): array
{
    $tramos = (int) ceil(DURACION_PARA_COMENTAR / 1000);
    $serie = fn (float $base): array => array_map(
        fn (int $i): ?float => $i === 3 ? null : $base + ($i % 40) * 0.5,
        range(0, $tramos - 1),
    );

    return datosDeAnalisis(DURACION_PARA_COMENTAR, [
        'series.loudness' => $serie(-29.75),
        'series.low' => $serie(-35.25),
        'series.mid' => $serie(-31.75),
        'series.high' => $serie(-40.25),
    ]);
}

/**
 * Compara las cuatro series sin depender del orden de las claves del objeto:
 * `jsonb` las reordena al guardar y el orden de un objeto JSON no es contrato.
 * Dentro de cada lista, el orden y el tipo sí cuentan (`===`).
 *
 * @param  array<string, mixed>|null  $recibidas
 * @param  array<string, mixed>  $esperadas
 */
function mismasSeries(?array $recibidas, array $esperadas): bool
{
    if ($recibidas === null) {
        return false;
    }

    ksort($recibidas);
    ksort($esperadas);

    return $recibidas === $esperadas;
}

it('el productor lee las series de una versión con análisis', function () {
    $analisis = analisisConSeriesDistintas();
    $version = versionParaComentar(['analysis' => $analisis]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->getJson(urlDeSeries($version->id))->assertOk();

    expect(array_keys($response->json()))->toBe(['data'])
        ->and(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SERIES)
        ->and($response->json('data.version_id'))->toBe($version->id)
        ->and($response->json('data.duration_ms'))->toBe(DURACION_PARA_COMENTAR);
    expect(mismasSeries($response->json('data.series'), $analisis['series']))->toBeTrue();
});

it('el artista con acceso vigente lee las series', function () {
    $analisis = analisisConSeriesDistintas();
    $version = versionConAcceso(atributos: ['analysis' => $analisis]);
    impersonarToken(claimsDeToken('artista'));

    $response = $this->getJson(urlDeSeries($version->id))->assertOk();

    expect($response->json('data.version_id'))->toBe($version->id)
        ->and(mismasSeries($response->json('data.series'), $analisis['series']))->toBeTrue();
});

it('devuelve series nulas si la versión no tiene análisis', function () {
    $version = versionParaComentar(['analysis' => null]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->getJson(urlDeSeries($version->id))->assertOk();

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_SERIES)
        ->and($response->json('data.version_id'))->toBe($version->id)
        ->and($response->json('data.duration_ms'))->toBe(DURACION_PARA_COMENTAR)
        ->and($response->json('data.series'))->toBeNull();
});

it('no deja leer al artista sin acceso efectivo', function (Closure $montar) {
    /** @var Production $production */
    $production = $montar();
    $song = Song::factory()->create(['production_id' => $production->id]);
    $version = versionParaComentar(['song_id' => $song->id, 'analysis' => analisisConSeriesDistintas()]);
    impersonarToken(claimsDeToken('artista'));

    $this->getJson(urlDeSeries($version->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN')
        ->assertJsonMissingPath('data');
})->with('sin acceso efectivo');

it('no deja leer a un rol desconocido ni sin rol', function (?string $rol) {
    // La cadena de acceso está completa: solo el rol decide.
    $version = versionConAcceso(atributos: ['analysis' => analisisConSeriesDistintas()]);
    impersonarToken(claimsDeToken($rol));

    $this->getJson(urlDeSeries($version->id))
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN')
        ->assertJsonMissingPath('data');
})->with(['desconocido', 'sin rol' => null]);

it('rechaza sin identidad', function () {
    exigirRuta('GET', 'api/v1/versions/{version}/series');
    $version = versionParaComentar(['analysis' => analisisConSeriesDistintas()]);

    $this->getJson(urlDeSeries($version->id))
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('responde 404 si la versión no está verificada', function (UploadStatus $estado) {
    exigirRuta('GET', 'api/v1/versions/{version}/series');
    $version = Version::factory()->create(['upload_status' => $estado]);
    // Con análisis escrito a mano: el 404 no puede salir de que falte.
    DB::table('versions')->where('id', $version->id)->update([
        'analysis' => json_encode(datosDeAnalisis()),
    ]);
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDeSeries($version->id))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
})->with([
    'pendiente' => [UploadStatus::Pendiente],
    'fallida' => [UploadStatus::Fallida],
]);

it('responde 404 si la versión no está disponible', function (mixed $versionReference) {
    exigirRuta('GET', 'api/v1/versions/{version}/series');
    impersonarToken(claimsDeToken('productor'));
    $versionId = is_callable($versionReference) ? $versionReference() : $versionReference;

    $this->getJson(urlDeSeries($versionId))
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');
})->with('versiones no disponibles para reproducir');

it('el historial sigue sin devolver las series', function () {
    $version = versionParaComentar(['analysis' => analisisConSeriesDistintas()]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->getJson("/api/v1/songs/{$version->song_id}/versions")->assertOk();

    expect($response->json('data.0.analysis'))->toBeArray()
        ->not->toHaveKey('series');
});
