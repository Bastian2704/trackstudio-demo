<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('studio_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('production_id')
                ->index('studio_sessions_production_id_index')
                ->constrained('productions');
            $table->timestampTz('starts_at')->index('studio_sessions_starts_at_index');
            $table->timestampTz('ends_at');
            $table->string('status', 20);
            $table->text('notes')->nullable();
            $table->foreignUuid('created_by')
                ->index('studio_sessions_created_by_index')
                ->constrained('users');
            $table->timestampTz('cancelled_at')->nullable();
            $table->timestampTz('created_at');
            $table->timestampTz('updated_at');
        });

        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_ends_after_starts_check
    CHECK (ends_at > starts_at)
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_status_check
    CHECK (status IN ('solicitada', 'confirmada', 'cancelada'))
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_cancelled_at_check
    CHECK ((status = 'cancelada') = (cancelled_at IS NOT NULL))
    SQL);
        // Último guardián contra el solape cuando dos escrituras concurrentes pasan el chequeo del Service.
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_no_overlap
    EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (status = 'confirmada')
    SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('studio_sessions');
    }
};
