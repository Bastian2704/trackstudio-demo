<?php

declare(strict_types=1);

use App\Auth\UserRepository;
use App\Contracts\AudioStorageContract;
use App\Contracts\HashVerifierContract;
use App\Contracts\MailerContract;
use App\Enums\ArtistStatus;
use App\Enums\AudioContentType;
use App\Models\Artist;
use App\Models\Comment;
use App\Models\Production;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use Auth0\Laravel\Entities\CredentialEntity;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use GuzzleHttp\Psr7\Response;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\Sequence;
use Illuminate\Http\Request;
use Illuminate\Mail\Mailable;
use Illuminate\Routing\Route as DefinicionDeRuta;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Psr\Http\Client\ClientInterface;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;
use Sentry\ClientBuilder;
use Sentry\Event;
use Sentry\SentrySdk;
use Sentry\State\HubInterface;
use Sentry\Transport\Result;
use Sentry\Transport\ResultStatus;
use Sentry\Transport\TransportInterface;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| Feature y Unit extienden el TestCase de Laravel: los tests de Unit de este
| proyecto necesitan el contenedor (leen `config()`), así que también arrancan
| la aplicación. Ver `backend/docs/nomenclatura.md` §8 para qué va en cada
| carpeta. `RefreshDatabase` no se activa aquí de forma global: lo declara
| con `uses()` cada archivo que toca la base de datos.
|
*/

pest()->extend(TestCase::class)->in('Feature', 'Unit');

/*
|--------------------------------------------------------------------------
| Helpers de HU-03 (docs/specs/backend/HU-03.md §4)
|--------------------------------------------------------------------------
|
| Hay dos formas de autenticar un request en la suite, y no son equivalentes:
|
| - `impersonarToken()` se salta el guard. Sirve para probar lo que hacemos
|   DESPUÉS de validar (rol, Resource).
| - `firmarJwt()` + `configurarSdkDePrueba()` pasan por el guard real con un
|   JWT RS256 de verdad. Sirven para probar que NUESTRA configuración del SDK
|   rechaza lo que debe.
|
*/

const DOMINIO_DE_PRUEBA = 'tenant-de-prueba.auth0.test';
const AUDIENCE_DE_PRUEBA = 'https://api.trackstudio.test';
const RUTA_PROTEGIDA_DE_PRUEBA = '/api/v1/__test/protegida';

/**
 * Impersona un access token de Auth0 que YA pasó la validación criptográfica.
 *
 * El usuario se construye pasando los claims por `UserRepository::fromAccessToken()`,
 * que es donde vive la extracción del rol: lo que se salta es el guard, no
 * nuestro código.
 *
 * @param  array<string, mixed>  $claims
 */
function impersonarToken(array $claims): void
{
    $usuario = (new UserRepository)->fromAccessToken($claims);

    auth('auth0-api')->setImpersonating(
        new CredentialEntity(user: $usuario, accessTokenDecoded: $claims),
    );
}

/**
 * Claims mínimos de un access token, con el rol en el claim namespaced que diga
 * la configuración. El namespace se LEE de `config('auth0.roles_claim')`, nunca
 * se escribe literal en un test: si el test copiara el literal, dejaría de
 * detectar que el código lo tiene incrustado (HU-03 §3.2).
 *
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function claimsDeToken(?string $rol = null, array $extra = []): array
{
    $claimDeRoles = config('auth0.roles_claim');

    // Si esto falla, falta la clave de config, no el test.
    expect($claimDeRoles)->toBeString()->not->toBeEmpty();

    return array_merge(
        ['sub' => 'auth0|65f1a2b3c4d5e6f7a8b9c0d1'],
        $rol === null ? [] : [$claimDeRoles => [$rol]],
        $extra,
    );
}

/**
 * Los claims de `claimsDeToken()` más los que el guard verifica: `iss`, `aud`,
 * `iat` y `exp`, todos válidos para la config de `configurarSdkDePrueba()`.
 * Cada test de rechazo sobreescribe exactamente UNO vía `$extra`.
 *
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function claimsDeTokenFirmado(?string $rol = null, array $extra = []): array
{
    return claimsDeToken($rol, array_merge([
        'iss' => 'https://'.DOMINIO_DE_PRUEBA.'/',
        'aud' => [AUDIENCE_DE_PRUEBA],
        'iat' => time() - 60,
        'exp' => time() + 3600,
        'azp' => 'cliente-spa-de-prueba',
    ], $extra));
}

/**
 * Par de claves RSA de prueba, generado una vez por nombre y por proceso.
 * `principal` es la que se publica en el JWKS; cualquier otro nombre da una
 * clave que el SDK no conoce.
 *
 * @return array{privada: OpenSSLAsymmetricKey, jwk: array<string, mixed>}
 */
function claveDePrueba(string $nombre = 'principal'): array
{
    /** @var array<string, array{privada: OpenSSLAsymmetricKey, jwk: array<string, mixed>}> $claves */
    static $claves = [];

    if (isset($claves[$nombre])) {
        return $claves[$nombre];
    }

    $privada = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    expect($privada)->toBeInstanceOf(OpenSSLAsymmetricKey::class);

    // El JWKS de Auth0 publica cada clave con su certificado (`x5c`) además de
    // `n`/`e`. Se emiten los dos para no depender de cuál lea el SDK.
    $solicitud = openssl_csr_new(['commonName' => $nombre], $privada, ['digest_alg' => 'sha256']);
    $certificado = openssl_csr_sign($solicitud, null, $privada, 1, ['digest_alg' => 'sha256']);
    openssl_x509_export($certificado, $pem);

    $rsa = openssl_pkey_get_details($privada)['rsa'];

    return $claves[$nombre] = [
        'privada' => $privada,
        'jwk' => [
            'kty' => 'RSA',
            'use' => 'sig',
            'alg' => 'RS256',
            'kid' => "clave-de-prueba-{$nombre}",
            'n' => base64Url($rsa['n']),
            'e' => base64Url($rsa['e']),
            'x5c' => [preg_replace('/-----[A-Z ]+-----|\s/', '', $pem)],
        ],
    ];
}

