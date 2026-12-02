<?php

declare(strict_types=1);

use App\Enums\ProductionFormat;
use App\Models\Artist;
use App\Models\Production;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
|--------------------------------------------------------------------------
| TS-19 — Modelo y relaciones de Production
|--------------------------------------------------------------------------
|
| Spec: docs/specs/backend/HU-08.md §3.6 y §4 (#1).
|
*/

it('castea el formato y pertenece a su artista', function () {
    $artist = Artist::factory()->create();
    $production = Production::factory()->create([
        'artist_id' => $artist->id,
        'format' => 'ep',
    ]);

    expect($production->format)->toBe(ProductionFormat::Ep)
        ->and($production->artist->is($artist))->toBeTrue();
});

it('expone desde el artista solo sus producciones vigentes', function () {
    $artist = Artist::factory()->create();
    $current = Production::factory()->create(['artist_id' => $artist->id]);
    Production::factory()->create(['artist_id' => $artist->id])->delete();

    expect($artist->productions()->pluck('productions.id')->all())->toBe([$current->id]);
});

/*
|--------------------------------------------------------------------------
| TS-95 — Migración de due_date (docs/specs/backend/TS-95.md §3.1, #13)
|--------------------------------------------------------------------------
*/

it('agrega due_date como date nulable', function () {
    $columna = DB::selectOne(
        <<<'SQL'
            SELECT data_type, is_nullable
            FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'productions'
              AND column_name = 'due_date'
        SQL,
    );

    expect($columna)->not->toBeNull('Falta la columna productions.due_date.')
        ->and($columna?->data_type)->toBe('date')
        ->and($columna?->is_nullable)->toBe('YES');
});
