<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\AudioContentType;
use App\Enums\ChangeCategory;
use App\Enums\UploadStatus;
use Database\Factories\VersionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * @property int $version_number
 * @property AudioContentType $content_type
 * @property UploadStatus $upload_status
 * @property string $s3_key
 * @property ?string $etag
 * @property string $uploaded_by
 * @property int $size_bytes
 * @property ?string $label
 * @property ?string $description
 * @property ?ChangeCategory $change_category
 * @property ?array<string, mixed> $analysis
 * @property ?int $duration_ms
 * @property ?Carbon $verified_at
 * @property-read ?VersionReview $review
 */
#[Fillable([
    'song_id',
    'version_number',
    's3_key',
    'content_type',
    'size_bytes',
    'upload_status',
    'uploaded_by',
    'label',
    'description',
    'change_category',
    'etag',
    'verified_at',
    'duration_ms',
    'analysis',
])]
class Version extends Model
{
    public const MAX_SIZE_BYTES = 524288000;

    /** Una pendiente sin confirmar caduca a los 15 min de la firma (D7.6) más 5 de margen (HU-14 §3.6). */
    public const ABANDON_AFTER_MINUTES = 20;

    /** @use HasFactory<VersionFactory> */
    use HasFactory;

    use HasUuids;
    use SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'version_number' => 'integer',
            'content_type' => AudioContentType::class,
            'size_bytes' => 'integer',
            'upload_status' => UploadStatus::class,
            'change_category' => ChangeCategory::class,
            'analysis' => 'array',
            'verified_at' => 'datetime',
            'duration_ms' => 'integer',
        ];
    }

    /** @return BelongsTo<Song, $this> */
    public function song(): BelongsTo
    {
        return $this->belongsTo(Song::class);
    }

    /** @return HasMany<Comment, $this> */
    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    /** @return HasOne<VersionReview, $this> */
    public function review(): HasOne
    {
        return $this->hasOne(VersionReview::class);
    }

    /**
     * Estado de revisión derivado (ERD §3.9, TS-92 §3.3): `aprobada` o
     * `cambios_pedidos` si hay decisión; si no, `en_revision` la última
     * verificada vigente y `superada` el resto. Null si no está verificada.
     */
    public function reviewStatus(): ?string
    {
        if ($this->upload_status !== UploadStatus::Verificada) {
            return null;
        }

        if ($this->review !== null) {
            return $this->review->decision->value;
        }

        $ultima = $this->getAttribute('latest_verified_number');
        $esLaUltima = $ultima === null ? ! $this->hasNewerVerified() : $this->version_number === (int) $ultima;

        return $esLaUltima ? 'en_revision' : 'superada';
    }

    /**
     * Añade `latest_verified_number`, el mayor número verificado vigente de la
     * canción, en la misma consulta: el historial no consulta por fila (TS-92 §3.6).
     *
     * @param  Builder<Version>  $query
     */
    public function scopeWithLatestVerifiedNumber(Builder $query): void
    {
        // Alias propio: el scope de SoftDeletes calificaría «versions.deleted_at» con la tabla externa.
        $query->addSelect(['latest_verified_number' => DB::table('versions as ultimas')
            ->selectRaw('max(ultimas.version_number)')
            ->whereColumn('ultimas.song_id', 'versions.song_id')
            ->where('ultimas.upload_status', UploadStatus::Verificada->value)
            ->whereNull('ultimas.deleted_at'),
        ]);
    }

    /** Hay otra versión verificada vigente más nueva en la canción. */
    public function hasNewerVerified(): bool
    {
        return self::query()
            ->where('song_id', $this->song_id)
            ->where('upload_status', UploadStatus::Verificada->value)
            ->where('version_number', '>', $this->version_number)
            ->exists();
    }
}
