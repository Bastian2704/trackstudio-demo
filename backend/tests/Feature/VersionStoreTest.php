<?php

declare(strict_types=1);

use App\Enums\ArtistStatus;
use App\Enums\AudioContentType;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-24 — Firma de subida: POST /api/v1/songs/{song}/versions
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-13.md §3 y §4 (#6–#17). El almacenamiento es
| un doble: aquí se prueba nuestro código, no S3 (C4 vive en S3AudioStorageTest).
|
*/

it('firma la subida y responde 201 con la versión pendiente', function () {
    // Reloj fijo: expires_at debe ser la marca del doble (ahora + 15 min), no otra.
    $this->travelTo(CarbonImmutable::parse('2026-10-20 14:03:11'));
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    $claims = claimsDeToken('productor');
    impersonarToken($claims);

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion());

    $response->assertCreated()
        ->assertJsonPath('data.song_id', $song->id)
        ->assertJsonPath('data.version_number', 1)
        ->assertJsonPath('data.content_type', 'audio/wav')
        ->assertJsonPath('data.size_bytes', 48211200)
        ->assertJsonPath('data.upload_status', 'pendiente')
        ->assertJsonPath('upload.url', 'https://bucket-de-prueba.s3.amazonaws.com/')
        ->assertJsonPath('upload.fields.Policy', 'politica-de-prueba')
        ->assertJsonPath('upload.fields.X-Amz-Signature', 'firma-de-prueba')
        ->assertJsonPath('upload.expires_at', '2026-10-20T14:18:11+00:00');

    expect(array_keys($response->json('data')))->toEqualCanonicalizing(CAMPOS_DE_VERSION)
        ->and(Str::isUuid($response->json('data.id')))->toBeTrue()
        ->and($response->json('data.created_at'))->toMatch(FORMATO_ISO_8601_CON_OFFSET)
        ->and($response->json('upload.expires_at'))->toMatch(FORMATO_ISO_8601_CON_OFFSET)
        ->and($llamadas)->toHaveCount(1);

    $productor = User::query()->where('auth0_sub', $claims['sub'])->sole();

    $this->assertDatabaseHas('versions', [
        'id' => $response->json('data.id'),
        'song_id' => $song->id,
        'version_number' => 1,
        'content_type' => 'audio/wav',
        'size_bytes' => 48211200,
        'upload_status' => 'pendiente',
        'uploaded_by' => $productor->id,
        'etag' => null,
        'verified_at' => null,
        'duration_ms' => null,
    ]);
});

it('construye el key de D7.3 con la extensión del tipo', function (string $contentType, string $extension) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    $production = $song->production;
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion([
        'content_type' => $contentType,
        'size_bytes' => 3145728,
    ]));

    $response->assertCreated();
    $expectedKey = "{$production->artist_id}/{$production->id}/{$song->id}/v1.{$extension}";

    expect($llamadas)->toHaveCount(1)
        ->and($llamadas[0]['key'])->toBe($expectedKey)
        ->and($llamadas[0]['content_type'])->toBe(AudioContentType::from($contentType))
        ->and($llamadas[0]['size_bytes'])->toBe(3145728)
        ->and(Version::query()->findOrFail($response->json('data.id'))->s3_key)->toBe($expectedKey);
})->with([
    'WAV' => ['audio/wav', 'wav'],
    'MP3' => ['audio/mpeg', 'mp3'],
]);

// Con un hueco (el 3) y la última versión borrada o fallida: count() + 1 daría
// 4, y omitir withTrashed() o filtrar por estado daría un número ya usado.
it('numera de forma secuencial contando borradas y fallidas', function (string $last) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    $otherSong = Song::factory()->create();
    Version::factory()->for($song)->verificada()->create(['version_number' => 1]);

    if ($last === 'borrada') {
        Version::factory()->for($song)->fallida()->create(['version_number' => 2]);
        Version::factory()->for($song)->create(['version_number' => 4])->delete();
    } else {
        Version::factory()->for($song)->create(['version_number' => 2])->delete();
        Version::factory()->for($song)->fallida()->create(['version_number' => 4]);
    }

    foreach (range(1, 6) as $number) {
        Version::factory()->for($otherSong)->create(['version_number' => $number]);
    }

    impersonarToken(claimsDeToken('productor'));

    // TS-90 §4 (#14): la v1 está verificada, así que la firma exige el motivo.
    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(datosDeMotivo()))
        ->assertCreated()
        ->assertJsonPath('data.version_number', 5);

    expect($llamadas[0]['key'])->toEndWith('/v5.wav');
})->with([
    'la última está borrada' => ['borrada'],
    'la última está fallida' => ['fallida'],
]);

