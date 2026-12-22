<?php

declare(strict_types=1);

use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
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
        ->and(array_column($entregas['undated'], 'name'))->toBe(['Demo acústica'])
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