function base64Url(string $binario): string
{
    return rtrim(strtr(base64_encode($binario), '+/', '-_'), '=');
}

/**
 * Firma un JWT RS256. La cabecera anuncia SIEMPRE el `kid` de la clave
 * publicada; `$firmadoCon` decide con qué clave se firma de verdad. Firmar con
 * otra produce un token que dice ser nuestro y cuya firma no verifica.
 *
 * @param  array<string, mixed>  $claims
 */
function firmarJwt(array $claims, string $firmadoCon = 'principal'): string
{
    $cabecera = ['alg' => 'RS256', 'typ' => 'JWT', 'kid' => claveDePrueba()['jwk']['kid']];

    $contenido = base64Url(json_encode($cabecera, JSON_THROW_ON_ERROR))
        .'.'.base64Url(json_encode($claims, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));

    openssl_sign($contenido, $firma, claveDePrueba($firmadoCon)['privada'], OPENSSL_ALGO_SHA256);

    return $contenido.'.'.base64Url($firma);
}

/**
 * Apunta el SDK de Auth0 a un tenant de prueba y le entrega el JWKS sin red:
 * cualquier petición HTTP que haga el SDK recibe la clave pública `principal`.
 *
 * El guard arma su `SdkConfiguration` con `auth0.guards.default` más la sección
 * que nombre su clave `configuration`, y pasa `httpClient` tal cual al SDK.
 * Confirmado contra `auth0/login` 7 instalado (HU-03 §6, 2026-09-30).
 *
 * @param  array<string, mixed>  $sobreescribir  claves de `auth0.guards.default`
 */
function configurarSdkDePrueba(array $sobreescribir = []): void
{
    $jwks = json_encode(['keys' => [claveDePrueba()['jwk']]], JSON_THROW_ON_ERROR);

    $cliente = new class($jwks) implements ClientInterface
    {
        public function __construct(private string $jwks) {}

        public function sendRequest(RequestInterface $request): ResponseInterface
        {
            return new Response(200, ['Content-Type' => 'application/json'], $this->jwks);
        }
    };

    config(['auth0.guards.default' => array_merge([
        'strategy' => 'api',
        'domain' => DOMINIO_DE_PRUEBA,
        'audience' => [AUDIENCE_DE_PRUEBA],
        'httpClient' => $cliente,
    ], $sobreescribir)]);
}

/**
 * Ruta desechable detrás del guard. Devuelve el rol del usuario del request
 * para que un test pueda afirmar que llegó hasta nuestro repositorio.
 */
function registrarRutaProtegida(): void
{
    Route::middleware(['api', 'auth:auth0-api'])
        ->get(RUTA_PROTEGIDA_DE_PRUEBA, fn (Request $request) => ['rol' => $request->user()?->role]);
}

/**
 * Sustituye la red de Sentry por una lista en memoria y la devuelve.
 *
 * El cliente es el de la APLICACIÓN, con su configuración real; solo cambian el
 * transporte y un DSN ficticio, sin el cual el SDK no prepara eventos. Así los
 * tests inspeccionan el `Event` final que saldría en producción, no un mock.
 * El hub anterior se restaura solo al terminar el test.
 *
 * @return ArrayObject<int, Event>
 */
