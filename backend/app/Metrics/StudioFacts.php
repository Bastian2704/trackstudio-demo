<?php

declare(strict_types=1);

namespace App\Metrics;

/** Todo lo que los indicadores necesitan del estudio, ya leído de la base de datos. */
final readonly class StudioFacts
{
    /**
     * @param  list<SongFact>  $songs
     * @param  list<ProductionFact>  $productions
     * @param  list<ResponseFact>  $responses
     * @param  list<VerifiedVersionFact>  $verifiedVersions
     * @param  list<ProducerWaitFact>  $producerWaits
     */
    public function __construct(
        public array $songs,
        public array $productions,
        public array $responses,
        public array $verifiedVersions,
        public array $producerWaits = [],
    ) {}
}
