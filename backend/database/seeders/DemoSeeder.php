<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\ArtistStatus;
use App\Enums\AudioContentType;
use App\Enums\ChangeCategory;
use App\Enums\ProductionFormat;
use App\Enums\ReviewDecision;
use App\Enums\SessionAttendance;
use App\Enums\SessionStatus;
use App\Enums\SongStatus;
use App\Enums\UploadStatus;
use App\Metrics\Period;
use App\Models\Artist;
use App\Models\Comment;
use App\Models\Production;
use App\Models\ProductionAccess;
use App\Models\Song;
use App\Models\StudioSession;
use App\Models\User;
use App\Models\Version;
use App\Models\VersionReview;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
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

    /**
     * Medidas que se reparten por turno entre las versiones; nulo es una versión
     * sin analizar. Las que traen volumen o pico fuera de rango son masters.
     */
    private const AUDIO = [
        ['integrated_lufs' => -14.2, 'true_peak_dbtp' => -1.4],
        ['integrated_lufs' => -17.5, 'true_peak_dbtp' => -3.1, 'master' => true],
        ['integrated_lufs' => -16.8, 'true_peak_dbtp' => -2.6, 'clip_events' => 3],
        null,
        ['integrated_lufs' => -9.6, 'true_peak_dbtp' => 0.3, 'master' => true],
        ['integrated_lufs' => -15.9, 'true_peak_dbtp' => -2.2, 'silences' => [['start_ms' => 61_000, 'end_ms' => 64_500]]],
        ['integrated_lufs' => -13.8, 'true_peak_dbtp' => -1.2, 'master' => true],
    ];

    private CarbonImmutable $now;

    private User $producer;

    private int $responses = 0;

    private int $versions = 0;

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
        $raices = $this->production($ana, 'Raíces', ProductionFormat::Album, dueIn: -2, songs: 9, approved: 7, start: 49);
        $neon = $this->production($pumas, 'Neón', ProductionFormat::Ep, dueIn: 2, songs: 5, approved: 3, start: 21);
        $this->production($luna, 'Marea alta', ProductionFormat::Album, dueIn: 7, songs: 7, approved: 6, start: 42);
        $this->production($mateo, 'Ecos del Puerto', ProductionFormat::Ep, dueIn: 32, songs: 6, approved: 4, start: 28);
        $luz = $this->production($duo, 'Luz', ProductionFormat::Sencillo, dueIn: 1, songs: 1, approved: 0, start: 0);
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

        $this->pendingTasks($raices, $neon, $pumas);
        $this->sessions($raices, $neon, $luz);
        $this->studioState($ana, $luna, $mateo);
    }

    /** Una revisión vencida, unos cambios por hacer y una invitación que nadie aceptó. */
    private function pendingTasks(Production $raices, Production $neon, Artist $pumas): void
    {
        $unanswered = $raices->songs()->where('position', 9)->firstOrFail();
        $this->version($unanswered, 1, $this->now->subDays(4));
        $unanswered->update(['status' => SongStatus::EnProgreso]);

        // Dos rondas de cambios: la primera ya tiene respuesta del productor y la segunda, no.
        $reworked = $neon->songs()->where('position', 5)->firstOrFail();
        $requestedAt = $this->review($this->version($reworked, 1, $this->now->subDays(8)), $pumas, ReviewDecision::CambiosPedidos);
        $this->review($this->version($reworked, 2, $requestedAt->addHours(20)), $pumas, ReviewDecision::CambiosPedidos);
        $reworked->update(['status' => SongStatus::EnProgreso]);

        $marco = $this->artistWithoutAccount('Marco Ríos', invitedDaysAgo: 10);
        // Sin un acceso vigente, su invitación vencida no saldría entre los pendientes.
        $production = $this->production($marco, 'Primera toma', ProductionFormat::Sencillo, dueIn: null, songs: 0, approved: 0, start: 10);
        ProductionAccess::forceCreate([
            'production_id' => $production->id,
            'artist_id' => $marco->id,
            'granted_by' => $this->producer->id,
            'granted_at' => $this->now->subDays(10),
        ]);
    }

    /**
     * Terminadas de los otros formatos, audio borrado, una subida fallida y un artista en cada estado.
     * Va al final: las medidas de audio se reparten por turno y, antes, cambiaría las demás cifras.
     */
    private function studioState(Artist $ana, Artist $luna, Artist $mateo): void
    {
        $this->production($luna, 'Mapa nocturno', ProductionFormat::Album, dueIn: -38, songs: 8, approved: 8, start: 110, end: 40);
        $single = $this->production($ana, 'Faro', ProductionFormat::Sencillo, dueIn: -10, songs: 1, approved: 1, start: 30, end: 12);

        $failedAt = $this->now->subDays(28);
        $song = $single->songs()->firstOrFail();
        Version::forceCreate([
            'song_id' => $song->id,
            'version_number' => 2,
            's3_key' => "demo/{$song->id}/v2.wav",
            'content_type' => AudioContentType::Wav,
            'size_bytes' => 38_000_000,
            'upload_status' => UploadStatus::Fallida,
            'uploaded_by' => $this->producer->id,
            'created_at' => $failedAt,
            'updated_at' => $failedAt,
        ]);

        $discarded = $this->production($mateo, 'Toma descartada', ProductionFormat::Sencillo, dueIn: null, songs: 1, approved: 1, start: 60, end: 45);
        $discarded->songs()->firstOrFail()->versions()->delete();
        $discarded->songs()->delete();
        $discarded->delete();

        $this->artistWithoutAccount('Vera Solís', invitedDaysAgo: 2);
        $this->artistWithoutAccount('Nora Paz', invitedDaysAgo: null);
        $this->artist('Bruno Cano')->update(['status' => ArtistStatus::Inactivo]);
    }

    private function sessions(Production $raices, Production $neon, Production $luz): void
    {
        $today = $this->now->setTimezone(Period::TIMEZONE)->startOfDay();

        // Una respuesta de cada tipo hoy: así la asistencia tiene datos en cualquier periodo.
        $this->session($raices, $today->setTime(9, 0), 2, SessionAttendance::Asistira);
        $this->session($neon, $today->setTime(14, 0), 3, SessionAttendance::SinResponder);
        $this->session($luz, $today->setTime(18, 0), 2, SessionAttendance::NoAsistira);

        $monday = $today->startOfWeek(CarbonInterface::MONDAY);
        foreach ([1, 2, 3, 4] as $weeksAgo) {
            $this->session($raices, $monday->subWeeks($weeksAgo)->addDays(1)->setTime(10, 0), 3, SessionAttendance::Asistira);
            $this->session($neon, $monday->subWeeks($weeksAgo)->addDays(3)->setTime(15, 0), 2, SessionAttendance::Asistira);
        }

        // La pide el artista, así que ya cuenta como que asistirá.
        $this->session($luz, $today->addDay()->setTime(10, 0), 2, SessionAttendance::Asistira, SessionStatus::Solicitada);
        $this->session($neon, $today->addDays(3)->setTime(16, 0), 2, SessionAttendance::Asistira, SessionStatus::Solicitada);
    }

    private function session(
        Production $production,
        CarbonImmutable $startsAt,
        int $hours,
        SessionAttendance $attendance,
        SessionStatus $status = SessionStatus::Confirmada,
    ): void {
        $created = $this->now->min($startsAt->subDays(2))->utc();
        // Eloquent guarda la hora sin convertirla de zona.
        $start = $startsAt->utc();
        $end = $startsAt->addHours($hours)->utc();

        // La base no admite dos confirmadas a la vez: si la hora ya está ocupada, esta se omite.
        $taken = $status === SessionStatus::Confirmada && StudioSession::query()
            ->where('status', SessionStatus::Confirmada)
            ->where('starts_at', '<', $end)
            ->where('ends_at', '>', $start)
            ->exists();

        if ($taken) {
            return;
        }

        StudioSession::forceCreate([
            'production_id' => $production->id,
            'starts_at' => $start,
            'ends_at' => $end,
            'status' => $status,
            'artist_attendance' => $attendance,
            'created_by' => $status === SessionStatus::Solicitada ? $production->artist->user_id : $this->producer->id,
            'created_at' => $created,
            'updated_at' => $created,
        ]);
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
        $audio = self::AUDIO[$this->versions++ % count(self::AUDIO)];
        $isMaster = $audio['master'] ?? false;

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
            // La base no admite una categoría sin descripción.
            'change_category' => $isMaster ? ChangeCategory::Master : null,
            'description' => $isMaster ? 'Master para revisar.' : null,
            'analysis' => $audio === null ? null : [
                'schema_version' => 1,
                'integrated_lufs' => $audio['integrated_lufs'],
                'true_peak_dbtp' => $audio['true_peak_dbtp'],
                'clipped_samples' => ($audio['clip_events'] ?? 0) * 6,
                'clip_events' => $audio['clip_events'] ?? 0,
                'silences' => $audio['silences'] ?? [],
            ],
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

        if ($decision === ReviewDecision::CambiosPedidos) {
            Comment::forceCreate([
                'version_id' => $version->id,
                'author_id' => $artist->user_id,
                'body' => 'Aquí la voz se pierde.',
                'timestamp_ms' => 45_000,
                'created_at' => $decidedAt,
            ]);
        }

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

    /** Sin `$invitedDaysAgo`, está dado de alta pero nadie lo ha invitado. */
    private function artistWithoutAccount(string $name, ?int $invitedDaysAgo): Artist
    {
        $invitedAt = $invitedDaysAgo === null ? null : $this->now->subDays($invitedDaysAgo);

        return Artist::forceCreate([
            'name' => $name,
            'email' => 'demo.'.Str::slug($name).'@example.com',
            'status' => ArtistStatus::Invitado,
            'invited_at' => $invitedAt,
            'invitation_expires_at' => $invitedAt?->addDays(7),
            'created_by' => $this->producer->id,
        ]);
    }

    private function user(string $slug): User
    {
        return User::forceCreate(['auth0_sub' => "demo|{$slug}", 'email' => "demo.{$slug}@example.com"]);
    }
}
