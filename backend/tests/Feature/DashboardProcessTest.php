<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-95 — Dashboard del proceso: bloque `process` de GET /api/v1/dashboard
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-95.md §3.3 y §4 (#6–#12 y #14). El 401/403 y el
| bloque vacío los cubre DashboardTest (TS-85 #2, #7 y #8).
|
| «Ahora» se fija en 2026-12-10T03:00:00Z, que en UTC-5 todavía es el 9 de
| diciembre a las 22:00: un cálculo de «hoy» en UTC da el día 10.
|
| Las funciones llevan el sufijo «DelProceso» para no chocar con las de
| DashboardTest, que Pest carga en el mismo proceso.
|
*/

const AHORA_DEL_PROCESO = '2026-12-10T03:00:00Z';

/** Claves exactas de cada fila de `process.productions` (spec §3.3). */
const CAMPOS_DE_FILA_DEL_PROCESO = [
    'id', 'name', 'artist', 'due_date', 'is_overdue', 'songs_total', 'songs_approved',
    'versions_verified', 'versions_with_warnings', 'avg_response_ms', 'songs_review_overdue', 'songs',
];

/** Claves exactas de cada canción de una fila (spec §3.3). */
const CAMPOS_DE_CANCION_DEL_PROCESO = ['id', 'name', 'rounds', 'is_approved', 'waiting_since', 'is_review_overdue'];

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DEL_PROCESO));
});

/** @param  array<string, mixed>  $atributos */
function produccionDelProceso(array $atributos = []): Production
{
    $artista = Artist::factory()->create(['status' => ArtistStatus::Activo]);

    return Production::factory()->create(array_merge(['artist_id' => $artista->id], $atributos));
}

function cancionDelProceso(Production $produccion, int $posicion = 1): Song
{
    return Song::factory()->create(['production_id' => $produccion->id, 'position' => $posicion]);
}

/** @param  array<string, mixed>  $cambios */
function verificadaDelProceso(Song $cancion, int $numero, array $cambios = []): Version
{
    return Version::factory()->verificada()->create(array_merge([
        'song_id' => $cancion->id,
        'version_number' => $numero,
    ], $cambios));
}

/** Una versión `pendiente`: no cuenta para nada del proceso. */
function pendienteDelProceso(Song $cancion, int $numero): Version
{
    return Version::factory()->create(['song_id' => $cancion->id, 'version_number' => $numero]);
}

/**
 * Pide el dashboard como productor y devuelve `data.process`.
 *
 * @return array<string, mixed>
 */
function consultarProceso(): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson('/api/v1/dashboard')->assertOk()->json('data.process');
}

/**
 * La fila de una producción. Falla si no está.
 *
 * @param  array<string, mixed>  $proceso
 * @return array<string, mixed>
 */
function filaDelProceso(array $proceso, Production $produccion): array
{
    $fila = collect($proceso['productions'])->firstWhere('id', $produccion->id);
    expect($fila)->not->toBeNull("Falta la fila de la producción {$produccion->name}.");

    return $fila;
}

/*
| #6 — Atraso (reglas 5 y 6)
*/

it('marca atrasada según la fecha, el día de hoy en UTC-5 y las canciones', function (?string $fecha, string $canciones, bool $atrasada) {
    $produccion = produccionDelProceso(['due_date' => $fecha]);

    if ($canciones !== 'ninguna') {
        $version = verificadaDelProceso(cancionDelProceso($produccion), 1);
        if ($canciones === 'aprobada') {
            decidirVersion($version, 'aprobada');
        }
    }

    $fila = filaDelProceso(consultarProceso(), $produccion);

    expect($fila['is_overdue'])->toBe($atrasada)
        ->and($fila['due_date'])->toBe($fecha);
})->with([
    'vencida con una canción abierta' => ['2026-12-08', 'abierta', true],
    'vence hoy en UTC-5 (en UTC ya sería ayer)' => ['2026-12-09', 'abierta', false],
    'vencida con todas aprobadas' => ['2026-12-08', 'aprobada', false],
    'vencida sin canciones' => ['2026-12-08', 'ninguna', true],
    'sin fecha' => [null, 'abierta', false],
]);

/*
| #7 — Canción aprobada (regla 4, decisión 1)
*/

