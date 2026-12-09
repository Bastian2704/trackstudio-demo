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
| TS-34 (docs/specs/backend/HU-23.md §3.3 y §4, #1–#6): el artista ve las
| sesiones de sus producciones y, en `busy`, solo el inicio y el fin de las
| confirmadas ajenas.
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
        ->and($response->json('data.1.production'))->toBe(produccionDeSesion($production));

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
        ->assertExactJson(['data' => [], 'busy' => []]);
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
    $production->artist()->sole()->delete();
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDelCalendario())
        ->assertOk()
        ->assertJsonPath('data.0.id', $id)
        ->assertJsonPath('data.0.production', produccionDeSesion($production));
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

it('el rol desconocido no ve el calendario', function (?string $rol) {
    $production = artistaConAcceso();
    crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    impersonarToken(claimsDeToken($rol));

    $this->getJson(urlDelCalendario())
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
})->with(['desconocido', 'sin rol' => null]);

it('rechaza sin identidad', function () {
    exigirRuta('GET', 'api/v1/studio-sessions');

    $this->getJson(urlDelCalendario())
        ->assertUnauthorized()
        ->assertJsonPath('code', 'UNAUTHENTICATED');
});

/*
|--------------------------------------------------------------------------
| TS-34 — Calendario del artista (HU-23 §3.3, #1–#5)
|--------------------------------------------------------------------------
*/

it('el artista ve las sesiones de sus producciones', function () {
    $production = artistaConAcceso();
    $artista = usuarioDelToken();
    $ajena = Production::factory()->create();
    $cancelada = crearSesion($production, '2026-12-10T10:00:00-05:00', '2026-12-10T12:00:00-05:00', 'cancelada');
    $confirmada = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    $pasada = crearSesion($production, '2026-12-01T10:00:00-05:00', '2026-12-01T12:00:00-05:00');
    $solicitada = crearSesion($production, '2026-12-09T10:00:00-05:00', '2026-12-09T12:00:00-05:00', 'solicitada', $artista);
    $deOtro = crearSesion($ajena, '2026-12-09T14:00:00-05:00', '2026-12-09T16:00:00-05:00', 'solicitada');
    impersonarToken(claimsDeToken('artista'));

    $response = $this->getJson(urlDelCalendario('2026-11-30T00:00:00-05:00', SEMANA_HASTA))->assertOk();

    expect(collect($response->json('data'))->pluck('id')->all())
        ->toBe([$pasada, $confirmada, $solicitada, $cancelada])
        ->not->toContain($deOtro)
        ->and($response->json('data.0.production'))->toBe(produccionDeSesion($production))
        ->and($response->json('data.2.creator'))->toBe(['role' => 'artista', 'name' => $production->artist->name]);

    foreach ($response->json('data') as $sesion) {
        expect(array_keys($sesion))->toEqualCanonicalizing(CAMPOS_DE_SESION);
    }
});

