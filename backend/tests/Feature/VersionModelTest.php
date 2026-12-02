<?php

declare(strict_types=1);

use App\Enums\AudioContentType;
use App\Enums\ChangeCategory;
use App\Enums\ReviewDecision;
use App\Enums\UploadStatus;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use App\Models\VersionReview;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-24 — Modelo y relaciones de Version
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-13.md §3.9 y §4 (#5).
|
*/

it('relaciona canciones y versiones y castea sus enums', function () {
    $song = Song::factory()->create();
    $current = Version::factory()->for($song)->create([
        'version_number' => 1,
        'content_type' => 'audio/mpeg',
        'upload_status' => 'fallida',
    ]);
    $deleted = Version::factory()->for($song)->create(['version_number' => 2]);
    $deleted->delete();
    Version::factory()->create();

    $current->refresh();

    // Sin SoftDeletes el borrado sería físico y versions() también la excluiría.
    expect(Version::withTrashed()->findOrFail($deleted->id)->trashed())->toBeTrue()
        ->and($current->content_type)->toBe(AudioContentType::Mpeg)
        ->and($current->upload_status)->toBe(UploadStatus::Fallida)
        ->and($current->song->is($song))->toBeTrue()
        ->and($song->versions()->pluck('versions.id')->all())->toBe([$current->id]);
});

// TS-90 §4 (#5).
it('castea la categoría del cambio', function () {
    $song = Song::factory()->create();
    $conMotivo = Version::factory()->for($song)->create([
        'version_number' => 1,
        'change_category' => 'mezcla',
        'description' => 'Subí la voz en el estribillo.',
    ]);
    $sinMotivo = Version::factory()->for($song)->create(['version_number' => 2]);

    expect($conMotivo->refresh()->change_category)->toBe(ChangeCategory::Mezcla)
        ->and($sinMotivo->refresh()->change_category)->toBeNull();
});

// TS-92 §4 (#4).
it('castea la decisión y relaciona la revisión', function () {
    expect(class_exists(ReviewDecision::class))->toBeTrue('Falta el enum ReviewDecision.')
        ->and(class_exists(VersionReview::class))->toBeTrue('Falta el modelo VersionReview.');

    $version = Version::factory()->verificada()->create();
    $sinDecision = Version::factory()->verificada()->create(['song_id' => $version->song_id, 'version_number' => 2]);
    $decider = User::factory()->create();

    // Sin UPDATED_AT = null, Eloquent intentaría escribir updated_at y la base lo rechaza.
    $review = VersionReview::query()->create([
        'version_id' => $version->id,
        'decided_by' => $decider->id,
        'decision' => 'cambios_pedidos',
        'body' => 'Más bajo.',
    ]);

    expect($version->refresh()->review?->is($review))->toBeTrue()
        ->and($version->review?->decision)->toBe(ReviewDecision::CambiosPedidos)
        ->and($review->version->is($version))->toBeTrue()
        ->and($review->decider->is($decider))->toBeTrue()
        ->and($sinDecision->refresh()->review)->toBeNull();
});
