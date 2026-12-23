<?php

declare(strict_types=1);

use App\Models\Comment;
use App\Models\Version;
use App\Support\TechnicalCheck;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
|--------------------------------------------------------------------------
| TS-108 — Calidad: GET /api/v1/dashboard/quality (F1-F9)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-108.md §3.1-§3.4 y §4. «Ahora» es el lunes 14 de
| diciembre de 2026 a las 10:42 en Guayaquil: la semana va del 14 al 20.
|
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
});

/**
 * Le pone a la versión un análisis sin ningún problema, salvo lo que cambie el caso.
 *
 * @param  array<string, mixed>  $medidas
 */
function analizarVersion(Version $version, array $medidas = [], string $categoria = 'master'): Version
{
    $limpio = ['integrated_lufs' => -14, 'true_peak_dbtp' => -2, 'clipped_samples' => 0, 'clip_events' => 0, 'silences' => []];
    $version->update([
        'analysis' => datosDeAnalisis(10_000, array_merge($limpio, $medidas)),
        'change_category' => $categoria,
        // La base no admite una categoría sin descripción.
        'description' => 'Ajuste de prueba',
        'duration_ms' => 10_000,
    ]);

    return $version;
}

/** Una versión verificada en una canción y una producción propias. */
function versionDeCalidad(string $verificadaEn = '2026-12-14T15:00:00Z'): Version
{
    return verificadaDeMetricas(cancionDeMetricas(produccionDeMetricas()), 1, $verificadaEn);
}

/** @return list<string> Los problemas con al menos una versión. */
function problemasPresentes(): array
{
    return array_column(array_filter(consultarCalidad()['problems'], fn (array $p): bool => $p['versions'] > 0), 'type');
}

/*
| F1 — Forma exacta
*/

it('da la forma exacta de la calidad', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    analizarVersion(decididaDeMetricas($cancion, 1, 'cambios_pedidos', '2026-12-03T15:00:00Z'), ['integrated_lufs' => -18, 'clip_events' => 3]);
    $aprobada = analizarVersion(decididaDeMetricas($cancion, 2, 'aprobada', '2026-12-05T15:00:00Z'));
    Comment::factory()->create(['version_id' => $aprobada->id]);
    versionDeCalidad();

    expect(consultarCalidad())->toBe([
        'period' => ['type' => 'month', 'start' => '2026-12-01', 'end' => '2026-12-31'],
        'versions' => ['total' => 3, 'approved' => 1, 'changes_requested' => 1, 'unanswered' => 1, 'without_comments' => 2],
        'technical_check' => ['clean' => 1, 'with_problems' => 1, 'not_reviewed' => 1],
        'problems' => [
            ['type' => 'volume_low', 'versions' => 1],
            ['type' => 'clipping', 'versions' => 1],
            ['type' => 'volume_high', 'versions' => 0],
            ['type' => 'true_peak', 'versions' => 0],
            ['type' => 'silence', 'versions' => 0],
        ],
        'thresholds' => TechnicalCheck::THRESHOLDS,
        'generated_at' => '2026-12-14T15:42:00+00:00',
    ]);
});

it('mantiene la forma sin versiones', function () {
    $calidad = consultarCalidad('week');

    expect(array_keys($calidad))->toBe(['period', 'versions', 'technical_check', 'problems', 'thresholds', 'generated_at'])
        ->and($calidad['period'])->toBe(['type' => 'week', 'start' => '2026-12-14', 'end' => '2026-12-20'])
        ->and(array_sum($calidad['versions']))->toBe(0)
        ->and(array_sum($calidad['technical_check']))->toBe(0)
        ->and($calidad['problems'])->toHaveCount(5);
});

/*
| F2 — Versiones del periodo
*/

