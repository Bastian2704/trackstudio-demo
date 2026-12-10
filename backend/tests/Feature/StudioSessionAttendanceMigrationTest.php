<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-102 — Relleno de la respuesta del artista en las filas existentes
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-102.md §3.8 y §4 (#18). La migración se deshace y
| se vuelve a aplicar dentro de la transacción del test, con filas sembradas
| sin la columna, como las que hay en staging y producción.
|
*/

const MIGRACION_DE_ASISTENCIA = '2026_12_09_120000_add_artist_attendance_to_studio_sessions_table.php';

function usuarioConArtista(bool $borrado = false): User
{
    $usuario = User::factory()->create();
    $artista = Artist::factory()->create([
        'user_id' => $usuario->id,
        'status' => ArtistStatus::Activo,
        'invitation_token' => null,
        'invitation_expires_at' => null,
    ]);

    if ($borrado) {
        $artista->delete();
    }

    return $usuario;
}

it('rellena con asistira las sesiones que creó un artista', function () {
    $archivo = database_path('migrations/'.MIGRACION_DE_ASISTENCIA);
    expect(file_exists($archivo))->toBeTrue('Falta la migración de TS-102.');

    $migracion = require $archivo;
    $migracion->down();

    $production = Production::factory()->create();
    $delProductor = crearSesion($production, '2026-12-10T10:00:00-05:00', '2026-12-10T12:00:00-05:00');
    $delArtista = crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'solicitada', usuarioConArtista());
    $deUnBorrado = crearSesion($production, '2026-12-11T14:00:00-05:00', '2026-12-11T16:00:00-05:00', 'confirmada', usuarioConArtista(borrado: true));

    $migracion->up();

    $respuestas = DB::table('studio_sessions')->pluck('artist_attendance', 'id');

    expect($respuestas[$delProductor])->toBe('sin_responder')
        ->and($respuestas[$delArtista])->toBe('asistira')
        ->and($respuestas[$deUnBorrado])->toBe('asistira');
});