it('el artista ve como ocupadas solo las confirmadas ajenas', function () {
    $production = artistaConAcceso();
    $ajena = Production::factory()->create();
    $propia = crearSesion($production, '2026-12-11T10:00:00-05:00', '2026-12-11T12:00:00-05:00');
    crearSesion($ajena, '2026-12-08T14:00:00-05:00', '2026-12-08T16:00:00-05:00');
    crearSesion($ajena, '2026-12-09T14:00:00-05:00', '2026-12-09T16:00:00-05:00', 'solicitada');
    crearSesion($ajena, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00', 'cancelada');
    crearSesion($ajena, '2026-12-11T14:00:00-05:00', '2026-12-11T16:00:00-05:00', 'rechazada');
    // Fuera del rango por sus bordes: termina justo en `from` o empieza justo en `to`.
    crearSesion($ajena, '2026-12-06T22:00:00-05:00', '2026-12-07T00:00:00-05:00');
    crearSesion($ajena, '2026-12-14T00:00:00-05:00', '2026-12-14T02:00:00-05:00');
    // Insertada la última: el orden de `busy` es el de su inicio.
    crearSesion($ajena, '2026-12-08T08:00:00-05:00', '2026-12-08T10:00:00-05:00');
    impersonarToken(claimsDeToken('artista'));

    $response = $this->getJson(urlDelCalendario())->assertOk();

    expect($response->json('busy'))->toBe([
        ['starts_at' => '2026-12-08T13:00:00+00:00', 'ends_at' => '2026-12-08T15:00:00+00:00'],
        ['starts_at' => '2026-12-08T19:00:00+00:00', 'ends_at' => '2026-12-08T21:00:00+00:00'],
    ])->and(collect($response->json('data'))->pluck('id')->all())->toBe([$propia]);
});

it('sin acceso vigente el artista no ve nada', function (Closure $preparar) {
    $production = $preparar();
    crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    crearSesion(Production::factory()->create(), '2026-12-09T10:00:00-05:00', '2026-12-09T12:00:00-05:00');
    impersonarToken(claimsDeToken('artista'));

    $this->getJson(urlDelCalendario())
        ->assertOk()
        ->assertExactJson(['data' => [], 'busy' => []]);
})->with([
    'acceso revocado' => [fn (): Production => artistaConAcceso(acceso: ['granted_at' => now()->subDay(), 'revoked_at' => now()])],
    'artista inactivo' => [fn (): Production => artistaConAcceso(['status' => ArtistStatus::Inactivo])],
    'artista sin cuenta enlazada' => [function (): Production {
        User::query()->firstOrCreate(['auth0_sub' => claimsDeToken()['sub']]);

        return artistaConAcceso(['user_id' => null]);
    }],
]);

it('el productor recibe busy vacío aunque haya sesiones', function () {
    $production = Production::factory()->create();
    $id = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00');
    impersonarToken(claimsDeToken('productor'));

    $this->getJson(urlDelCalendario())
        ->assertOk()
        ->assertJsonPath('data.0.id', $id)
        ->assertJsonPath('busy', []);
});

it('el artista no hace una consulta por sesión', function () {
    $production = artistaConAcceso();
    $artista = usuarioDelToken();
    // La mitad en producciones suyas (cada una con su acceso), la otra mitad confirmadas ajenas.
    $sembrar = function (int $cantidad, string $dia) use ($production, $artista): void {
        foreach (range(1, $cantidad) as $n) {
            $hora = sprintf('%02d', 8 + $n);

            if ($n % 2 === 0) {
                $propia = Production::factory()->create(['artist_id' => $production->artist_id]);
                crearAcceso($propia);
                crearSesion($propia, "{$dia}T{$hora}:00:00-05:00", "{$dia}T{$hora}:30:00-05:00", 'solicitada', $artista);
            } else {
                crearSesion(Production::factory()->create(), "{$dia}T{$hora}:00:00-05:00", "{$dia}T{$hora}:30:00-05:00");
            }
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
    impersonarToken(claimsDeToken('artista'));

    $conDos = $contar('2026-12-08T00:00:00-05:00', '2026-12-09T00:00:00-05:00');
    $conOcho = $contar('2026-12-16T00:00:00-05:00', '2026-12-17T00:00:00-05:00');

    expect($conOcho)->toBe($conDos);
});

// TS-102 §3.5 (#14): los dos roles ven la respuesta; un bloque ocupado no la lleva.
it('el calendario trae la respuesta del artista y busy no', function () {
    $production = artistaConAcceso();
    $propia = crearSesion($production, '2026-12-08T10:00:00-05:00', '2026-12-08T12:00:00-05:00', asistencia: 'no_asistira');
    crearSesion(Production::factory()->create(), '2026-12-09T10:00:00-05:00', '2026-12-09T12:00:00-05:00', asistencia: 'no_asistira');

    foreach (['productor', 'artista'] as $rol) {
        impersonarToken(claimsDeToken($rol));
        $response = $this->getJson(urlDelCalendario())->assertOk();

        expect(collect($response->json('data'))->firstWhere('id', $propia)['artist_attendance'] ?? null)
            ->toBe('no_asistira', "El {$rol} no recibe la respuesta del artista.");
    }

    expect($response->json('busy'))->toBe([
        ['starts_at' => '2026-12-09T15:00:00+00:00', 'ends_at' => '2026-12-09T17:00:00+00:00'],
    ]);
});
