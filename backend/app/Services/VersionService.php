<?php

declare(strict_types=1);

namespace App\Services;

use App\Contracts\AudioStorageContract;
use App\Contracts\HashVerifierContract;
use App\Contracts\MailerContract;
use App\Enums\ArtistStatus;
use App\Enums\AudioContentType;
use App\Enums\ErrorCode;
use App\Enums\UploadStatus;
use App\Exceptions\ApiProblemException;
use App\Mail\VersionInReviewMail;
use App\Mail\VersionReviewedMail;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use App\Models\VersionReview;
use Auth0\Laravel\Users\StatelessUserContract;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

final class VersionService
{
    private const ALREADY_DECIDED = 'Esta versión ya tiene una decisión.';

    public function __construct(
        private AudioStorageContract $storage,
        private HashVerifierContract $verifier,
        private MailerContract $mailer
    ) {}

    /**
     * @param  array{content_type: string, size_bytes: int, label?: ?string, description?: ?string, change_category?: ?string}  $datos
     * @return array{version: Version, upload: array{url: string, fields: array<string, string>, expires_at: CarbonImmutable}}
     */
    public function addVersion(
        StatelessUserContract $productor,
        Song $song,
        array $datos
    ): array {
        $production = $song->production()->firstOrFail();

        if ($production->artist?->status === ArtistStatus::Inactivo) {
            throw ValidationException::withMessages([
                'song' => 'No se pueden subir versiones a una canción de un artista inactivo.',
            ]);
        }

        $contentType = AudioContentType::from($datos['content_type']);

        $usuario = User::firstOrCreate([
            'auth0_sub' => $productor->getAuthIdentifier(),
        ]);

        return DB::transaction(function () use (
            $song,
            $production,
            $contentType,
            $datos,
            $usuario
        ): array {
            Song::query()
                ->whereKey($song->getKey())
                ->lockForUpdate()
                ->first();

            $this->ensureChangeReason($song, $datos);

            $number = (int) Version::withTrashed()
                ->where('song_id', $song->getKey())
                ->max('version_number') + 1;

            $key = "{$production->artist_id}/{$production->id}/{$song->id}/v{$number}.{$contentType->extension()}";

            $version = Version::query()->create([
                'song_id' => $song->getKey(),
                'version_number' => $number,
                's3_key' => $key,
                'content_type' => $contentType,
                'size_bytes' => $datos['size_bytes'],
                'label' => $datos['label'] ?? null,
                'description' => $datos['description'] ?? null,
                'change_category' => $datos['change_category'] ?? null,
                'upload_status' => UploadStatus::Pendiente,
                'uploaded_by' => $usuario->id,
            ]);

            $upload = $this->storage->presignUpload(
                $key,
                $contentType,
                $datos['size_bytes']
            );

            return [
                'version' => $version->refresh(),
                'upload' => $upload,
            ];
        });
    }

