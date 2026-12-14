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
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->nullable()->constrained('users');
            $table->foreignUuid('artist_id')->nullable()->constrained('artists');
            $table->string('type', 30);
            $table->foreignUuid('production_id')
                ->index('notifications_production_id_index')
                ->constrained('productions');
            $table->foreignUuid('comment_id')
                ->nullable()
                ->index('notifications_comment_id_index')
                ->constrained('comments');
            $table->foreignUuid('studio_session_id')
                ->nullable()
                ->index('notifications_studio_session_id_index')
                ->constrained('studio_sessions');
            $table->timestampTz('read_at')->nullable();
            $table->timestampTz('created_at');

            $table->index(['user_id', 'created_at'], 'notifications_user_id_created_at_index');
            $table->index(['artist_id', 'created_at'], 'notifications_artist_id_created_at_index');
        });

        DB::statement(<<<'SQL'
    ALTER TABLE notifications
    ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('comentario_nuevo', 'sesion_solicitada', 'sesion_confirmada', 'sesion_rechazada'))
    SQL);
        // Un aviso es del productor o del artista, nunca de los dos.
        DB::statement(<<<'SQL'
    ALTER TABLE notifications
    ADD CONSTRAINT notifications_recipient_check
    CHECK ((user_id IS NULL) <> (artist_id IS NULL))
    SQL);
        DB::statement(<<<'SQL'
    ALTER TABLE notifications
    ADD CONSTRAINT notifications_subject_check
    CHECK (
        (type = 'comentario_nuevo' AND comment_id IS NOT NULL AND studio_session_id IS NULL)
        OR (type <> 'comentario_nuevo' AND studio_session_id IS NOT NULL AND comment_id IS NULL)
    )
    SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
