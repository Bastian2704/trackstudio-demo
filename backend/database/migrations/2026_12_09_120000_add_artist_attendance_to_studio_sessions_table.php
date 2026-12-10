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
        // El default cubre las filas existentes y los INSERT del código anterior.
        Schema::table('studio_sessions', function (Blueprint $table) {
            $table->string('artist_attendance', 20)->default('sin_responder');
        });

        DB::statement(<<<'SQL'
    ALTER TABLE studio_sessions
    ADD CONSTRAINT studio_sessions_artist_attendance_check
    CHECK (artist_attendance IN ('sin_responder', 'asistira', 'no_asistira'))
    SQL);

        // Lo que pidió el artista ya cuenta como «asistirá», aunque su ficha esté borrada.
        DB::statement(<<<'SQL'
    UPDATE studio_sessions SET artist_attendance = 'asistira'
    WHERE created_by IN (SELECT user_id FROM artists WHERE user_id IS NOT NULL)
    SQL);
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE studio_sessions DROP CONSTRAINT studio_sessions_artist_attendance_check');

        Schema::table('studio_sessions', function (Blueprint $table) {
            $table->dropColumn('artist_attendance');
        });
    }
};
