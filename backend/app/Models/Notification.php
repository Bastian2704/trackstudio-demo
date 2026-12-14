<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\NotificationType;
use App\Enums\Role;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property ?string $user_id
 * @property ?string $artist_id
 * @property NotificationType $type
 * @property string $production_id
 * @property ?string $comment_id
 * @property ?string $studio_session_id
 * @property ?CarbonImmutable $read_at
 * @property ?CarbonImmutable $created_at
 */
#[Fillable([
    'user_id',
    'artist_id',
    'type',
    'production_id',
    'comment_id',
    'studio_session_id',
])]
class Notification extends Model
{
    use HasUuids;

    public const UPDATED_AT = null;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'type' => NotificationType::class,
            'read_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Production, $this> */
    public function production(): BelongsTo
    {
        return $this->belongsTo(Production::class);
    }

    /** @return BelongsTo<Comment, $this> */
    public function comment(): BelongsTo
    {
        return $this->belongsTo(Comment::class);
    }

    /** @return BelongsTo<StudioSession, $this> */
    public function studioSession(): BelongsTo
    {
        return $this->belongsTo(StudioSession::class);
    }

    /**
     * Lo que el usuario ve en la campana. El listado, el contador y «marcar
     * todos» pasan por aquí para que nunca se cuente algo que no se enseña.
     * El artista solo ve los de producciones a las que hoy tiene acceso, y
     * nadie ve los avisos de objetos borrados.
     *
     * @param  Builder<Notification>  $query
     */
    public function scopeVisibleTo(Builder $query, StatelessUserContract $user): void
    {
        $sub = (string) $user->getAuthIdentifier();

        match ($user->getAttribute('role')) {
            Role::Productor => $query->whereIn('user_id', User::query()->select('id')->where('auth0_sub', $sub)),
            Role::Artista => $query
                ->whereIn('artist_id', Artist::query()->select('id')->whereHas('user', fn (Builder $usuario) => $usuario->where('auth0_sub', $sub)))
                ->whereIn('production_id', Production::query()->select('id')->accessibleBy($sub)),
            default => $query->whereRaw('false'),
        };

        $query->whereHas('production')
            ->where(fn (Builder $objeto) => $objeto
                ->whereNull('comment_id')
                ->orWhereHas('comment.version.song'));
    }

    /**
     * Relaciones del Resource y del correo, cargadas aunque estén borradas:
     * el aviso ya existe y debe poder pintarse.
     *
     * @return array<int|string, string|Closure>
     */
    public static function relations(): array
    {
        $conBorrados = fn ($query) => $query->withTrashed();

        return [
            'production' => $conBorrados,
            'production.artist' => $conBorrados,
            'comment.version' => $conBorrados,
            'comment.version.song' => $conBorrados,
            'comment.author.artist' => $conBorrados,
            'studioSession',
        ];
    }
}
