<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Models\Artist;
use App\Models\Production;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-33 — Calendario del productor: GET /api/v1/studio-sessions?from=&to=
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-22.md §3.5, §3.10, §3.12 y §4 (#15). Devuelve
| las sesiones que se cruzan con [from, to), en todos los estados, sin
| paginar y sin una consulta por sesión.
|
*/

beforeEach(fn () => $this->travelTo(CarbonImmutable::parse(INSTANTE_DE_SESIONES)));

/** Semana del 7 al 14 de diciembre en UTC-5. */
const SEMANA_DESDE = '2026-12-07T00:00:00-05:00';
const SEMANA_HASTA = '2026-12-14T00:00:00-05:00';

function urlDelCalendario(string $desde = SEMANA_DESDE, string $hasta = SEMANA_HASTA): string
{
    return urlDeSesiones().'?'.http_build_query(['from' => $desde, 'to' => $hasta]);
}

/** Usuario con un artista vinculado: quien crea una sesión con él es el artista. */
function usuarioArtista(string $nombre, bool $borrado = false): User
{
    $usuario = User::factory()->create();
    $artista = Artist::factory()->create([
        'user_id' => $usuario->id,
        'name' => $nombre,
        'status' => ArtistStatus::Activo,
        'invitation_token' => null,
        'invitation_expires_at' => null,
    ]);

    if ($borrado) {
        $artista->delete();
    }

    return $usuario;
}

it('devuelve las sesiones que se cruzan con el rango', function () {
    $production = Production::factory()->create();
    // Se insertan desordenadas: el orden de la respuesta es el de starts_at.
    // Las de borde no son confirmadas porque se cruzan con las vecinas y la exclusión las rechazaría.
    $cruzaElFinal = crearSesion($production, '2026-12-13T23:00:00-05:00', '2026-12-14T01:00:00-05:00');
    $soloTocaElInicio = crearSesion($production, '2026-12-06T20:00:00-05:00', '2026-12-07T00:00:00-05:00', 'solicitada');
    $solicitada = crearSesion($production, '2026-12-10T10:00:00-05:00', '2026-12-10T12:00:00-05:00', 'solicitada');
    $cruzaElInicio = crearSesion($production, '2026-12-06T22:00:00-05:00', '2026-12-07T01:00:00-05:00');
    $empiezaEnElFinal = crearSesion($production, '2026-12-14T00:00:00-05:00', '2026-12-14T02:00:00-05:00', 'cancelada');
    $cancelada = crearSesion($production, '2026-12-09T10:00:00-05:00', '2026-12-09T12:00:00-05:00', 'cancelada');
    $confirmada = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    $otraSemana = crearSesion($production, '2026-12-20T10:00:00-05:00', '2026-12-20T12:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $response = $this->getJson(urlDelCalendario());

    $response->assertOk()->assertJsonMissingPath('meta')->assertJsonMissingPath('links');

    expect(collect($response->json('data'))->pluck('id')->all())
        ->toBe([$cruzaElInicio, $confirmada, $cancelada, $solicitada, $cruzaElFinal])
        ->and(collect($response->json('data'))->pluck('status')->all())
        ->toBe(['confirmada', 'confirmada', 'cancelada', 'solicitada', 'confirmada'])
        ->and($response->json('data.1.starts_at'))->toBe('2026-12-08T15:00:00+00:00')
        ->and($response->json('data.1.production'))->toBe(['id' => $production->id, 'name' => $production->name]);

    foreach ($response->json('data') as $sesion) {
        expect(array_keys($sesion))->toEqualCanonicalizing(CAMPOS_DE_SESION);
    }

    expect(collect($response->json('data'))->pluck('id'))
        ->not->toContain($soloTocaElInicio)
        ->not->toContain($empiezaEnElFinal)
        ->not->toContain($otraSemana);
});

it('ordena por inicio y desempata por id', function () {
    $production = Production::factory()->create();
    // Ids fijos e insertadas en orden inverso al de su id, para que el desempate no acierte por azar.
    $mayor = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
    $menor = '00000000-0000-4000-8000-000000000000';
    $primera = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00', 'cancelada');
    $segunda = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00', 'solicitada');
    DB::table('studio_sessions')->where('id', $primera)->update(['id' => $mayor]);
    DB::table('studio_sessions')->where('id', $segunda)->update(['id' => $menor]);
    impersonarToken(claimsDeToken('productor'));

    $ids = collect($this->getJson(urlDelCalendario())->assertOk()->json('data'))->pluck('id')->all();

    expect($ids)->toBe([$menor, $mayor]);
});

it('devuelve una lista vacía si no hay sesiones en el rango', function () {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDelCalendario())
        ->assertOk()
        ->assertExactJson(['data' => []]);
});

it('valida el rango', function (array $consulta, string $campo) {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDeSesiones().'?'.http_build_query($consulta))
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonValidationErrors([$campo]);
})->with([
    'sin desde' => [['to' => SEMANA_HASTA], 'from'],
    'sin hasta' => [['from' => SEMANA_DESDE], 'to'],
    'desde sin offset' => [['from' => '2026-12-07T00:00:00', 'to' => SEMANA_HASTA], 'from'],
    'desde con Z' => [['from' => '2026-12-07T05:00:00Z', 'to' => SEMANA_HASTA], 'from'],
    'hasta sin offset' => [['from' => SEMANA_DESDE, 'to' => '2026-12-14T00:00:00'], 'to'],
    'hasta igual a desde' => [['from' => SEMANA_DESDE, 'to' => SEMANA_DESDE], 'to'],
    'hasta antes de desde' => [['from' => SEMANA_HASTA, 'to' => SEMANA_DESDE], 'to'],
    'más de 62 días' => [['from' => '2026-12-01T00:00:00-05:00', 'to' => '2027-02-01T00:00:01-05:00'], 'to'],
]);