it('cuenta las versiones verificadas en el periodo', function (string $periodo, string $verificadaEn, int $total) {
    versionDeCalidad($verificadaEn);

    expect(consultarCalidad($periodo)['versions']['total'])->toBe($total);
})->with([
    // Medianoche en Guayaquil son las 05:00 en UTC.
    'mes: primer instante' => ['month', '2026-12-01T05:00:00Z', 1],
    'mes: el 30 de noviembre a las 23:30' => ['month', '2026-12-01T04:30:00Z', 0],
    'mes: el 31 de diciembre a las 23:30' => ['month', '2027-01-01T04:30:00Z', 1],
    'mes: el 1 de enero' => ['month', '2027-01-01T05:00:00Z', 0],
    'semana: el lunes' => ['week', '2026-12-14T05:00:00Z', 1],
    'semana: el domingo anterior' => ['week', '2026-12-14T04:59:00Z', 0],
    'semana: el domingo por la noche' => ['week', '2026-12-21T04:30:00Z', 1],
]);

it('usa la fecha de verificación y no la de la respuesta', function () {
    // Verificada el 29 de noviembre y aprobada el 2 de diciembre.
    decididaDeMetricas(cancionDeMetricas(produccionDeMetricas()), 1, 'aprobada', '2026-12-02T15:00:00Z', 72);

    expect(consultarCalidad()['versions']['total'])->toBe(0);
});

/*
| F3 — Solo lo vigente y verificado
*/

it('no cuenta lo borrado', function (string $borrar) {
    $version = versionDeCalidad();
    versionDeCalidad();

    match ($borrar) {
        'versión' => $version->delete(),
        'canción' => $version->song->delete(),
        'producción' => $version->song->production->delete(),
    };

    expect(consultarCalidad()['versions']['total'])->toBe(1);
})->with(['versión', 'canción', 'producción']);

it('no cuenta las versiones sin verificar', function (string $estado) {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    // Con fecha dentro del periodo: solo la descarta su estado.
    Version::factory()->create(['song_id' => $cancion->id, 'upload_status' => $estado, 'verified_at' => now()]);
    verificadaDeMetricas($cancion, 2, '2026-12-14T15:00:00Z');

    expect(consultarCalidad()['versions']['total'])->toBe(1);
})->with(['pendiente', 'fallida']);

/*
| F4 — Cada problema, con los umbrales de TechnicalCheck
*/

it('reconoce cada problema', function (array $medidas, array $problemas) {
    analizarVersion(versionDeCalidad(), $medidas);

    expect(problemasPresentes())->toBe($problemas)
        ->and(consultarCalidad()['technical_check'])->toBe([
            'clean' => $problemas === [] ? 1 : 0,
            'with_problems' => $problemas === [] ? 0 : 1,
            'not_reviewed' => 0,
        ]);
})->with([
    'volumen muy bajo' => [['integrated_lufs' => -15.1], ['volume_low']],
    'volumen en el mínimo' => [['integrated_lufs' => -15], []],
    'volumen en el máximo' => [['integrated_lufs' => -13], []],
    'volumen muy alto' => [['integrated_lufs' => -12.9], ['volume_high']],
    'pico muy alto' => [['true_peak_dbtp' => -0.9], ['true_peak']],
    'pico en el límite' => [['true_peak_dbtp' => -1], []],
    'satura' => [['clip_events' => 1], ['clipping']],
    'silencio en medio' => [['silences' => [['start_ms' => 4000, 'end_ms' => 6000]]], ['silence']],
    'silencio al inicio' => [['silences' => [['start_ms' => 0, 'end_ms' => 3000]]], []],
    'sin señal medible' => [['integrated_lufs' => null, 'true_peak_dbtp' => null], []],
]);

/*
| F5 — Volumen y pico, solo en masters
*/

it('no mira el volumen ni el pico fuera de un master', function () {
    $medidas = ['integrated_lufs' => -20, 'true_peak_dbtp' => 1];
    analizarVersion(versionDeCalidad(), $medidas, 'mezcla');
    analizarVersion(versionDeCalidad(), [...$medidas, 'clip_events' => 2], 'voz');

    expect(problemasPresentes())->toBe(['clipping'])
        ->and(consultarCalidad()['technical_check'])->toBe(['clean' => 1, 'with_problems' => 1, 'not_reviewed' => 0]);
});

