<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\ArtistStatus;
use App\Enums\AudioContentType;
use App\Enums\ProductionFormat;
use App\Enums\ReviewDecision;
use App\Enums\SongStatus;
use App\Enums\UploadStatus;
use App\Metrics\Period;
use App\Models\Artist;
use App\Models\Production;
use App\Models\Song;
use App\Models\User;
use App\Models\Version;
use App\Models\VersionReview;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Un estudio ficticio con historia para desarrollo y staging. Las fechas son
 * relativas a hoy. No usa factories: Faker puede faltar en el servidor.
 * Límite: las versiones no tienen audio en S3 y no se reproducen.
 */
class DemoSeeder extends Seeder
{
    private const PRODUCER_SUB = 'demo|productor';

    private const SONGS = ['Amanecer', 'Marejada', 'Tierra adentro', 'Farol', 'Sin mapa', 'Domingo', 'Cenizas', 'La orilla', 'Regreso'];

    /** Horas que tarda el artista en decidir cada versión. */
    private const RESPONSE_HOURS = [14, 30, 52, 20, 40];

    private CarbonImmutable $now;

    private User $producer;

    private int $responses = 0;

    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('Los datos de demostración no se cargan en producción.');
        }

        if (User::query()->where('auth0_sub', self::PRODUCER_SUB)->exists()) {
            $this->command?->warn('Los datos de demostración ya están cargados.');

            return;
        }

        DB::transaction(fn () => $this->seedStudio());
    }

    private function seedStudio(): void
    {
        $this->now = CarbonImmutable::now();
        $this->producer = $this->user('productor');

        $ana = $this->artist('Ana Vega');
        $pumas = $this->artist('Los Pumas');
        $luna = $this->artist('Luna Rivera');
        $mateo = $this->artist('Mateo Salas');
        $duo = $this->artist('Dúo Sal');

        // En curso: un estado de cada tipo. `start` es hace cuántos días se verificó la primera versión.
        $this->production($ana, 'Raíces', ProductionFormat::Album, dueIn: -2, songs: 9, approved: 7, start: 49);
        $this->production($pumas, 'Neón', ProductionFormat::Ep, dueIn: 2, songs: 5, approved: 3, start: 21);
        $this->production($luna, 'Marea alta', ProductionFormat::Album, dueIn: 7, songs: 7, approved: 6, start: 42);
        $this->production($mateo, 'Ecos del Puerto', ProductionFormat::Ep, dueIn: 32, songs: 6, approved: 4, start: 28);
        $this->production($duo, 'Luz', ProductionFormat::Sencillo, dueIn: 1, songs: 1, approved: 0, start: 0);
        $this->production($duo, 'Cartas al mar', ProductionFormat::Ep, dueIn: 40, songs: 2, approved: 1, start: 12);

        $demo = $this->production($mateo, 'Demo acústica', ProductionFormat::Sencillo, dueIn: null, songs: 1, approved: 0, start: 0);
        $song = $demo->songs()->firstOrFail();
        foreach ([1, 2, 3, 4] as $number) {
            $this->version($song, $number, $this->now->subDays(5 - $number));
        }
        $song->update(['status' => SongStatus::EnProgreso]);

        // Entregadas: unas a tiempo y otras tarde, repartidas en los últimos seis meses.
        foreach ([
            ['Costa norte', $ana, 5, true],
            ['Ruido blanco', $pumas, 20, false],
            ['Jardín de invierno', $luna, 40, true],
            ['Kilómetro cero', $mateo, 55, true],
            ['Papel y tinta', $duo, 75, false],
            ['Doble fondo', $pumas, 105, true],
            ['La casa azul', $luna, 135, false],
            ['Primer vuelo', $ana, 165, true],
        ] as [$name, $artist, $dueAgo, $onTime]) {
            $this->production($artist, $name, ProductionFormat::Ep, dueIn: -$dueAgo, songs: 3, approved: 3,
                start: $dueAgo + ($onTime ? 25 : 10), end: $dueAgo + ($onTime ? 1 : -14));
        }
    }

    /** Reparte las aprobaciones entre hace `$start` y hace `$end` días. */
    private function production(
        Artist $artist,
        string $name,
        ProductionFormat $format,
        ?int $dueIn,
        int $songs,
        int $approved,
        int $start,
        int $end = 0,
    ): Production {
        $created = $this->now->subDays($start + 3);
        $production = Production::forceCreate([
            'artist_id' => $artist->id,
            'name' => $name,
            'format' => $format,
            'due_date' => $dueIn === null ? null : $this->now->setTimezone(Period::TIMEZONE)->addDays($dueIn)->toDateString(),
            'created_at' => $created,
            'updated_at' => $created,
        ]);

        // Los 6 últimos días quedan libres para que la última canción se decida antes de `$end`.
        $step = $approved === 0 ? 0 : intdiv(($start - $end - 6) * 24, $approved);

        for ($index = 0; $index < $songs; $index++) {
            $hasPendingVersion = $index === $approved && $approved > 0;
            $song = Song::forceCreate([
                'production_id' => $production->id,
                'name' => self::SONGS[$index],
                'position' => $index + 1,
                'status' => match (true) {
                    $index < $approved => SongStatus::Finalizada,
                    $hasPendingVersion => SongStatus::EnProgreso,
                    default => SongStatus::PorHacer,
                },
                'created_at' => $created,
                'updated_at' => $created,
            ]);

            if ($index < $approved) {
                $this->approvedSong($song, $artist, $this->now->subDays($start)->addHours($step * $index), withChanges: $index % 3 === 1);
            } elseif ($hasPendingVersion) {
                $this->version($song, 1, $this->now->subDays(2));
            }
        }

        return $production;
    }

    private function approvedSong(Song $song, Artist $artist, CarbonImmutable $verifiedAt, bool $withChanges): void
    {
        $number = 1;

        if ($withChanges) {
            $decidedAt = $this->review($this->version($song, $number++, $verifiedAt), $artist, ReviewDecision::CambiosPedidos);
            $verifiedAt = $decidedAt->addHours(12);
        }

        $this->review($this->version($song, $number, $verifiedAt), $artist, ReviewDecision::Aprobada);
    }

    private function version(Song $song, int $number, CarbonImmutable $verifiedAt): Version
    {
        $key = "demo/{$song->id}/v{$number}.wav";

        return Version::forceCreate([
            'song_id' => $song->id,
            'version_number' => $number,
            's3_key' => $key,
            'content_type' => AudioContentType::Wav,
            'size_bytes' => 40_000_000 + $number * 1_500_000,
            'etag' => md5($key),
            'upload_status' => UploadStatus::Verificada,
            'verified_at' => $verifiedAt,
            'duration_ms' => 180_000 + $song->position * 7_000,
            'uploaded_by' => $this->producer->id,
            'created_at' => $verifiedAt,
            'updated_at' => $verifiedAt,
        ]);
    }

    private function review(Version $version, Artist $artist, ReviewDecision $decision): CarbonImmutable
    {
        $hours = self::RESPONSE_HOURS[$this->responses++ % count(self::RESPONSE_HOURS)];
        $decidedAt = CarbonImmutable::instance($version->verified_at)->addHours($hours);

        VersionReview::forceCreate([
            'version_id' => $version->id,
            'decided_by' => $artist->user_id,
            'decision' => $decision,
            'body' => $decision === ReviewDecision::CambiosPedidos ? 'Subir un poco la voz en el coro.' : null,
            'created_at' => $decidedAt,
        ]);

        return $decidedAt;
    }

    private function artist(string $name): Artist
    {
        $user = $this->user(Str::slug($name));

        return Artist::forceCreate([
            'name' => $name,
            'email' => $user->email,
            'status' => ArtistStatus::Activo,
            'user_id' => $user->id,
            'created_by' => $this->producer->id,
        ]);
    }

    private function user(string $slug): User
    {
        return User::forceCreate(['auth0_sub' => "demo|{$slug}", 'email' => "demo.{$slug}@example.com"]);
    }
}
