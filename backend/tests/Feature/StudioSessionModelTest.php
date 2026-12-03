<?php

declare(strict_types=1);

use App\Enums\SessionStatus;
use App\Models\Production;
use App\Models\StudioSession;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Modelo StudioSession (HU-22 §3.2)
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.2 y §4 (#4). Las filas se insertan con
| `crearSesion()` (SQL) para probar el modelo al leer, no al escribir.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

it('castea el estado y las fechas, y relaciona la producción y el autor', function () {
    expect(enum_exists(SessionStatus::class))->toBeTrue('Falta el enum SessionStatus.')
        ->and(class_exists(StudioSession::class))->toBeTrue('Falta el modelo StudioSession.');

    $production = Production::factory()->create();
    $autor = User::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', creador: $autor);

    $sesion = StudioSession::query()->findOrFail($id);

    expect($sesion->status)->toBe(SessionStatus::Confirmada)
        ->and($sesion->starts_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($sesion->starts_at->toIso8601String())->toBe('2026-12-10T19:00:00+00:00')
        ->and($sesion->ends_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($sesion->ends_at->toIso8601String())->toBe('2026-12-10T21:00:00+00:00')
        ->and($sesion->cancelled_at)->toBeNull()
        ->and($sesion->production->is($production))->toBeTrue()
        ->and($sesion->creator->is($autor))->toBeTrue()
        ->and($production->studioSessions()->pluck('id')->all())->toBe([$id]);
});

it('castea la fecha de cancelación de una sesión cancelada', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'cancelada');

    $sesion = StudioSession::query()->findOrFail($id);

    expect($sesion->status)->toBe(SessionStatus::Cancelada)
        ->and($sesion->cancelled_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($sesion->cancelled_at->toIso8601String())->toBe('2026-12-02T15:00:00+00:00');
});

it('cubre los tres estados del ERD', function () {
    expect(array_map(fn (SessionStatus $estado): string => $estado->value, SessionStatus::cases()))
        ->toBe(['solicitada', 'confirmada', 'cancelada']);
});

// D6.8: factories para todos los modelos.
it('la factory crea una sesión confirmada válida', function () {
    $sesion = StudioSession::factory()->create();

    expect($sesion->status)->toBe(SessionStatus::Confirmada)
        ->and($sesion->cancelled_at)->toBeNull()
        ->and($sesion->ends_at->greaterThan($sesion->starts_at))->toBeTrue()
        ->and($sesion->production)->toBeInstanceOf(Production::class)
        ->and($sesion->creator)->toBeInstanceOf(User::class);
});