it('una canción está aprobada solo si su última verificada lo está', function () {
    $produccion = produccionDelProceso();

    // v1 aprobada y v2 verificada sin decisión: vuelve a estar abierta.
    $reabierta = cancionDelProceso($produccion, 1);
    decidirVersion(verificadaDelProceso($reabierta, 1), 'aprobada');
    verificadaDelProceso($reabierta, 2);

    // v2 pendiente encima de v1 aprobada: la pendiente no cuenta.
    $aprobada = cancionDelProceso($produccion, 2);
    decidirVersion(verificadaDelProceso($aprobada, 1), 'aprobada');
    pendienteDelProceso($aprobada, 2);

    // v2 aprobada pero borrada: la última vigente es v1, con cambios pedidos.
    $conBorrada = cancionDelProceso($produccion, 3);
    decidirVersion(verificadaDelProceso($conBorrada, 1), 'cambios_pedidos');
    $borrada = verificadaDelProceso($conBorrada, 2);
    decidirVersion($borrada, 'aprobada');
    $borrada->delete();

    // Sin versiones.
    cancionDelProceso($produccion, 4);

    $fila = filaDelProceso(consultarProceso(), $produccion);

    expect(array_column($fila['songs'], 'is_approved'))->toBe([false, true, false, false])
        ->and($fila['songs_total'])->toBe(4)
        ->and($fila['songs_approved'])->toBe(1);
});

/*
| #8 — Rondas (reglas 9 y 11)
*/

it('cuenta las rondas de cada canción', function () {
    $produccion = produccionDelProceso();

    // Creada primero pero en la posición 2: el orden físico no da el esperado.
    $tresVueltas = cancionDelProceso($produccion, 2);
    decidirVersion(verificadaDelProceso($tresVueltas, 1), 'cambios_pedidos');
    decidirVersion(verificadaDelProceso($tresVueltas, 2), 'cambios_pedidos');
    decidirVersion(verificadaDelProceso($tresVueltas, 3), 'aprobada');

    $aLaPrimera = cancionDelProceso($produccion, 1);
    decidirVersion(verificadaDelProceso($aLaPrimera, 1), 'aprobada');

    // Los cambios pedidos sobre una versión borrada no cuentan.
    $conBorrada = cancionDelProceso($produccion, 3);
    $borrada = verificadaDelProceso($conBorrada, 1);
    decidirVersion($borrada, 'cambios_pedidos');
    $borrada->delete();
    decidirVersion(verificadaDelProceso($conBorrada, 2), 'cambios_pedidos');

    $canciones = filaDelProceso(consultarProceso(), $produccion)['songs'];

    expect(array_column($canciones, 'id'))->toBe([$aLaPrimera->id, $tresVueltas->id, $conBorrada->id])
        ->and(array_column($canciones, 'rounds'))->toBe([0, 2, 1]);
});

/*
| #9 — Tiempo medio de respuesta (reglas 1 y 10)
*/

it('calcula el tiempo medio de respuesta por producción y del estudio', function () {
    $ahora = CarbonImmutable::now();

    // A: 1 h y 3 h → 2 h.
    $a = produccionDelProceso(['name' => 'A']);
    $cancionA = cancionDelProceso($a);
    $a1 = verificadaDelProceso($cancionA, 1, ['verified_at' => $ahora->subHours(10)]);
    decidirVersion($a1, 'cambios_pedidos', null, $ahora->subHours(9));
    $a2 = verificadaDelProceso($cancionA, 2, ['verified_at' => $ahora->subHours(5)]);
    decidirVersion($a2, 'aprobada', null, $ahora->subHours(2));

    // B: 10 h. La decisión de una versión borrada (100 h) no cuenta.
    $b = produccionDelProceso(['name' => 'B']);
    $cancionB = cancionDelProceso($b);
    $b1 = verificadaDelProceso($cancionB, 1, ['verified_at' => $ahora->subHours(200)]);
    decidirVersion($b1, 'cambios_pedidos', null, $ahora->subHours(100));
    $b1->delete();
    $b2 = verificadaDelProceso($cancionB, 2, ['verified_at' => $ahora->subHours(20)]);
    decidirVersion($b2, 'aprobada', null, $ahora->subHours(10));

    // C: sin decisiones.
    $c = produccionDelProceso(['name' => 'C']);
    verificadaDelProceso(cancionDelProceso($c), 1);

    $proceso = consultarProceso();

    expect(filaDelProceso($proceso, $a)['avg_response_ms'])->toBe(7_200_000)
        ->and(filaDelProceso($proceso, $b)['avg_response_ms'])->toBe(36_000_000)
        ->and(filaDelProceso($proceso, $c)['avg_response_ms'])->toBeNull()
        // (1 + 3 + 10) / 3 h = 4 h 40 min. La media de las medias daría 6 h (21 600 000).
        ->and($proceso['avg_response_ms'])->toBe(16_800_000);
});

