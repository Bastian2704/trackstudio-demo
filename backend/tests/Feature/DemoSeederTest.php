<?php

declare(strict_types=1);

use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\StudioSession;
use App\Models\VersionReview;
use Carbon\CarbonImmutable;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

/*
|--------------------------------------------------------------------------
| TS-106 — Datos de demostración (S1-S4)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-106.md §3.7 y §4.
|
*/

uses(RefreshDatabase::class);

it('muestra las mismas entregas cualquier día', function (string $ahora) {
    $this->travelTo(CarbonImmutable::parse($ahora));
    $this->seed(DemoSeeder::class);

    $entregas = consultarEntregas();

    expect(array_column($entregas['productions'], 'state', 'name'))->toBe([
        'Raíces' => 'overdue',
        'Neón' => 'late',
        'Marea alta' => 'tight',
        'Ecos del Puerto' => 'on_time',
        'Cartas al mar' => 'on_time',
        'Luz' => 'insufficient_data',
    ])
        ->and($entregas['counts'])->toBe(['overdue' => 1, 'two_days' => 2, 'this_week' => 1, 'later' => 2])
        ->and(array_column($entregas['undated'], 'name'))->toBe(['Demo acústica', 'Primera toma'])
        ->and(VersionReview::query()->where('created_at', '>', now())->count())->toBe(0);
})->with([
    'a mitad de mes' => [AHORA_DE_METRICAS],
    'el día 1' => ['2027-03-01T15:00:00Z'],
    // Ya es día 15 en UTC y sigue siendo 14 en Guayaquil.
    'de noche' => ['2026-12-15T03:00:00Z'],
]);

it('da valor y tendencia a los cuatro indicadores', function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
    $this->seed(DemoSeeder::class);

    foreach (consultarKpis()['indicators'] as $indicador) {
        expect($indicador['value'])->not->toBeNull("Sin valor: {$indicador['id']}")
            ->and(array_column($indicador['trend'], 'value'))->not->toContain(null);
    }
});

it('incluye una canción con cuatro versiones por decidir', function () {
    $this->seed(DemoSeeder::class);

    $conCuatro = Song::query()
        ->whereHas('versions', fn ($query) => $query->whereDoesntHave('review'), '=', 4)
        ->count();

    expect($conCuatro)->toBe(1);
});

/*
| TS-107 — S5 (docs/specs/backend/TS-107.md §3.9 y §4)
*/

it('da un pendiente de cada tipo y cifras de sesiones', function (string $ahora) {
    $this->travelTo(CarbonImmutable::parse($ahora));
    $this->seed(DemoSeeder::class);

    $tipos = array_values(array_unique(array_column(consultarParaHoy()['pending'], 'type')));
    $sesiones = consultarSesionesDelDashboard();

    expect($tipos)->toBe(['delivery', 'review_overdue', 'changes_requested', 'session_request', 'invitation_expired'])
        ->and($sesiones['today'])->not->toBeEmpty()
        ->and($sesiones['this_week'])->toBeGreaterThan(0)
        ->and($sesiones['pending_requests'])->toBe(2)
        ->and($sesiones['weekly_average'])->toBeGreaterThan(0)
        ->and($sesiones['studio_hours'])->toBeGreaterThan(0)
        ->and(min($sesiones['attendance']))->toBeGreaterThan(0);
})->with([
    'a mitad de mes' => [AHORA_DE_METRICAS],
    'el día 1' => ['2027-03-01T15:00:00Z'],
    'de noche' => ['2026-12-15T03:00:00Z'],
]);

it('da la espera de los dos lados a mitad de mes', function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
    $this->seed(DemoSeeder::class);

    $espera = consultarParaHoy()['waiting'];

    expect($espera['artist']['share'])->toBeGreaterThan(0)
        ->and($espera['producer']['share'])->toBeGreaterThan(0);
});

/*
| TS-107 — S6 (docs/specs/backend/TS-107.md §3.9 y §4)
*/