    /**
     * Confirma la subida y la verifica contra S3 (HU-14 §3.4, D7.4).
     *
     * Los pasos a `fallida` se guardan dentro de la transacción y su error se
     * lanza después del commit: un throw dentro de la closure los revertiría.
     *
     * El análisis solo se guarda al verificar; un reintento sobre una
     * versión ya verificada no lo reemplaza.
     *
     * Solo la llamada que verifica avisa al artista, después del commit.
     *
     * @param  array{etag: string, duration_ms: int, analysis?: ?array<string, mixed>}  $datos
     */
    public function confirmVersion(Version $version, array $datos): Version
    {
        $etag = strtolower(trim($datos['etag'], '"'));

        /** @var array{0: Version, 1: ?ApiProblemException, 2: bool} $resultado */
        $resultado = DB::transaction(function () use ($version, $etag, $datos): array {
            $locked = Version::query()
                ->whereKey($version->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->upload_status === UploadStatus::Verificada) {
                return [$locked, null, false];
            }

            if ($locked->upload_status === UploadStatus::Fallida) {
                throw ValidationException::withMessages([
                    'version' => 'Esta subida ya no se puede confirmar. Sube el archivo de nuevo.',
                ]);
            }

            if ($locked->created_at?->lte($this->abandonCutoff())) {
                $locked->update(['upload_status' => UploadStatus::Fallida]);

                return [$locked, new ApiProblemException(
                    ErrorCode::PresignedUrlExpired,
                    'La subida caducó antes de confirmarse. Sube el archivo de nuevo.',
                ), false];
            }

            $object = $this->verifier->inspect($locked->s3_key);

            if ($object === null) {
                return [$locked, new ApiProblemException(
                    ErrorCode::AudioHashMismatch,
                    'No se encontró el archivo subido. Inténtalo de nuevo en unos segundos.',
                ), false];
            }

            if ($object['etag'] !== $etag) {
                $locked->update(['upload_status' => UploadStatus::Fallida]);

                return [$locked, new ApiProblemException(
                    ErrorCode::AudioHashMismatch,
                    'El archivo almacenado no coincide con la subida. Sube el archivo de nuevo.',
                ), false];
            }

            $locked->update([
                'upload_status' => UploadStatus::Verificada,
                'etag' => $object['etag'],
                'verified_at' => now(),
                'size_bytes' => $object['size_bytes'],
                'duration_ms' => $datos['duration_ms'],
                'analysis' => $datos['analysis'] ?? null,
            ]);

            return [$locked, null, true];
        });

        [$confirmed, $problem, $justVerified] = $resultado;

        if ($problem !== null) {
            throw $problem;
        }

        if ($justVerified) {
            $this->notifyArtist($confirmed);
        }

        return $confirmed;
    }

    /**
     * Historial: solo verificadas, de la más reciente a la más antigua. Antes
     * pasa a `fallida` las pendientes caducadas de la canción (HU-14 §3.6-§3.7).
     *
     * @return LengthAwarePaginator<int, Version>
     */
    public function listVerifiedVersions(Song $song): LengthAwarePaginator
    {
        $song->production()->firstOrFail();

        // ponytail: abandono perezoso; una canción que nadie abre deja sus pendientes caducadas en la BD. Job programado sobre la misma constante si hace falta.
        Version::query()
            ->where('song_id', $song->getKey())
            ->where('upload_status', UploadStatus::Pendiente->value)
            ->where('created_at', '<=', $this->abandonCutoff())
            ->update(['upload_status' => UploadStatus::Fallida->value]);

        return $song->versions()
            ->with('review')
            ->withLatestVerifiedNumber()
            ->where('upload_status', UploadStatus::Verificada->value)
            ->orderByDesc('version_number')
            ->paginate();
    }

    /**
     * El artista aprueba o pide cambios sobre la versión en revisión (TS-92)
     * La ronda se comprueba con la canción bloqueada, el mismo bloqueo
     * de la subida, y el único de `version_id` es la última barrera.
     *
     * @param  array{decision: string, body?: ?string}  $datos
     */
    public function reviewVersion(StatelessUserContract $artista, Version $version, array $datos): VersionReview
    {
        abort_unless($version->upload_status === UploadStatus::Verificada, 404);

        $usuario = User::firstOrCreate(['auth0_sub' => $artista->getAuthIdentifier()]);

        $review = DB::transaction(function () use ($version, $datos, $usuario): VersionReview {
            Song::query()->whereKey($version->song_id)->lockForUpdate()->firstOrFail();

            if ($version->review()->exists()) {
                throw $this->closedRound(self::ALREADY_DECIDED);
            }

            if ($version->hasNewerVerified()) {
                throw $this->closedRound('Esta versión ya no está en revisión: hay una más nueva.');
            }

            try {
                return $version->review()->create([
                    'decided_by' => $usuario->id,
                    'decision' => $datos['decision'],
                    'body' => $datos['body'] ?? null,
                ]);
            } catch (UniqueConstraintViolationException) {
                throw $this->closedRound(self::ALREADY_DECIDED);
            }
        });

        $this->notifyProducer($review);

        return $review;
    }

