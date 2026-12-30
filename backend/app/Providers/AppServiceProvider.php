<?php

declare(strict_types=1);

namespace App\Providers;

use App\Contracts\AudioStorageContract;
use App\Contracts\HashVerifierContract;
use App\Contracts\MailerContract;
use App\Mail\SmtpMailer;
use App\Policies\RbacPolicy;
use App\Storage\S3AudioStorage;
use App\Storage\S3HashVerifier;
use Aws\S3\S3Client;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Mail\Markdown;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AudioStorageContract::class, S3AudioStorage::class);
        $this->app->bind(MailerContract::class, SmtpMailer::class);

        // HeadObject corre dentro de un lockForUpdate (HU-14 §3.4): sin timeout,
        // un S3 lento retiene la transacción y la conexión a PostgreSQL.
        $this->app->singleton(S3Client::class, function (): S3Client {
            $config = config('filesystems.disks.s3');

            return new S3Client([
                'version' => 'latest',
                'region' => $config['region'],
                'credentials' => [
                    'key' => $config['key'],
                    'secret' => $config['secret'],
                ],
                'http' => ['connect_timeout' => 3, 'timeout' => 5],
            ]);
        });

        $this->app->bind(HashVerifierContract::class, fn (): S3HashVerifier => new S3HashVerifier(
            $this->app->make(S3Client::class),
            config('filesystems.disks.s3.bucket'),
        ));
    }

    public function boot(): void
    {
        // Escapa `[` y `<` en lo que se imprime dentro de los correos: el texto del usuario no se vuelve enlace.
        Markdown::withSecuredEncoding();

        Gate::define(
            'perform-producer-action',
            [RbacPolicy::class, 'performProducerAction'],
        );

        Gate::define(
            'perform-artist-action',
            [RbacPolicy::class, 'performArtistAction'],
        );

        // Límite general por usuario. Sin usuario no se limita: solo pasa en el health check,
        // porque las demás rutas responden 401 antes de llegar aquí.
        RateLimiter::for('api', function (Request $request): Limit {
            $user = $request->user('auth0-api');

            return $user === null
                ? Limit::none()
                : Limit::perMinute(120)->by($user->getAuthIdentifier());
        });

        // Se suma al general en la ruta que firma subidas.
        RateLimiter::for('uploads', fn (Request $request): Limit => Limit::perMinute(10)
            ->by($request->user('auth0-api')?->getAuthIdentifier()));
    }
}
