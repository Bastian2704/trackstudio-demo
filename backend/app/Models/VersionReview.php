<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ReviewDecision;
use Database\Factories\VersionReviewFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Decisión del artista sobre una versión. No se edita ni se borra (ERD §3.9).
 *
 * @property string $version_id
 * @property string $decided_by
 * @property ReviewDecision $decision
 * @property ?string $body
 */
#[Fillable(['version_id', 'decided_by', 'decision', 'body'])]
class VersionReview extends Model
{
    /** @use HasFactory<VersionReviewFactory> */
    use HasFactory;

    use HasUuids;

    public const UPDATED_AT = null;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['decision' => ReviewDecision::class];
    }

    /** @return BelongsTo<Version, $this> */
    public function version(): BelongsTo
    {
        return $this->belongsTo(Version::class);
    }

    /** @return BelongsTo<User, $this> */
    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