    /**
     * URL firmada de lectura de una versión verificada (HU-16 §3.3).
     *
     * @return array{url: string, expires_at: CarbonImmutable}
     */
    public function presignPlayback(Version $version): array
    {
        abort_unless($version->upload_status === UploadStatus::Verificada, 404);

        return $this->storage->presignDownload($version->s3_key);
    }

    /**
     * Series por segundo del análisis de una versión verificada.
     * Solo las pide la comparación A/B: el historial las omite por peso.
     * Una versión sin análisis devuelve null; la petición sigue siendo válida.
     *
     * @return array<string, list<float|null>>|null
     */
    public function analysisSeries(Version $version): ?array
    {
        abort_unless($version->upload_status === UploadStatus::Verificada, 404);

        return $version->analysis['series'] ?? null;
    }

    /**
     * Avisa al artista dueño solo si puede abrir la versión: acceso vigente y
     * no inactivo, la misma condición que `Production::scopeAccessibleBy`.
     * No exige cuenta: el correo es el que el productor registró.
     */
    private function notifyArtist(Version $version): void
    {
        $production = $version->song()->firstOrFail()->production()->firstOrFail();
        $artist = $production->artist;

        $hasAccess = $artist !== null
            && $artist->status !== ArtistStatus::Inactivo
            && $production->accesses()
                ->where('artist_id', $artist->id)
                ->whereNull('revoked_at')
                ->exists();

        if ($hasAccess) {
            $this->send('in_review', $version, $artist->email, new VersionInReviewMail($version));
        }
    }

    /** Avisa al productor del estudio; sin dirección configurada, lo registra y no envía. */
    private function notifyProducer(VersionReview $review): void
    {
        $to = trim((string) config('app.studio_producer_email'));

        if ($to === '') {
            Log::warning('review_mail.skipped', [
                'event' => 'reviewed',
                'version_id' => $review->version_id,
                'reason' => 'producer_email_missing',
            ]);

            return;
        }

        $this->send('reviewed', $review->version, $to, new VersionReviewedMail($review));
    }

    /**
     * Envía fuera de la transacción: un fallo no deshace la acción ni cambia
     * la respuesta; se registra sin la dirección y se reporta a Sentry.
     */
    private function send(string $event, Version $version, string $to, Mailable $mail): void
    {
        try {
            $this->mailer->send($to, $mail);
        } catch (Throwable $e) {
            Log::error('review_mail.failed', [
                'event' => $event,
                'version_id' => $version->id,
                'exception' => $e::class,
            ]);
            report($e);
        }
    }

    /**
     * Si la canción ya tiene una versión verificada vigente, la nueva exige
     * categoría y texto del motivo.
     *
     * @param  array{change_category?: ?string, description?: ?string}  $datos
     */
    private function ensureChangeReason(Song $song, array $datos): void
    {
        $requiresReason = Version::query()
            ->where('song_id', $song->getKey())
            ->where('upload_status', UploadStatus::Verificada->value)
            ->exists();

        if (! $requiresReason) {
            return;
        }

        $errors = [];

        if (($datos['change_category'] ?? null) === null) {
            $errors['change_category'] = 'Elige qué cambió en esta versión.';
        }

        if (($datos['description'] ?? null) === null) {
            $errors['description'] = 'Explica qué cambió y por qué.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function closedRound(string $mensaje): ValidationException
    {
        return ValidationException::withMessages(['version' => $mensaje]);
    }

    private function abandonCutoff(): CarbonImmutable
    {
        return CarbonImmutable::now()->subMinutes(Version::ABANDON_AFTER_MINUTES);
    }
}