it('se salta las sesiones que chocan con las que ya había', function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
    // Hoy, las de demostración van de 09:00 a 11:00, de 14:00 a 17:00 y de 18:00 a 20:00.
    $propia = fn (string $desde, string $hasta, string $estado) => StudioSession::factory()->create([
        'starts_at' => CarbonImmutable::parse("2026-12-14 {$desde}", 'America/Guayaquil')->utc(),
        'ends_at' => CarbonImmutable::parse("2026-12-14 {$hasta}", 'America/Guayaquil')->utc(),
        'status' => $estado,
        'cancelled_at' => $estado === 'cancelada' ? now() : null,
    ]);
    $propias = [
        // Una acaba justo cuando empieza la de las 09:00 y la otra empieza cuando acaba: no se pisan.
        $propia('08:00', '09:00', 'confirmada'),
        $propia('11:00', '12:00', 'confirmada'),
        $propia('09:30', '10:00', 'cancelada'),
        $propia('16:00', '17:30', 'confirmada'),
    ];
    $antes = array_map(fn (StudioSession $sesion) => $sesion->fresh()?->getAttributes(), $propias);

    $this->seed(DemoSeeder::class);

    $agenda = array_map(
        fn (array $sesion) => CarbonImmutable::parse($sesion['starts_at'])->setTimezone('America/Guayaquil')->format('H:i'),
        consultarSesionesDelDashboard()['today'],
    );
    expect($agenda)->toBe(['08:00', '09:00', '11:00', '16:00', '18:00'])
        // Las 13 de demostración menos la que choca, más las 4 propias.
        ->and(StudioSession::count())->toBe(16)
        ->and(array_map(fn (StudioSession $sesion) => $sesion->fresh()?->getAttributes(), $propias))->toBe($antes);
});

/*
| TS-108 — S7 (docs/specs/backend/TS-108.md §3.6 y §4)
*/

it('da datos a la sección de calidad a mitad de mes', function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
    $this->seed(DemoSeeder::class);

    $calidad = consultarCalidad();

    expect(min($calidad['versions']))->toBeGreaterThan(0)
        ->and(min($calidad['technical_check']))->toBeGreaterThan(0)
        ->and(min(array_column($calidad['problems'], 'versions')))->toBeGreaterThan(0)
        ->and(consultarKpis()['footer']['comments'])->toBeGreaterThan(0);
});

/*
| TS-109 — S8 (docs/specs/backend/TS-109.md §3.9 y §4)
*/

it('da datos a los formatos y al estudio a mitad de mes', function () {
    $this->travelTo(CarbonImmutable::parse(AHORA_DE_METRICAS));
    $this->seed(DemoSeeder::class);

    $estudio = consultarEstudio();
    $porEstado = $estudio['artists'];
    unset($porEstado['not_accepted']);

    expect(min(array_column(consultarFormatos()['formats'], 'finished')))->toBeGreaterThan(0)
        ->and(min($estudio['storage']))->toBeGreaterThan(0)
        ->and($estudio['top']['by_production']['others']['count'])->toBeGreaterThan(0)
        ->and(min($porEstado))->toBeGreaterThan(0);
});

it('no duplica los datos ni toca los que ya había', function () {
    $previa = Production::factory()->create(['name' => 'Producción propia']);

    $this->seed(DemoSeeder::class);
    $conteos = [Artist::count(), Production::count(), Song::count(), VersionReview::count()];
    $this->seed(DemoSeeder::class);

    expect([Artist::count(), Production::count(), Song::count(), VersionReview::count()])->toBe($conteos)
        ->and($previa->fresh()?->name)->toBe('Producción propia');
});

it('se niega a correr en producción', function () {
    $this->app['env'] = 'production';

    expect(fn () => app(DemoSeeder::class)->run())->toThrow(RuntimeException::class)
        ->and(Production::count())->toBe(0);
});
