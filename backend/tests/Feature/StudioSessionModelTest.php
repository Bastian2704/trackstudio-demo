<?php

declare(strict_types=1);

use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use App\Models\Production;
use App\Models\StudioSession;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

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

it('cubre los cuatro estados del ERD', function () {
    expect(array_map(fn (SessionStatus $estado): string => $estado->value, SessionStatus::cases()))
        ->toBe(['solicitada', 'confirmada', 'cancelada', 'rechazada']);
});

// TS-34, enmienda del rechazo (HU-23 backend §3.10, #36).
it('castea el rechazo y su motivo', function () {
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'rechazada');
    DB::table('studio_sessions')->where('id', $id)->update(['rejection_reason' => 'Sin ingeniero ese día.']);

    $sesion = StudioSession::query()->findOrFail($id);

    expect($sesion->status)->toBe(SessionStatus::Rechazada)
        ->and($sesion->rejected_at)->toBeInstanceOf(CarbonImmutable::class)
        ->and($sesion->rejected_at->toIso8601String())->toBe('2026-12-02T15:00:00+00:00')
        ->and($sesion->rejection_reason)->toBe('Sin ingeniero ese día.');
});

it('la base exige la coherencia del rechazo', function (string $status, ?string $rechazo, ?string $motivo) {
    $production = Production::factory()->create();

    expect(fn () => DB::table('studio_sessions')->insert([
        'id' => (string) Str::uuid(),
        'production_id' => $production->id,
        'starts_at' => '2026-12-10T14:00:00-05:00',
        'ends_at' => '2026-12-10T16:00:00-05:00',
        'status' => $status,
        'created_by' => User::factory()->create()->id,
        'cancelled_at' => null,
        'rejected_at' => $rechazo,
        'rejection_reason' => $motivo,
        'created_at' => now(),
        'updated_at' => now(),
    ]))->toThrow(QueryException::class, '23514');
})->with([
    'rechazada sin fecha de rechazo' => ['rechazada', null, null],
    'fecha de rechazo en una solicitada' => ['solicitada', '2026-12-02T15:00:00+00:00', null],
    'motivo en una confirmada' => ['confirmada', null, 'Motivo.'],
]);

// D6.8: factories para todos los modelos.
it('la factory crea una sesión confirmada válida', function () {
    $sesion = StudioSession::factory()->create();

    expect($sesion->status)->toBe(SessionStatus::Confirmada)
        ->and($sesion->cancelled_at)->toBeNull()
        ->and($sesion->ends_at->greaterThan($sesion->starts_at))->toBeTrue()
        ->and($sesion->production)->toBeInstanceOf(Production::class)
        ->and($sesion->creator)->toBeInstanceOf(User::class);
});

/*
|--------------------------------------------------------------------------
| TS-102 — Respuesta del artista (docs/specs/backend/TS-102.md §3.1, #15 y #16)
|--------------------------------------------------------------------------
*/

it('cubre las tres respuestas del ERD', function () {
    expect(array_map(fn (SessionAttendance $respuesta): string => $respuesta->value, SessionAttendance::cases()))
        ->toBe(['sin_responder', 'asistira', 'no_asistira']);
});

it('castea la respuesta del artista', function () {
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', asistencia: 'no_asistira');

    expect(StudioSession::query()->findOrFail($id)->artist_attendance)->toBe(SessionAttendance::NoAsistira);
});

it('sin respuesta la fila queda en sin_responder', function () {
    $id = crearSesion(Production::factory()->create(), '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');

    expect(DB::table('studio_sessions')->where('id', $id)->value('artist_attendance'))->toBe('sin_responder');
});

it('la base exige una respuesta válida', function (?string $asistencia, string $error) {
    expect(fn () => DB::table('studio_sessions')->insert([
        'id' => (string) Str::uuid(),
        'production_id' => Production::factory()->create()->id,
        'starts_at' => '2026-12-10T14:00:00-05:00',
        'ends_at' => '2026-12-10T16:00:00-05:00',
        'status' => 'confirmada',
        'created_by' => User::factory()->create()->id,
        'artist_attendance' => $asistencia,
        'created_at' => now(),
        'updated_at' => now(),
    ]))->toThrow(QueryException::class, $error);
})->with([
    'fuera del catálogo' => ['quizas', '23514'],
    'nula' => [null, '23502'],
]);