it('bloquea la canción al reservar el número', function () {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    /** @var list<string> $consultas */
    $consultas = [];
    DB::listen(function (QueryExecuted $query) use (&$consultas): void {
        $consultas[] = $query->sql;
    });

    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion())->assertCreated();

    $bloqueos = array_filter(
        $consultas,
        fn (string $sql): bool => (bool) preg_match('/from "songs".* for update$/i', $sql),
    );

    expect($bloqueos)->not->toBeEmpty();
});

it('no deja una fila pendiente si la firma falla', function () {
    $llamadas = falsearAlmacenamientoDeAudio(new RuntimeException('firma rota'));
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion())
        ->assertStatus(500)
        ->assertJsonPath('code', 'INTERNAL_ERROR');

    // La llamada ocurrió: la ausencia de fila prueba el rollback, no un corto previo.
    expect($llamadas)->toHaveCount(1)
        ->and(Version::withTrashed()->count())->toBe(0);
});

it('valida el tipo de contenido', function (array $changes, ?string $remove) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));
    $payload = datosDeVersion($changes);

    if ($remove !== null) {
        unset($payload[$remove]);
    }

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", $payload);

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toBe(['content_type'])
        ->and(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
})->with('tipos de contenido invalidos');

it('valida el tamaño declarado', function (array $changes, ?string $remove) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));
    $payload = datosDeVersion($changes);

    if ($remove !== null) {
        unset($payload[$remove]);
    }

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", $payload);

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toBe(['size_bytes'])
        ->and(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
})->with('tamaños invalidos');

it('acepta los límites del tamaño', function (int $sizeBytes) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(['size_bytes' => $sizeBytes]))
        ->assertCreated()
        ->assertJsonPath('data.size_bytes', $sizeBytes);

    expect($llamadas[0]['size_bytes'])->toBe($sizeBytes);
})->with([
    'un byte' => [1],
    'exactamente 500 MB' => [524288000],
]);

it('ignora los campos que el cliente no controla', function () {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    $intruso = User::factory()->create();
    $claims = claimsDeToken('productor');
    impersonarToken($claims);

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion([
        'version_number' => 99,
        's3_key' => 'otra/ruta/elegida.wav',
        'upload_status' => 'verificada',
        'etag' => 'd41d8cd98f00b204e9800998ecf8427e',
        'uploaded_by' => $intruso->id,
    ]));

    $response->assertCreated();
    $version = Version::query()->findOrFail($response->json('data.id'));
    $productor = User::query()->where('auth0_sub', $claims['sub'])->sole();

    expect($version->version_number)->toBe(1)
        ->and($version->upload_status->value)->toBe('pendiente')
        ->and($version->etag)->toBeNull()
        ->and($version->s3_key)->toBe($llamadas[0]['key'])
        ->and($version->s3_key)->toEndWith("/{$song->id}/v1.wav")
        ->and($version->uploaded_by)->toBe($productor->id);
});