/*
| F6 — Sin respuesta y sin comentarios
*/

it('cuenta como sin respuesta una versión superada sin decisión', function () {
    $cancion = cancionDeMetricas(produccionDeMetricas());
    verificadaDeMetricas($cancion, 1, '2026-12-02T15:00:00Z');
    decididaDeMetricas($cancion, 2, 'aprobada', '2026-12-05T15:00:00Z');

    expect(consultarCalidad()['versions'])->toMatchArray(['total' => 2, 'approved' => 1, 'unanswered' => 1]);
});

it('cuenta como comentada la que comenta cualquiera, una sola vez', function () {
    versionDeCalidad();
    $delProductor = versionDeCalidad();
    Comment::factory()->create(['version_id' => $delProductor->id, 'author_id' => $delProductor->uploaded_by]);
    Comment::factory()->count(2)->create(['version_id' => versionDeCalidad()->id]);

    expect(consultarCalidad()['versions'])->toMatchArray(['total' => 3, 'without_comments' => 1]);
});

/*
| F7 — Solo el productor y periodo válido
*/

it('rechaza sin token con 401 UNAUTHENTICATED', function () {
    $this->getJson('/api/v1/dashboard/quality')->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('rechaza sin rol productor con 403 FORBIDDEN', function (?string $rol) {
    impersonarToken(claimsDeToken($rol));

    $this->getJson('/api/v1/dashboard/quality')->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
})->with(['rol artista' => ['artista'], 'sin rol' => [null]]);

it('rechaza un periodo inválido y sin él usa el mes', function () {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson('/api/v1/dashboard/quality?period=year')->assertUnprocessable()->assertJsonPath('code', 'VALIDATION_ERROR');
    $this->getJson('/api/v1/dashboard/quality')->assertOk()->assertJsonPath('data.period.type', 'month');
});

/*
| F8 — Consultas constantes y sin series
*/

it('no crece en consultas ni lee las series', function () {
    /** @return list<string> */
    $registrar = function (): array {
        impersonarToken(claimsDeToken('productor'));
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/v1/dashboard/quality')->assertOk();
        DB::disableQueryLog();

        return array_column(DB::getQueryLog(), 'query');
    };
    $llenar = function (): void {
        $version = analizarVersion(versionDeCalidad());
        decidirVersion($version, 'aprobada', null, now()->toImmutable());
        Comment::factory()->create(['version_id' => $version->id]);
    };

    $llenar();
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach (range(1, 3) as $_) {
        $llenar();
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna)
        ->and(implode("\n", $consultas))->toContain('jsonb_build_object');

    foreach ($consultas as $sql) {
        // Eloquent entrecomilla la columna entera; el resumen la nombra sin comillas.
        expect(str_contains($sql, '"analysis"'))->toBeFalse("Lee la columna analysis entera: {$sql}")
            ->and(preg_match('/^select (\* from "versions"|"versions"\.\*)/', $sql))->toBe(0, "Selecciona todas las columnas: {$sql}");
    }
});

/*
| F9 — El pie de los KPIs cuenta las mismas versiones
*/

it('cuenta las mismas versiones que el pie de los KPIs', function (string $periodo, int $total) {
    versionDeCalidad('2026-12-02T15:00:00Z');
    versionDeCalidad('2026-12-14T15:00:00Z');
    versionDeCalidad('2026-12-21T04:30:00Z');
    versionDeCalidad('2026-12-01T04:30:00Z');
    versionDeCalidad()->song->production->delete();

    expect(consultarCalidad($periodo)['versions']['total'])->toBe($total)
        ->and(consultarKpis($periodo)['footer']['versions_verified'])->toBe($total);
})->with(['mes' => ['month', 3], 'semana' => ['week', 2]]);
