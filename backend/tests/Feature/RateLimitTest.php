<?php

declare(strict_types=1);

use App\Models\Song;
use App\Models\Version;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

const OTRO_USUARIO = ['sub' => 'auth0|otro-usuario'];

// Reloj fijo: la ventana del límite no puede cerrarse a mitad de un test.
beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-29 10:00:00'));
});

function agotarLimiteGeneral(): void
{
    foreach (range(1, 120) as $ignorado) {
        test()->getJson('/api/v1/me')->assertOk();
    }
}

function agotarFirmas(): void
{
    $canciones = Song::factory()->count(2)->create();

    foreach (range(1, 10) as $intento) {
        test()->postJson("/api/v1/songs/{$canciones[$intento % 2]->id}/versions", datosDeVersion())
            ->assertCreated();
    }
}

it('corta al usuario que supera 120 peticiones por minuto', function () {
    impersonarToken(claimsDeToken('productor'));
    agotarLimiteGeneral();

    $this->getJson('/api/v1/me')
        ->assertTooManyRequests()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJsonPath('code', 'RATE_LIMITED');
});

it('comparte el límite general entre rutas', function () {
    impersonarToken(claimsDeToken('productor'));
    agotarLimiteGeneral();

    $this->getJson('/api/v1/productions')->assertTooManyRequests();
});

it('cuenta por usuario y no por IP', function () {
    impersonarToken(claimsDeToken('productor'));
    agotarLimiteGeneral();
    $this->getJson('/api/v1/me')->assertTooManyRequests();

    impersonarToken(claimsDeToken('artista', OTRO_USUARIO));

    $this->getJson('/api/v1/me')->assertOk();
});

it('vuelve a aceptar peticiones al pasar un minuto', function () {
    impersonarToken(claimsDeToken('productor'));
    agotarLimiteGeneral();

    $this->travel(59)->seconds();
    $this->getJson('/api/v1/me')->assertTooManyRequests();

    $this->travel(2)->seconds();
    $this->getJson('/api/v1/me')->assertOk();
});

it('el 429 dice cuánto hay que esperar', function () {
    impersonarToken(claimsDeToken('productor'));
    agotarLimiteGeneral();

    $this->travel(20)->seconds();

    $this->getJson('/api/v1/me')
        ->assertTooManyRequests()
        ->assertHeader('Retry-After', '40')
        ->assertHeader('X-RateLimit-Limit', '120')
        ->assertHeader('X-RateLimit-Remaining', '0')
        ->assertHeader('X-RateLimit-Reset', (string) now()->addSeconds(40)->getTimestamp());
});

it('limita la firma de subidas a 10 por minuto', function () {
    $firmas = falsearAlmacenamientoDeAudio();
    impersonarToken(claimsDeToken('productor'));
    agotarFirmas();
    $cancion = Song::query()->firstOrFail();

    $this->postJson("/api/v1/songs/{$cancion->id}/versions", datosDeVersion())
        ->assertTooManyRequests()
        ->assertHeader('X-RateLimit-Limit', '10')
        ->assertJsonPath('code', 'RATE_LIMITED');

    expect($firmas)->toHaveCount(10)
        ->and(Version::query()->count())->toBe(10);

    $this->getJson("/api/v1/songs/{$cancion->id}/versions")->assertOk();
});

it('cuenta las firmas por usuario', function () {
    falsearAlmacenamientoDeAudio();
    impersonarToken(claimsDeToken('productor'));
    agotarFirmas();
    $url = '/api/v1/songs/'.Song::query()->firstOrFail()->id.'/versions';
    $this->postJson($url, datosDeVersion())->assertTooManyRequests();

    impersonarToken(claimsDeToken('productor', OTRO_USUARIO));

    $this->postJson($url, datosDeVersion())->assertCreated();
});

it('no limita el health check', function () {
    foreach (range(1, 121) as $ignorado) {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertHeaderMissing('X-RateLimit-Limit');
    }
});

it('sin token responde 401 aunque se repita', function () {
    foreach (range(1, 121) as $ignorado) {
        $this->getJson('/api/v1/me')->assertUnauthorized();
    }
});