/*
| #10 — Versiones y advertencias (reglas 7 y 8, decisión 6)
*/

it('cuenta versiones verificadas y las que tienen advertencias', function () {
    $produccion = produccionDelProceso();
    $cancion = cancionDelProceso($produccion);
    $duracion = 213450;

    // Master con las cuatro advertencias: cuenta una vez.
    verificadaDelProceso($cancion, 1, [
        'duration_ms' => $duracion,
        'change_category' => 'master',
        'description' => 'Master para plataformas.',
        'analysis' => datosDeAnalisis($duracion),
    ]);
    // Mezcla limpia: el volumen y el pico no aplican, y no satura ni tiene silencios.
    verificadaDelProceso($cancion, 2, [
        'duration_ms' => $duracion,
        'change_category' => 'mezcla',
        'description' => 'Mezcla nueva.',
        'analysis' => datosDeAnalisis($duracion, ['clip_events' => 0, 'clipped_samples' => 0, 'silences' => []]),
    ]);
    // Sin análisis: verificada, pero sin chequeo.
    verificadaDelProceso($cancion, 3);
    // Pendiente y borrada con advertencias: no cuentan.
    pendienteDelProceso($cancion, 4);
    verificadaDelProceso($cancion, 5, [
        'duration_ms' => $duracion,
        'change_category' => 'master',
        'description' => 'Master descartado.',
        'analysis' => datosDeAnalisis($duracion),
    ])->delete();

    $fila = filaDelProceso(consultarProceso(), $produccion);

    expect($fila['versions_verified'])->toBe(3)
        ->and($fila['versions_with_warnings'])->toBe(1);
});

/*
| #11 — Orden y forma (reglas 2, 3 y 16, decisión 5)
*/

it('ordena en cuatro escalones y da la forma exacta de cada fila', function () {
    $ahora = CarbonImmutable::now();
    $aprobadaCon = function (Production $produccion): void {
        decidirVersion(verificadaDelProceso(cancionDelProceso($produccion), 1), 'aprobada');
    };

    // Se crean al revés del orden esperado: ni `created_at` ni el orden físico lo dan.
    $viento = produccionDelProceso(['name' => 'Viento', 'due_date' => null]);
    $rio = produccionDelProceso(['name' => 'Rio', 'due_date' => '2026-12-30']);
    $aprobadaCon($rio);
    $mar = produccionDelProceso(['name' => 'Mar', 'due_date' => '2026-12-12']);
    $aprobadaCon($mar);
    $agua = produccionDelProceso(['name' => 'Agua', 'due_date' => '2026-12-12']);
    $aprobadaCon($agua);
    // Al día, pero con una revisión de 4 días sin respuesta y la fecha más lejana que Mar.
    $sol = produccionDelProceso(['name' => 'Sol', 'due_date' => '2026-12-20']);
    verificadaDelProceso(cancionDelProceso($sol), 1, ['verified_at' => $ahora->subDays(4)]);
    // Atrasada, con su revisión reciente y la fecha más lejana que nada vencido.
    $luna = produccionDelProceso(['name' => 'Luna', 'due_date' => '2026-12-05']);
    verificadaDelProceso(cancionDelProceso($luna), 1, ['verified_at' => $ahora->subHour()]);

    $proceso = consultarProceso();
    $filas = $proceso['productions'];

    expect(array_column($filas, 'name'))->toBe(['Luna', 'Sol', 'Agua', 'Mar', 'Rio', 'Viento']);

    $fila = filaDelProceso($proceso, $sol);
    expect(array_keys($fila))->toEqualCanonicalizing(CAMPOS_DE_FILA_DEL_PROCESO)
        ->and(array_keys($fila['songs'][0]))->toEqualCanonicalizing(CAMPOS_DE_CANCION_DEL_PROCESO)
        ->and($fila['artist'])->toBe(['id' => $sol->artist->id, 'name' => $sol->artist->name])
        ->and($fila['is_overdue'])->toBeFalse()
        ->and($fila['songs_review_overdue'])->toBe(1);

    expect(json_encode($proceso, JSON_THROW_ON_ERROR))
        ->not->toContain('"analysis"')
        ->not->toContain('"decided_by"')
        ->not->toContain('"body"')
        ->not->toContain('"email"');
});

/*
| #12 — Consultas constantes y sin series (§3.4)
*/