it('rechaza la subida si el artista está inactivo', function () {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    $song->production->artist()->update(['status' => ArtistStatus::Inactivo]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion());

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR')
        ->assertJsonPath('errors.song.0', 'No se pueden subir versiones a una canción de un artista inactivo.');

    expect(array_keys($response->json('errors')))->toBe(['song'])
        ->and(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
});

it('responde 404 si la canción no está disponible', function (mixed $songReference) {
    exigirRuta('POST', 'api/v1/songs/{song}/versions');
    $llamadas = falsearAlmacenamientoDeAudio();
    impersonarToken(claimsDeToken('productor'));
    $songId = is_callable($songReference) ? $songReference() : $songReference;

    $this->postJson("/api/v1/songs/{$songId}/versions", datosDeVersion())
        ->assertNotFound()
        ->assertJsonPath('code', 'RESOURCE_NOT_FOUND');

    expect(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
})->with('canciones no disponibles para subir');

it('rechaza sin identidad o sin rol productor', function (?string $role, int $status, string $code) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();

    if ($role !== null) {
        impersonarToken(claimsDeToken($role));
    }

    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion())
        ->assertStatus($status)
        ->assertJsonPath('code', $code);

    expect(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
})->with([
    'sin token' => [null, 401, 'UNAUTHENTICATED'],
    'rol artista' => ['artista', 403, 'FORBIDDEN'],
    'rol desconocido' => ['desconocido', 403, 'FORBIDDEN'],
]);

/*
|--------------------------------------------------------------------------
| TS-25 — Enmienda de la firma: label y description (HU-14 §3.8, #23–#24)
|--------------------------------------------------------------------------
*/

it('guarda la etiqueta y la descripción opcionales', function (array $changes, ?string $label, ?string $description) {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion($changes));

    // Una clave ausente también se lee como null: sin esto, los casos nulos nacerían verdes (C2).
    $response->assertCreated()
        ->assertJsonStructure(['data' => ['label', 'description']])
        ->assertJsonPath('data.label', $label)
        ->assertJsonPath('data.description', $description);

    $this->assertDatabaseHas('versions', [
        'id' => $response->json('data.id'),
        'label' => $label,
        'description' => $description,
    ]);
})->with([
    'con los dos' => [['label' => 'Master final', 'description' => 'Con la voz regrabada.'], 'Master final', 'Con la voz regrabada.'],
    'sin ninguno' => [[], null, null],
    'vacíos' => [['label' => '', 'description' => ''], null, null],
    'en los límites' => [['label' => str_repeat('a', 100), 'description' => str_repeat('b', 1000)], str_repeat('a', 100), str_repeat('b', 1000)],
]);

it('valida la etiqueta y la descripción', function (array $changes, string $field) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion($changes));

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toBe([$field])
        ->and(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
})->with('etiquetas y descripciones invalidas');

/*
|--------------------------------------------------------------------------
| TS-90 — Motivo de la versión en la firma
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/TS-90.md §3.3 y §4 (#6–#10, #12). El motivo es
| obligatorio si la canción ya tiene una versión verificada vigente (ERD §3.5).
|
*/

it('exige categoría y motivo si ya hay una versión verificada', function (array $changes, array $fields) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    Version::factory()->for($song)->verificada()->create(['version_number' => 1]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion($changes));

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toEqualCanonicalizing($fields)
        ->and(Version::withTrashed()->count())->toBe(1)
        ->and($llamadas)->toHaveCount(0);
})->with([
    'sin categoría ni texto' => [[], ['change_category', 'description']],
    'solo la categoría' => [['change_category' => 'mezcla'], ['description']],
    'solo el texto' => [['description' => 'Subí la voz en el estribillo.'], ['change_category']],
    'texto en blanco' => [['change_category' => 'mezcla', 'description' => '   '], ['description']],
]);

it('guarda la categoría y el motivo de una versión nueva', function () {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    Version::factory()->for($song)->verificada()->create(['version_number' => 1]);
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(datosDeMotivo()));

    $response->assertCreated()
        ->assertJsonPath('data.version_number', 2)
        ->assertJsonPath('data.change_category', 'mezcla')
        ->assertJsonPath('data.description', 'Subí la voz en el estribillo.');

    $this->assertDatabaseHas('versions', [
        'id' => $response->json('data.id'),
        'change_category' => 'mezcla',
        'description' => 'Subí la voz en el estribillo.',
    ]);
});

