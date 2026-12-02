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
        Schema::create('version_reviews', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('version_id')
                ->unique('version_reviews_version_id_unique')
                ->constrained('versions');
            $table->foreignUuid('decided_by')
                ->index('version_reviews_decided_by_index')
                ->constrained('users');
            $table->string('decision', 20);
            $table->text('body')->nullable();
            $table->timestampTz('created_at');
        });

        DB::statement(<<<'SQL'
    ALTER TABLE version_reviews
    ADD CONSTRAINT version_reviews_decision_check
    CHECK (decision IN ('aprobada', 'cambios_pedidos'))
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE version_reviews
    ADD CONSTRAINT version_reviews_changes_body_check
    CHECK (decision <> 'cambios_pedidos' OR (body IS NOT NULL AND length(btrim(body)) > 0))
    SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('version_reviews');
    }
};