it('no carga las series ni crece el número de consultas', function () {
    exigirRuta('GET', 'api/v1/dashboard');
    impersonarToken(claimsDeToken('productor'));
    $duracion = 213450;

    $crearProduccion = function (int $canciones, int $versiones) use ($duracion): void {
        $produccion = produccionDelProceso(['due_date' => '2026-12-20']);
        foreach (range(1, $canciones) as $posicion) {
            $cancion = cancionDelProceso($produccion, $posicion);
            foreach (range(1, $versiones) as $numero) {
                $version = verificadaDelProceso($cancion, $numero, [
                    'duration_ms' => $duracion,
                    'change_category' => 'master',
                    'description' => 'Master.',
                    'analysis' => datosDeAnalisis($duracion),
                ]);
                decidirVersion($version, $numero === $versiones ? 'aprobada' : 'cambios_pedidos');
            }
        }
    };

    /** @return list<array{query: string}> */
    $registrar = function (): array {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/v1/dashboard')->assertOk();
        DB::disableQueryLog();

        return DB::getQueryLog();
    };

    $crearProduccion(1, 1);
    $registrar(); // Calentamiento.
    $conUna = count($registrar());

    foreach (range(1, 3) as $_) {
        $crearProduccion(2, 2);
    }
    $consultas = $registrar();

    expect(count($consultas))->toBe($conUna);

    // Consultas cuyo FROM principal es `versions`, sin las de TS-85: los
    // agregados (count/sum) y las recientes (limit 5), que no son del proceso.
    $deVersiones = [];
    foreach ($consultas as $consulta) {
        if (preg_match('/^select (.+?) from "(\w+)"/is', $consulta['query'], $partes) === 1
            && $partes[2] === 'versions'
            && ! str_contains($consulta['query'], ' limit ')
            && preg_match('/count\(|sum\(/i', $partes[1]) !== 1) {
            $deVersiones[] = $partes[1];
        }
    }

    expect($deVersiones)->not->toBeEmpty('El proceso no consulta `versions`.');

    foreach ($deVersiones as $columnas) {
        // Permitido: leer claves sueltas (`analysis->'…'`), comprobar nulos y el alias.
        $sinUsosPermitidos = preg_replace(
            ['/"?analysis"?\s*->/i', '/"?analysis"?\s+is\s+(not\s+)?null/i', '/\bas\s+"?analysis"?/i'],
            '',
            $columnas,
        );

        expect($sinUsosPermitidos)
            ->not->toContain('*', "Selecciona todas las columnas de versions: {$columnas}")
            ->not->toMatch('/\banalysis\b/i', "Carga la columna analysis entera: {$columnas}");
    }
});

/*
| #14 — Revisión sin respuesta en más de 72 horas (reglas 12–14)
*/

it('marca la revisión sin respuesta en más de 72 horas', function () {
    $ahora = CarbonImmutable::now();
    $produccion = produccionDelProceso();

    $justo = verificadaDelProceso(cancionDelProceso($produccion, 1), 1, ['verified_at' => $ahora->subHours(72)]);
    $vencida = verificadaDelProceso(cancionDelProceso($produccion, 2), 1, ['verified_at' => $ahora->subHours(72)->subSecond()]);

    $decidida = verificadaDelProceso(cancionDelProceso($produccion, 3), 1, ['verified_at' => $ahora->subHours(100)]);
    decidirVersion($decidida, 'cambios_pedidos');

    // v1 vieja sin decisión, superada por v2 de hace 1 h: cuenta la v2.
    $superada = cancionDelProceso($produccion, 4);
    verificadaDelProceso($superada, 1, ['verified_at' => $ahora->subHours(100)]);
    $nueva = verificadaDelProceso($superada, 2, ['verified_at' => $ahora->subHour()]);

    $proceso = consultarProceso();
    $fila = filaDelProceso($proceso, $produccion);
    $canciones = $fila['songs'];

    expect($proceso['review_overdue_after_hours'])->toBe(72)
        ->and(array_column($canciones, 'is_review_overdue'))->toBe([false, true, false, false])
        ->and($canciones[0]['waiting_since'])->toBe($justo->verified_at?->toIso8601String())
        ->and($canciones[1]['waiting_since'])->toBe($vencida->verified_at?->toIso8601String())
        ->and($canciones[1]['waiting_since'])->toMatch(FORMATO_ISO_8601_CON_OFFSET)
        ->and($canciones[2]['waiting_since'])->toBeNull()
        ->and($canciones[3]['waiting_since'])->toBe($nueva->verified_at?->toIso8601String())
        ->and($fila['songs_review_overdue'])->toBe(1);
});