it('no pide motivo si la canción no tiene una versión verificada vigente', function (string $previa) {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();

    match ($previa) {
        'ninguna' => null,
        'pendiente' => Version::factory()->for($song)->create(['version_number' => 1]),
        'fallida' => Version::factory()->for($song)->fallida()->create(['version_number' => 1]),
        'verificada borrada' => Version::factory()->for($song)->verificada()->create(['version_number' => 1])->delete(),
        'verificada de otra canción' => Version::factory()->verificada()->create(['version_number' => 1]),
    };

    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion());

    // Una clave ausente también se lee como null: sin la estructura, nacería verde (C2).
    $response->assertCreated()
        ->assertJsonStructure(['data' => ['change_category']])
        ->assertJsonPath('data.change_category', null);
})->with([
    'sin versiones' => ['ninguna'],
    'solo una pendiente' => ['pendiente'],
    'solo una fallida' => ['fallida'],
    'una verificada borrada' => ['verificada borrada'],
    'una verificada de otra canción' => ['verificada de otra canción'],
]);

it('acepta un motivo opcional en la primera versión', function () {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(datosDeMotivo()));

    $response->assertCreated()
        ->assertJsonPath('data.version_number', 1)
        ->assertJsonPath('data.change_category', 'mezcla');

    $this->assertDatabaseHas('versions', [
        'id' => $response->json('data.id'),
        'change_category' => 'mezcla',
    ]);
});

it('exige el texto si la primera versión trae categoría', function () {
    // Sin required_with, la base rechazaría la fila (versions_change_reason_check) con un 500.
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(['change_category' => 'voz']));

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toBe(['description'])
        ->and(Version::withTrashed()->count())->toBe(0)
        ->and($llamadas)->toHaveCount(0);
});

it('valida el catálogo de categorías', function (mixed $category, bool $conVerificada) {
    $llamadas = falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();

    if ($conVerificada) {
        Version::factory()->for($song)->verificada()->create(['version_number' => 1]);
    }

    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion([
        'change_category' => $category,
        'description' => 'Subí la voz en el estribillo.',
    ]));

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_ERROR');

    expect(array_keys($response->json('errors')))->toBe(['change_category'])
        ->and(Version::withTrashed()->count())->toBe($conVerificada ? 1 : 0)
        ->and($llamadas)->toHaveCount(0);
})->with([
    'en mayúsculas' => ['Voz'],
    'fuera del catálogo' => ['mastering'],
    'un número' => [5],
    'una lista' => [['voz']],
])->with([
    'sin verificada previa' => [false],
    'con verificada previa' => [true],
]);

it('comprueba el motivo con la canción bloqueada', function () {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    Version::factory()->for($song)->verificada()->create(['version_number' => 1]);
    impersonarToken(claimsDeToken('productor'));

    /** @var list<string> $consultas */
    $consultas = [];
    DB::listen(function (QueryExecuted $query) use (&$consultas): void {
        $consultas[] = $query->sql;
    });

    $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion(datosDeMotivo()))->assertCreated();

    $bloqueo = array_key_first(array_filter(
        $consultas,
        fn (string $sql): bool => (bool) preg_match('/from "songs".* for update$/i', $sql),
    ));
    $comprobacion = array_key_first(array_filter(
        $consultas,
        fn (string $sql): bool => (bool) preg_match('/from "versions" where .*"upload_status"/i', $sql),
    ));

    expect($bloqueo)->not->toBeNull()
        ->and($comprobacion)->not->toBeNull()
        ->and($comprobacion)->toBeGreaterThan($bloqueo);
});

// TS-92 §3.6 y §4 (#16): una versión pendiente no tiene estado de revisión.
it('la firma devuelve la versión sin estado de revisión', function () {
    falsearAlmacenamientoDeAudio();
    $song = Song::factory()->create();
    impersonarToken(claimsDeToken('productor'));

    $response = $this->postJson("/api/v1/songs/{$song->id}/versions", datosDeVersion())->assertCreated();

    expect($response->json('data'))->toHaveKey('review_status')->toHaveKey('review')
        ->and($response->json('data.review_status'))->toBeNull()
        ->and($response->json('data.review'))->toBeNull();
});