function capturarEventosDeSentry(): ArrayObject
{
    /** @var ArrayObject<int, Event> $eventos */
    $eventos = new ArrayObject;

    $transporte = new class($eventos) implements TransportInterface
    {
        /** @param ArrayObject<int, Event> $eventos */
        public function __construct(private ArrayObject $eventos) {}

        public function send(Event $event): Result
        {
            $this->eventos->append($event);

            return new Result(ResultStatus::success(), $event);
        }

        public function close(?int $timeout = null): Result
        {
            return new Result(ResultStatus::success());
        }
    };

    config(['sentry.dsn' => 'https://public@example.com/1']);

    $hubAnterior = SentrySdk::getCurrentHub();

    app()->extend(ClientBuilder::class, fn (ClientBuilder $constructor) => $constructor->setTransport($transporte));
    app()->forgetInstance(HubInterface::class);
    app(HubInterface::class);

    // `beforeApplicationDestroyed()` es protegido: se invoca desde dentro del test.
    (fn () => $this->beforeApplicationDestroyed(fn () => SentrySdk::setCurrentHub($hubAnterior)))
        ->call(test()->target);

    return $eventos;
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-05 (docs/specs/backend/HU-05.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `ArtistResource` (spec §3.5). Ni una más: D4.2 filtra, no vuelca. */
const CAMPOS_DE_ARTISTA = ['id', 'name', 'email', 'status', 'created_at', 'updated_at'];

/** ISO 8601 con offset explícito (D3.2), p. ej. `2026-10-05T14:03:11+00:00`. */
const FORMATO_ISO_8601_CON_OFFSET = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/';

/**
 * Cuerpo válido de alta/edición de artista. Cada test cambia solo lo que prueba.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeArtista(array $cambios = []): array
{
    return array_merge([
        'name' => 'Luna Rivera',
        'email' => 'luna.rivera@ejemplo.test',
    ], $cambios);
}

/**
 * Un 404 por ruta inexistente y un 404 del route model binding tienen el mismo
 * cuerpo D3.1. Sin esta precondición, los tests de «no encontrado» nacerían
 * verdes antes de que exista la ruta (compuerta C2).
 */
function exigirRuta(string $metodo, string $uri): void
{
    $registrada = collect(app('router')->getRoutes()->getRoutes())->contains(
        fn (DefinicionDeRuta $ruta): bool => $ruta->uri() === $uri && in_array($metodo, $ruta->methods(), true),
    );

    expect($registrada)->toBeTrue("La ruta {$metodo} {$uri} no está registrada.");
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-08 (docs/specs/backend/HU-08.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `ProductionResource` (spec §3.7; `due_date` desde TS-95 §3.2). */
const CAMPOS_DE_PRODUCCION = ['id', 'artist_id', 'name', 'format', 'due_date', 'created_at', 'updated_at'];

/**
 * Cuerpo válido de alta de producción. Cada test cambia solo lo que prueba.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeProduccion(string $artistId, array $cambios = []): array
{
    return array_merge([
        'artist_id' => $artistId,
        'name' => 'Sesiones del álbum',
        'format' => 'album',
    ], $cambios);
}

/**
 * Cuerpo PUT válido. `artist_id` no forma parte del contrato editable.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeEdicionDeProduccion(array $cambios = []): array
{
    return array_merge([
        'name' => 'Sesiones remasterizadas',
        'format' => 'ep',
    ], $cambios);
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-10 (docs/specs/backend/HU-10.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `SongResource` (spec §3.7). */
const CAMPOS_DE_CANCION = ['id', 'production_id', 'name', 'position', 'status', 'created_at', 'updated_at'];

/**
 * Cuerpo válido de alta de canción. La producción viaja en la URL.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeCancion(array $cambios = []): array
{
    return array_merge([
        'name' => 'Intro',
    ], $cambios);
}

/**
 * Cuerpo PUT válido: nombre y estado (spec §3.3).
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeEdicionDeCancion(array $cambios = []): array
{
    return array_merge([
        'name' => 'Intro (versión final)',
        'status' => 'en_progreso',
    ], $cambios);
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-13 (docs/specs/backend/HU-13.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `VersionResource` (spec §3.7). */
/** Ampliadas en HU-14 §3.8: label, description, duration_ms y verified_at; en TS-92 §3.6: review_status y review. */
const CAMPOS_DE_VERSION = ['id', 'song_id', 'version_number', 'label', 'description', 'change_category', 'content_type', 'size_bytes', 'duration_ms', 'upload_status', 'verified_at', 'created_at', 'updated_at', 'analysis', 'technical_check', 'review_status', 'review'];

/**
 * Cuerpo válido de la firma: un WAV de ~46 MB. El archivo no viaja (D7.1).
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeVersion(array $cambios = []): array
{
    return array_merge([
        'content_type' => 'audio/wav',
        'size_bytes' => 48211200,
    ], $cambios);
}

/**
 * Motivo válido de una versión nueva (TS-90 §4): categoría y texto.
 *
 * @return array{change_category: string, description: string}
 */
function datosDeMotivo(): array
{
    return [
        'change_category' => 'mezcla',
        'description' => 'Subí la voz en el estribillo.',
    ];
}

/**
 * Sustituye `AudioStorageContract` por un doble y devuelve sus llamadas.
 *
 * El doble firma un formulario de mentira que repite el key y el tipo
 * recibidos; con `$falla`, registra la llamada y lanza esa excepción. La
 * clase anónima se declara al ejecutarse, así que este archivo no exige que
 * el contrato exista hasta que un test la use.
 *
 * @return ArrayObject<int, array{key: string, content_type: AudioContentType, size_bytes: int}>
 */
function falsearAlmacenamientoDeAudio(?Throwable $falla = null): ArrayObject
{
    /** @var ArrayObject<int, array{key: string, content_type: AudioContentType, size_bytes: int}> $llamadas */
    $llamadas = new ArrayObject;

    app()->instance(AudioStorageContract::class, new class($llamadas, $falla) implements AudioStorageContract
    {
        /** @param ArrayObject<int, array{key: string, content_type: AudioContentType, size_bytes: int}> $llamadas */
        public function __construct(private ArrayObject $llamadas, private ?Throwable $falla) {}

        public function presignUpload(string $key, AudioContentType $contentType, int $sizeBytes): array
        {
            $this->llamadas->append(['key' => $key, 'content_type' => $contentType, 'size_bytes' => $sizeBytes]);

            if ($this->falla !== null) {
                throw $this->falla;
            }

            return [
                'url' => 'https://bucket-de-prueba.s3.amazonaws.com/',
                'fields' => [
                    'key' => $key,
                    'Content-Type' => $contentType->value,
                    'Policy' => 'politica-de-prueba',
                    'X-Amz-Signature' => 'firma-de-prueba',
                ],
                'expires_at' => CarbonImmutable::now()->addMinutes(15),
            ];
        }

        /** HU-13 y HU-14 nunca firman una lectura (HU-16 §4). */
        public function presignDownload(string $key): array
        {
            throw new LogicException('La subida no debe firmar una lectura.');
        }
    });

    return $llamadas;
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-09 (docs/specs/backend/HU-09.md §4)
|--------------------------------------------------------------------------
*/

/**
 * Crea `$cantidad` canciones vigentes en la producción, con posiciones 1..n.
 *
 * @return Collection<int, Song>
 */
function crearCanciones(Production $production, int $cantidad): Collection
{
    return Song::factory()
        ->count($cantidad)
        ->sequence(fn (Sequence $sequence): array => ['position' => $sequence->index + 1])
        ->create(['production_id' => $production->id]);
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-12 (docs/specs/backend/HU-12.md §4)
|--------------------------------------------------------------------------
*/

/**
 * Hace fallar en PostgreSQL todo UPDATE de `$tabla` que cumpla `$condicion`.
 *
 * Sirve para probar la atomicidad sin depender de cómo ni en qué orden
 * escribe el Service. `RefreshDatabase` revierte el trigger con el test.
 */
function fallarAlActualizar(string $tabla, string $condicion): void
{
    DB::unprepared(sprintf(<<<'SQL'
        CREATE FUNCTION fallo_inducido() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'fallo inducido';
        END $$;
        CREATE TRIGGER fallo_inducido BEFORE UPDATE ON %s
            FOR EACH ROW WHEN (%s) EXECUTE FUNCTION fallo_inducido();
        SQL, $tabla, $condicion));
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-14 (docs/specs/backend/HU-14.md §4)
|--------------------------------------------------------------------------
*/

/** MD5 de un objeto de una sola parte, como lo guarda la BD: sin comillas, en minúsculas. */
const ETAG_DE_PRUEBA = '9b2cf535f27731c974343645a3985328';

/**
 * Cuerpo válido de la confirmación: el ETag tal como llega en la cabecera de S3
 * (con comillas) y la duración leída del archivo.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeConfirmacion(array $cambios = []): array
{
    return array_merge([
        'etag' => '"'.ETAG_DE_PRUEBA.'"',
        'duration_ms' => 213450,
    ], $cambios);
}

/**
 * Sustituye `HashVerifierContract` por un doble y devuelve las keys consultadas.
 *
 * `$objeto` es lo que devolvería `HeadObject` (`null` = 403/404 de S3). Con
 * `$falla`, registra la consulta y lanza esa excepción.
 *
 * @param  array{etag: string, size_bytes: int}|null  $objeto
 * @return ArrayObject<int, string>
 */
function falsearVerificadorDeHash(?array $objeto, ?Throwable $falla = null): ArrayObject
{
    /** @var ArrayObject<int, string> $consultas */
    $consultas = new ArrayObject;

    app()->instance(HashVerifierContract::class, new class($consultas, $objeto, $falla) implements HashVerifierContract
    {
        /**
         * @param  ArrayObject<int, string>  $consultas
         * @param  array{etag: string, size_bytes: int}|null  $objeto
         */
        public function __construct(private ArrayObject $consultas, private ?array $objeto, private ?Throwable $falla) {}

        public function inspect(string $key): ?array
        {
            $this->consultas->append($key);

            if ($this->falla !== null) {
                throw $this->falla;
            }

            return $this->objeto;
        }
    });

    return $consultas;
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-16 (docs/specs/backend/HU-16.md §4)
|--------------------------------------------------------------------------
*/

/**
 * Sustituye `AudioStorageContract` por un doble de lectura y devuelve las keys
 * firmadas. Firma una URL de mentira con la key y caduca a los 15 min; firmar
 * una subida lanza, porque la reproducción nunca sube nada.
 *
 * @return ArrayObject<int, string>
 */
function falsearLecturaDeAudio(): ArrayObject
{
    /** @var ArrayObject<int, string> $firmadas */
    $firmadas = new ArrayObject;

    app()->instance(AudioStorageContract::class, new class($firmadas) implements AudioStorageContract
    {
        /** @param ArrayObject<int, string> $firmadas */
        public function __construct(private ArrayObject $firmadas) {}

        public function presignUpload(string $key, AudioContentType $contentType, int $sizeBytes): array
        {
            throw new LogicException('La reproducción no debe firmar una subida.');
        }

        public function presignDownload(string $key): array
        {
            $this->firmadas->append($key);

            return [
                'url' => "https://bucket-de-prueba.s3.amazonaws.com/{$key}?X-Amz-Signature=firma-de-prueba",
                'expires_at' => CarbonImmutable::now()->addMinutes(15),
            ];
        }
    });

    return $firmadas;
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-20 (docs/specs/backend/HU-20.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `ProductionAccessResource` (spec §3.3). */
const CAMPOS_DE_ACCESO = ['id', 'production_id', 'artist_id', 'granted_at', 'revoked_at', 'is_active'];

/** Base del frontend que los tests fijan para comprobar los enlaces de los correos. */
const FRONTEND_DE_PRUEBA = 'https://app.trackstudio.test';

/**
 * Sustituye `MailerContract` por un doble y devuelve los envíos.
 *
 * Con `$falla`, registra el intento y lanza esa excepción, como haría el
 * transporte SMTP caído. La clase anónima se declara al ejecutarse, así que
 * este archivo no exige que el contrato exista hasta que un test la use.
 *
 * @return ArrayObject<int, array{to: string, mail: Mailable}>
 */
function falsearCorreo(?Throwable $falla = null): ArrayObject
{
    /** @var ArrayObject<int, array{to: string, mail: Mailable}> $envios */
    $envios = new ArrayObject;

    app()->instance(MailerContract::class, new class($envios, $falla) implements MailerContract
    {
        /** @param ArrayObject<int, array{to: string, mail: Mailable}> $envios */
        public function __construct(private ArrayObject $envios, private ?Throwable $falla) {}

        public function send(string $to, Mailable $mail): void
        {
            $this->envios->append(['to' => $to, 'mail' => $mail]);

            if ($this->falla !== null) {
                throw $this->falla;
            }
        }
    });

    return $envios;
}

/**
 * Inserta una fila de `production_access` para el artista dueño de la
 * producción, sin pasar por el modelo ni por factories (que crearían padres
 * en cascada, trampa de v40). Devuelve el id.
 *
 * @param  array<string, mixed>  $cambios
 */
function crearAcceso(Production $production, array $cambios = []): string
{
    $id = (string) Str::uuid();

    DB::table('production_access')->insert(array_merge([
        'id' => $id,
        'production_id' => $production->id,
        'artist_id' => $production->artist_id,
        'granted_by' => User::factory()->create()->id,
        // Con `revoked_at` y sin `granted_at`, el otorgamiento no puede caer un segundo después.
        'granted_at' => $cambios['revoked_at'] ?? now(),
        'revoked_at' => null,
    ], $cambios));

    return $id;
}

/** Usuario local del `sub` que usa `claimsDeToken()`, o null si aún no existe. */
function usuarioDelToken(): ?User
{
    return User::query()->where('auth0_sub', claimsDeToken()['sub'])->first();
}

/**
 * Extrae el token en claro del enlace `{FRONTEND_DE_PRUEBA}/invitacion/{token}`
 * que trae el Mailable renderizado. Falla si el enlace no está.
 */
function tokenDelCorreo(Mailable $mail): string
{
    $patron = '#'.preg_quote(FRONTEND_DE_PRUEBA, '#').'/invitacion/([A-Za-z0-9]{64})#';

    expect(preg_match($patron, $mail->render(), $coincidencia))
        ->toBe(1, 'El correo no trae el enlace de invitación al frontend.');

    return $coincidencia[1];
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-21
|--------------------------------------------------------------------------
*/

/**
 * Monta la cadena completa de acceso efectivo para el `sub` de
 * `claimsDeToken()`: usuario local, artista enlazado, una producción suya y su
 * acceso. Devuelve la producción. Con `$artista` y `$acceso` se construyen los
 * casos negativos (inactivo, sin cuenta enlazada, revocado) sin repetir el montaje.
 *
 * @param  array<string, mixed>  $artista
 * @param  array<string, mixed>  $acceso
 */
function artistaConAcceso(array $artista = [], array $acceso = []): Production
{
    $usuario = User::query()->firstOrCreate(['auth0_sub' => claimsDeToken()['sub']]);

    $artist = Artist::factory()->create(array_merge([
        'user_id' => $usuario->id,
        'status' => ArtistStatus::Activo,
        'invitation_token' => null,
        'invitation_expires_at' => null,
    ], $artista));

    $production = Production::factory()->create(['artist_id' => $artist->id]);
    crearAcceso($production, $acceso);

    return $production;
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-17 (docs/specs/backend/HU-17.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `CommentResource` (spec §3.6). */
const CAMPOS_DE_COMENTARIO = ['id', 'version_id', 'author_id', 'body', 'timestamp_ms', 'created_at'];

/**
 * Cuerpo válido de un comentario. La versión viaja en la URL; la marca cabe
 * en cualquier versión de `duration_ms >= 83500`.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeComentario(array $cambios = []): array
{
    return array_merge([
        'body' => 'Sube la voz en el coro',
        'timestamp_ms' => 83500,
    ], $cambios);
}

const INSTANTE_DEL_COMENTARIO = '2026-11-17 15:20:00';
const DURACION_PARA_COMENTAR = 213450;

/**
 * Versión verificada de duración conocida, con el reloj fijo en
 * INSTANTE_DEL_COMENTARIO. La usan HU-17 (crear) y HU-18 (listar).
 *
 * @param  array<string, mixed>  $atributos
 */
function versionParaComentar(array $atributos = []): Version
{
    test()->travelTo(CarbonImmutable::parse(INSTANTE_DEL_COMENTARIO));

    return Version::factory()->verificada()->create(array_merge([
        'duration_ms' => DURACION_PARA_COMENTAR,
    ], $atributos));
}

/**
 * Versión verificada dentro de una producción a la que el artista del token
 * tiene acceso (HU-21 §7.4, `TS-99`). Las FK van a mano (trampa de v40).
 *
 * @param  array<string, mixed>  $acceso
 * @param  array<string, mixed>  $atributos
 */
function versionConAcceso(array $acceso = [], array $atributos = []): Version
{
    $production = artistaConAcceso(acceso: $acceso);
    $song = Song::factory()->create(['production_id' => $production->id]);

    return versionParaComentar(array_merge(['song_id' => $song->id], $atributos));
}

function urlDeComentarios(string $versionId): string
{
    return "/api/v1/versions/{$versionId}/comments";
}

/*
|--------------------------------------------------------------------------
| Helpers de HU-18 (docs/specs/backend/HU-18.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de cada comentario del listado: las de HU-17, `author` (HU-18 §3.4) e `is_mine` (HU-19 §3.5). */
const CAMPOS_DE_COMENTARIO_LISTADO = [...CAMPOS_DE_COMENTARIO, 'author', 'is_mine'];

/*
|--------------------------------------------------------------------------
| Helpers de HU-19 (docs/specs/backend/HU-19.md §4)
|--------------------------------------------------------------------------
*/

/**
 * Comentario cuyo autor es el usuario local del `sub` de `claimsDeToken()`.
 *
 * @param  array<string, mixed>  $atributos
 */
function comentarioDelToken(array $atributos = []): Comment
{
    $autor = User::query()->firstOrCreate(['auth0_sub' => claimsDeToken()['sub']]);

    return Comment::factory()->create(array_merge(['author_id' => $autor->id], $atributos));
}

function urlDeComentario(string $commentId): string
{
    return "/api/v1/comments/{$commentId}";
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-91 (docs/specs/backend/TS-91.md §4)
|--------------------------------------------------------------------------
*/

/**
 * Resumen válido del análisis técnico, con las cuatro series de longitud
 * ceil($durationMs / 1000). Los valores globales disparan las cuatro
 * advertencias de un master (TS-91 §3.4).
 *
 * @param  array<string, mixed>  $cambios  claves con puntos (`series.low`, `silences.0.end_ms`)
 * @return array<string, mixed>
 */
function datosDeAnalisis(int $durationMs = 213450, array $cambios = []): array
{
    $tramos = (int) ceil($durationMs / 1000);

    $analisis = [
        'schema_version' => 1,
        'integrated_lufs' => -9.8,
        'true_peak_dbtp' => 0.4,
        'clipped_samples' => 12,
        'clip_events' => 2,
        'silences' => [['start_ms' => 61000, 'end_ms' => 64500]],
        'series' => [
            'loudness' => array_fill(0, $tramos, -14.5),
            'low' => array_fill(0, $tramos, -20.25),
            'mid' => array_fill(0, $tramos, -18.5),
            'high' => array_fill(0, $tramos, -26.75),
        ],
    ];

    foreach ($cambios as $clave => $valor) {
        data_set($analisis, $clave, $valor);
    }

    return $analisis;
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-92 (docs/specs/backend/TS-92.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `VersionReviewResource` (spec §3.5). */
const CAMPOS_DE_REVISION = ['id', 'version_id', 'decision', 'body', 'created_at'];

function urlDeRevision(string $versionId): string
{
    return "/api/v1/versions/{$versionId}/review";
}

/**
 * Cuerpo válido de una decisión: aprobar sin texto.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeRevision(array $cambios = []): array
{
    return array_merge(['decision' => 'aprobada'], $cambios);
}

/**
 * Inserta una decisión con SQL, sin el modelo `VersionReview`, para que los
 * tests que la preparan no dependan de clases que nacen en el Green.
 * `$cuando` fija `created_at` (tiempos de respuesta de TS-95); por defecto, ahora.
 */
function decidirVersion(Version $version, string $decision = 'aprobada', ?string $body = null, ?CarbonInterface $cuando = null): string
{
    $id = (string) Str::uuid();

    DB::table('version_reviews')->insert([
        'id' => $id,
        'version_id' => $version->id,
        'decided_by' => User::factory()->create()->id,
        'decision' => $decision,
        'body' => $body ?? ($decision === 'cambios_pedidos' ? 'Subir la voz.' : null),
        'created_at' => $cuando ?? now(),
    ]);

    return $id;
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-93 (docs/specs/backend/TS-93.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `VersionSeriesResource` (spec §3.3). */
const CAMPOS_DE_SERIES = ['version_id', 'duration_ms', 'series'];

function urlDeSeries(string $versionId): string
{
    return "/api/v1/versions/{$versionId}/series";
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-33 / HU-22 (docs/specs/backend/HU-22.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `StudioSessionResource` (spec §3.10). */
const CAMPOS_DE_SESION = ['id', 'production_id', 'production', 'starts_at', 'ends_at', 'status', 'notes', 'created_by', 'creator', 'cancelled_at', 'rejected_at', 'rejection_reason', 'artist_attendance', 'created_at', 'updated_at'];

/** Reloj fijo de los tests de sesiones: miércoles 2 de diciembre, 10:00 en UTC-5. */
const INSTANTE_DE_SESIONES = '2026-12-02 15:00:00';

/** Mensaje del solape (spec §3.6, paso 2). Una sola copia para todos los tests. */
const MENSAJE_DE_SOLAPE = 'El horario se superpone con otra sesión confirmada.';

function urlDeSesiones(): string
{
    return '/api/v1/studio-sessions';
}

function urlDeSesion(string $sessionId): string
{
    return "/api/v1/studio-sessions/{$sessionId}";
}

function urlDeCancelacion(string $sessionId): string
{
    return "/api/v1/studio-sessions/{$sessionId}/cancel";
}

/**
 * Forma de `production` en `StudioSessionResource` (spec §3.10 y §3.13): con su
 * artista, aunque la producción o el artista estén borrados.
 *
 * @return array{id: string, name: string, artist: array{id: string, name: string}}
 */
function produccionDeSesion(Production $production): array
{
    $artista = $production->artist()->withTrashed()->sole();

    return [
        'id' => $production->id,
        'name' => $production->name,
        'artist' => ['id' => $artista->id, 'name' => $artista->name],
    ];
}

/**
 * Cuerpo válido de alta o edición: el 10 de diciembre, de 14:00 a 16:00 en
 * UTC-5, con el offset explícito que exige D3.2.
 *
 * @param  array<string, mixed>  $cambios
 * @return array<string, mixed>
 */
function datosDeSesion(string $productionId, array $cambios = []): array
{
    return array_merge([
        'production_id' => $productionId,
        'starts_at' => '2026-12-10T14:00:00-05:00',
        'ends_at' => '2026-12-10T16:00:00-05:00',
        'notes' => null,
    ], $cambios);
}

/**
 * Inserta una sesión con SQL, sin el modelo `StudioSession`, para que los tests
 * que la preparan no dependan de clases que nacen en el Green (como
 * `decidirVersion()` en TS-92). Sin `$creador`, la crea un usuario sin artista
 * vinculado, es decir, el productor. Devuelve el id.
 */
function crearSesion(
    Production $production,
    string $inicio,
    string $fin,
    string $status = 'confirmada',
    ?User $creador = null,
    ?string $asistencia = null,
): string {
    $id = (string) Str::uuid();

    DB::table('studio_sessions')->insert([
        'id' => $id,
        'production_id' => $production->id,
        'starts_at' => $inicio,
        'ends_at' => $fin,
        'status' => $status,
        'notes' => null,
        'created_by' => ($creador ?? User::factory()->create())->id,
        'cancelled_at' => $status === 'cancelada' ? now() : null,
        'created_at' => now(),
        'updated_at' => now(),
        // Solo con la columna en juego: así las demás filas no dependen de la migración del rechazo.
        ...($status === 'rechazada' ? ['rejected_at' => now()] : []),
        // Igual con la respuesta del artista (TS-102): sin ella, la fila toma el default.
        ...($asistencia !== null ? ['artist_attendance' => $asistencia] : []),
    ]);

    return $id;
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-34 / HU-23 (docs/specs/backend/HU-23.md §4)
|--------------------------------------------------------------------------
*/

/** Mensajes de antelación del artista (spec §3.1). Una sola copia de cada uno. */
const MENSAJE_DE_ANTELACION_SOLICITUD = 'Las sesiones se solicitan con al menos 4 horas de antelación.';

const MENSAJE_DE_ANTELACION_CANCELACION = 'Solo puedes cancelar con al menos 36 horas de antelación. Para cancelar antes, contacta con el estudio.';

function urlDeConfirmacion(string $sessionId): string
{
    return "/api/v1/studio-sessions/{$sessionId}/confirm";
}

function urlDeRechazo(string $sessionId): string
{
    return "/api/v1/studio-sessions/{$sessionId}/reject";
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-102 (docs/specs/backend/TS-102.md §4)
|--------------------------------------------------------------------------
*/

function urlDeAsistencia(string $sessionId): string
{
    return "/api/v1/studio-sessions/{$sessionId}/attendance";
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-82 (docs/specs/backend/TS-82.md §4)
|--------------------------------------------------------------------------
*/

/** Claves exactas de `NotificationResource` (spec §3.5). */
const CAMPOS_DE_AVISO = ['id', 'type', 'read_at', 'created_at', 'production', 'comment', 'session'];

/** Claves exactas del objeto `comment` y del objeto `session` del aviso (spec §3.5). */
const CAMPOS_DE_COMENTARIO_DEL_AVISO = ['id', 'body', 'timestamp_ms', 'version_id', 'version_number', 'song_id', 'song_name', 'author_name'];

const CAMPOS_DE_SESION_DEL_AVISO = ['id', 'starts_at', 'ends_at', 'status', 'rejection_reason'];

/** `sub` propio del productor: el de `claimsDeToken()` lo usa el artista de `artistaConAcceso()`. */
const SUB_DEL_PRODUCTOR = 'auth0|productor0000000000000001';

const CORREO_DEL_ESTUDIO = 'estudio@trackstudio.test';

/** @return array<string, mixed> */
function claimsDelProductor(): array
{
    return claimsDeToken('productor', ['sub' => SUB_DEL_PRODUCTOR]);
}

/** Usuario local del productor del token de `claimsDelProductor()`. */
function usuarioDelProductor(): User
{
    return User::query()->firstOrCreate(['auth0_sub' => SUB_DEL_PRODUCTOR]);
}

/** Productor destinatario de los avisos de la producción: quien creó a su artista (spec §3.1). */
function productorDe(Production $production): User
{
    return User::query()->findOrFail($production->artist()->withTrashed()->sole()->created_by);
}

function urlDeAvisos(): string
{
    return '/api/v1/notifications';
}

function urlDeAvisoLeido(string $notificationId): string
{
    return "/api/v1/notifications/{$notificationId}/read";
}

function urlDeAvisosLeidos(): string
{
    return '/api/v1/notifications/read-all';
}

/**
 * Comentario verificado en una canción nueva de `$production`. Las FK van a
 * mano para no crear producciones en cascada (trampa de v40).
 *
 * @param  array<string, mixed>  $atributos
 */
function comentarioEn(Production $production, ?User $autor = null, array $atributos = []): Comment
{
    $song = Song::factory()->create(['production_id' => $production->id]);
    $version = Version::factory()->verificada()->create(['song_id' => $song->id, 'duration_ms' => DURACION_PARA_COMENTAR]);

    return Comment::factory()->create(array_merge([
        'version_id' => $version->id,
        'author_id' => ($autor ?? User::factory()->create())->id,
    ], $atributos));
}

/**
 * Inserta un aviso con SQL, sin el modelo `Notification`, para que los tests
 * que lo preparan no dependan de clases que nacen en el Green. El llamador
 * da el destinatario (`user_id` o `artist_id`), `production_id` y el objeto.
 *
 * @param  array<string, mixed>  $atributos
 */
function crearAviso(array $atributos): string
{
    $id = (string) Str::uuid();

    DB::table('notifications')->insert(array_merge([
        'id' => $id,
        'user_id' => null,
        'artist_id' => null,
        'type' => 'comentario_nuevo',
        'comment_id' => null,
        'studio_session_id' => null,
        'read_at' => null,
        'created_at' => now(),
    ], $atributos));

    return $id;
}

/**
 * Aviso de un comentario nuevo en `$production`, para el destinatario dado.
 *
 * @param  array{user_id?: string, artist_id?: string}  $destinatario
 * @param  array<string, mixed>  $atributos
 */
function avisoDeComentario(Production $production, array $destinatario, array $atributos = []): string
{
    $comment = comentarioEn($production);

    return crearAviso(array_merge($destinatario, [
        'type' => 'comentario_nuevo',
        'production_id' => $production->id,
        'comment_id' => $comment->id,
    ], $atributos));
}

/**
 * Aviso de una sesión de `$production`, para el destinatario dado.
 *
 * @param  array{user_id?: string, artist_id?: string}  $destinatario
 * @param  array<string, mixed>  $atributos
 */
function avisoDeSesion(Production $production, array $destinatario, string $tipo = 'sesion_confirmada', ?string $sessionId = null, array $atributos = []): string
{
    $sessionId ??= crearSesion($production, '2026-12-10T14:00:00-05:00', '2026-12-10T16:00:00-05:00');

    return crearAviso(array_merge($destinatario, [
        'type' => $tipo,
        'production_id' => $production->id,
        'studio_session_id' => $sessionId,
    ], $atributos));
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-105 (docs/specs/backend/TS-105.md §4)
|--------------------------------------------------------------------------
|
| Los usan DashboardKpiTest y DashboardIndicatorTest. Son copia de los de
| DashboardProcessTest con el sufijo «DeMetricas»: Pest carga todos los
| archivos en el mismo proceso.
|
*/

/** «Ahora» de los tests de métricas: lunes 14 de diciembre, 10:42 en Guayaquil. */
const AHORA_DE_METRICAS = '2026-12-14T15:42:00Z';

/** Los cuatro indicadores, en el orden de la spec §3.3. */
const INDICADORES_DE_METRICAS = ['on_time_deliveries', 'approved_without_changes', 'artist_response_time', 'changes_per_song'];

/** @param  array<string, mixed>  $atributos */
function produccionDeMetricas(array $atributos = []): Production
{
    $artista = Artist::factory()->create(['status' => ArtistStatus::Activo]);

    return Production::factory()->create(array_merge(['artist_id' => $artista->id, 'due_date' => null], $atributos));
}

function cancionDeMetricas(Production $produccion, int $posicion = 1, ?string $nombre = null): Song
{
    return Song::factory()->create(array_filter([
        'production_id' => $produccion->id,
        'position' => $posicion,
        'name' => $nombre,
    ], fn (mixed $valor): bool => $valor !== null));
}

/** Versión `verificada` en el instante dado (UTC). */
function verificadaDeMetricas(Song $cancion, int $numero, string $verificadaEn): Version
{
    return Version::factory()->verificada()->create([
        'song_id' => $cancion->id,
        'version_number' => $numero,
        'verified_at' => CarbonImmutable::parse($verificadaEn),
    ]);
}

/**
 * Versión verificada y decidida: `$horas` después de verificarla llega la decisión,
 * en `$decididaEn`. Devuelve la versión.
 */
function decididaDeMetricas(Song $cancion, int $numero, string $decision, string $decididaEn, float $horas = 1.0): Version
{
    $decidida = CarbonImmutable::parse($decididaEn);
    $version = verificadaDeMetricas($cancion, $numero, $decidida->subSeconds((int) round($horas * 3600))->toIso8601String());
    decidirVersion($version, $decision, null, $decidida);

    return $version;
}

function urlDeKpis(?string $periodo = 'month'): string
{
    return '/api/v1/dashboard/kpis'.($periodo === null ? '' : "?period={$periodo}");
}

function urlDeIndicador(string $indicador, ?string $periodo = 'month'): string
{
    return "/api/v1/dashboard/indicators/{$indicador}".($periodo === null ? '' : "?period={$periodo}");
}

/**
 * Pide los KPIs como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarKpis(?string $periodo = 'month'): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson(urlDeKpis($periodo))->assertOk()->json('data');
}

/**
 * Un indicador de `/kpis` por su `id`. Falla si no está.
 *
 * @param  array<string, mixed>  $kpis
 * @return array<string, mixed>
 */
function indicadorDeKpis(array $kpis, string $id): array
{
    $indicador = collect($kpis['indicators'])->firstWhere('id', $id);
    expect($indicador)->not->toBeNull("Falta el indicador {$id}.");

    return $indicador;
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-106 (docs/specs/backend/TS-106.md §4)
|--------------------------------------------------------------------------
|
| Los usan DashboardDeliveriesTest y DashboardKpiTest (F7).
|
*/

/**
 * Producción con `$total` canciones: las `$aprobadas` primeras se verifican en
 * `$primera` (UTC) y se aprueban una hora después; las demás no tienen versión.
 */
function produccionConAvance(string $nombre, ?string $vence, int $total, int $aprobadas, string $primera): Production
{
    $produccion = produccionDeMetricas(['name' => $nombre, 'due_date' => $vence]);

    for ($posicion = 1; $posicion <= $total; $posicion++) {
        $cancion = cancionDeMetricas($produccion, $posicion);
        if ($posicion <= $aprobadas) {
            decididaDeMetricas($cancion, 1, 'aprobada', CarbonImmutable::parse($primera)->addHour()->toIso8601String());
        }
    }

    return $produccion;
}

/**
 * Pide las entregas como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarEntregas(): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson('/api/v1/dashboard/deliveries')->assertOk()->json('data');
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-107 (docs/specs/backend/TS-107.md §4)
|--------------------------------------------------------------------------
|
| Los usan DashboardTodayTest, DashboardSessionsTest y DemoSeederTest.
|
*/

/**
 * Pide «Para hoy» como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarParaHoy(string $periodo = 'month'): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson("/api/v1/dashboard/today?period={$periodo}")->assertOk()->json('data');
}

/**
 * Pide «Sesiones» como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarSesionesDelDashboard(string $periodo = 'month'): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson("/api/v1/dashboard/sessions?period={$periodo}")->assertOk()->json('data');
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-108 (docs/specs/backend/TS-108.md §4)
|--------------------------------------------------------------------------
|
| Los usan DashboardQualityTest y DemoSeederTest.
|
*/

/**
 * Pide «Revisiones y calidad del audio» como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarCalidad(string $periodo = 'month'): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson("/api/v1/dashboard/quality?period={$periodo}")->assertOk()->json('data');
}

/*
|--------------------------------------------------------------------------
| Helpers de TS-109 (docs/specs/backend/TS-109.md §4)
|--------------------------------------------------------------------------
|
| Los usan DashboardProductionMixTest, DashboardStudioTest y DemoSeederTest.
|
*/

/**
 * Pide «Qué produces» como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarFormatos(): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson('/api/v1/dashboard/production-mix')->assertOk()->json('data');
}

/**
 * Pide «Estudio» como productor y devuelve `data`.
 *
 * @return array<string, mixed>
 */
function consultarEstudio(): array
{
    impersonarToken(claimsDeToken('productor'));

    return test()->getJson('/api/v1/dashboard/studio')->assertOk()->json('data');
}
