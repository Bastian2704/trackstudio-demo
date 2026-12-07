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
        Schema::table('studio_sessions', function (Blueprint $table) {
            $table->timestampTz('rejected_at')->nullable();
            $table->text('rejection_reason')->nullable();
        });

        DB::statement('ALTER TABLE studio_sessions DROP CONSTRAINT studio_sessions_status_check');
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_status_check
    CHECK (status IN ('solicitada', 'confirmada', 'cancelada', 'rechazada'))
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_rejected_at_check
    CHECK ((status = 'rechazada') = (rejected_at IS NOT NULL))
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_rejection_reason_check
    CHECK (rejection_reason IS NULL OR status = 'rechazada')
    SQL);
    }

    // Falla a propósito si ya hay filas `rechazada`: el CHECK anterior no las admite.
    public function down(): void
    {
        DB::statement('ALTER TABLE studio_sessions DROP CONSTRAINT studio_sessions_rejection_reason_check');
        DB::statement('ALTER TABLE studio_sessions DROP CONSTRAINT studio_sessions_rejected_at_check');
        DB::statement('ALTER TABLE studio_sessions DROP CONSTRAINT studio_sessions_status_check');
        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_status_check
    CHECK (status IN ('solicitada', 'confirmada', 'cancelada'))
    SQL);

        Schema::table('studio_sessions', function (Blueprint $table) {
            $table->dropColumn(['rejected_at', 'rejection_reason']);
        });
    }
};
