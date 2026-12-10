<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use Carbon\CarbonImmutable;
use Database\Factories\StudioSessionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property string $production_id
 * @property CarbonImmutable $starts_at
 * @property CarbonImmutable $ends_at
 * @property SessionStatus $status
 * @property ?string $notes
 * @property string $created_by
 * @property ?CarbonImmutable $cancelled_at
 * @property ?CarbonImmutable $rejected_at
 * @property ?string $rejection_reason
 * @property SessionAttendance $artist_attendance
 */
#[Fillable([
    'production_id',
    'starts_at',
    'ends_at',
    'status',
    'notes',
    'created_by',
    'cancelled_at',
    'rejected_at',
    'rejection_reason',
    'artist_attendance',
])]
class StudioSession extends Model
{
    /** @use HasFactory<StudioSessionFactory> */
    use HasFactory;

    use HasUuids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => SessionStatus::class,
            'artist_attendance' => SessionAttendance::class,
            'starts_at' => 'immutable_datetime',
            'ends_at' => 'immutable_datetime',
            'cancelled_at' => 'immutable_datetime',
            'rejected_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Production, $this> */
    public function production(): BelongsTo
    {
        return $this->belongsTo(Production::class);
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