it('acepta un rango de 62 días exactos', function () {
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDelCalendario('2026-12-01T00:00:00-05:00', '2027-02-01T00:00:00-05:00'))->assertOk();
});

it('muestra las sesiones de una producción borrada', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    $production->delete();
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDelCalendario())
        ->assertOk()
        ->assertJsonPath('data.0.id', $id)
        ->assertJsonPath('data.0.production', ['id' => $production->id, 'name' => $production->name]);
});

it('dice quién creó cada sesión', function () {
    $production = Production::factory()->create();
    $productor = User::factory()->create();
    $artista = usuarioArtista('Luna Rivera');
    $artistaBorrado = usuarioArtista('Mar Quintero', borrado: true);
    crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00', creador: $productor);
    crearSesion($production, '2026-12-09T10:00:00-05:00', '2026-12-09T12:00:00-05:00', 'solicitada', $artista);
    crearSesion($production, '2026-12-10T10:00:00-05:00', '2026-12-10T12:00:00-05:00', 'solicitada', $artistaBorrado);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->getJson(urlDelCalendario())->assertOk();

    expect($response->json('data.0.created_by'))->toBe($productor->id)
        ->and($response->json('data.0.creator'))->toBe(['role' => 'productor', 'name' => null])
        ->and($response->json('data.1.created_by'))->toBe($artista->id)
        ->and($response->json('data.1.creator'))->toBe(['role' => 'artista', 'name' => 'Luna Rivera'])
        ->and($response->json('data.2.creator'))->toBe(['role' => 'artista', 'name' => 'Mar Quintero']);
});

it('no hace una consulta por sesión', function () {
    // Cada sesión con su propia producción y su propio autor, la mitad artistas.
    $sembrar = function (int $cantidad, string $dia): void {
        foreach (range(1, $cantidad) as $n) {
            $hora = sprintf('%02d', 8 + $n);
            $creador = $n % 2 === 0 ? usuarioArtista("Artista {$dia}-{$n}") : User::factory()->create();
            crearSesion(
                Production::factory()->create(),
                "{$dia}T{$hora}:00:00-05:00",
                "{$dia}T{$hora}:30:00-05:00",
                $n % 3 === 0 ? 'cancelada' : 'confirmada',
                $creador,
            );
        }
    };
    $contar = function (string $desde, string $hasta): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson(urlDelCalendario($desde, $hasta))->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    $sembrar(2, '2026-12-08');
    $sembrar(8, '2026-12-16');
    impersonarToken(claimsDeToken('productor'));

    $conDos = $contar('2026-12-08T00:00:00-05:00', '2026-12-09T00:00:00-05:00');
    $conOcho = $contar('2026-12-16T00:00:00-05:00', '2026-12-17T00:00:00-05:00');

    expect($conOcho)->toBe($conDos);
});

it('solo el productor ve el calendario', function (?string $rol) {
    $production = artistaConAcceso();
    crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    impersonarToken(claimsDeToken($rol));

    $this->getJson(urlDelCalendario())
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with(['artista con acceso' => 'artista', 'desconocido', 'sin rol' => null]);

it('rechaza sin identidad', function () {
    exigirRuta('GET', 'api/v1/studio-sessions');

    $this->getJson(urlDelCalendario())
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});
