import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Pause, Play, X } from 'lucide-react'
import { isAxiosError } from 'axios'

import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import { useHasRole } from '@/hooks/useRole'
import type { ApiErrorBody } from '@/lib/api'
import { cn } from '@/lib/utils'
import { CHIP_CLASS } from '@/routes/artists/artistStyles'
import CommentForm from '@/routes/comments/CommentForm'
import CommentList from '@/routes/comments/CommentList'
import CommentTimeline from '@/routes/comments/CommentTimeline'
import { formatTimestamp } from '@/routes/comments/commentSchema'

import ReviewStatusBadge from './ReviewStatusBadge'
import { TechnicalCheck } from './TechnicalCheck'
import { fetchPlaybackUrl } from './versionApi'
import { changeCategoryLabel, type Version, versionTitle } from './versionSchema'

let mounts = 0

export default function VersionPlayer({
  version,
  onClose,
  autoPlay = true,
}: {
  version: Version
  onClose?: () => void
  autoPlay?: boolean
}) {
  const title = versionTitle(version)
  const [mount] = useState(() => ++mounts)

  const query = useQuery({
    queryKey: ['versions', version.id, 'playback-url', mount],
    queryFn: () => fetchPlaybackUrl(version.id),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })

  const wantsToPlay = useRef(autoPlay)
  const resumeAt = useRef<number | null>(null)
  const renewing = useRef(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  // Redondeada al segundo: solo sirve para pintar.
  const [positionMs, setPositionMs] = useState(0)
  const [audioDurationMs, setAudioDurationMs] = useState<number | null>(null)
  const durationMs = version.duration_ms ?? audioDurationMs ?? 0

  const canComment = useHasRole('productor', 'artista')
  const audioRef = useRef<HTMLAudioElement>(null)

  /** Va a `ms`; con `play`, reproduce aunque el usuario hubiera pausado. */
  function seekTo(ms: number, play = true) {
    if (play) wantsToPlay.current = true
    setPositionMs(Math.floor(ms / 1000) * 1000)

    // Renovando la URL: el <audio> nuevo irá a esta posición al cargar.
    if (resumeAt.current !== null) {
      resumeAt.current = ms / 1000
      return
    }

    const audio = audioRef.current
    if (!audio) return

    audio.currentTime = ms / 1000
    if (play) audio.play().catch(() => {})
  }

  function togglePlay() {
    const audio = audioRef.current
    if (!audio) return

    wantsToPlay.current = !playing
    if (playing) audio.pause()
    else audio.play().catch(() => {})
  }

  let body
  let details = null

  if (failed) {
    body = <ErrorAlert>No se pudo reproducir la versión.</ErrorAlert>
  } else if (query.isError) {
    const notFound =
      isAxiosError<ApiErrorBody>(query.error) &&
      query.error.response?.data.code === 'RESOURCE_NOT_FOUND'

    body = (
      <ErrorAlert>
        {notFound ? 'Esta versión ya no está disponible.' : 'No se pudo reproducir la versión.'}
      </ErrorAlert>
    )
  } else if (query.isPending) {
    body = <p role="status">Cargando audio…</p>
  } else {
    const position = formatTimestamp(positionMs)
    const duration = formatTimestamp(durationMs)
    const progress = durationMs > 0 ? Math.min(positionMs / durationMs, 1) * 100 : 0

    body = (
      <>
        <audio
          // Una URL renovada puede ser idéntica (S3 firma por segundos): la key
          // monta otro <audio> para que el navegador vuelva a cargar.
          key={query.dataUpdatedAt}
          ref={audioRef}
          src={query.data.url}
          controlsList="nodownload"
          preload="metadata"
          aria-label={`Audio de ${title}`}
          onContextMenu={(event) => event.preventDefault()}
          onPlay={() => {
            wantsToPlay.current = true
            setPlaying(true)
          }}
          onPause={() => {
            wantsToPlay.current = false
            setPlaying(false)
          }}
          onTimeUpdate={(event) => {
            // Durante la renovación el <audio> nuevo está en 0 hasta loadedmetadata.
            if (resumeAt.current === null) {
              setPositionMs(Math.floor(event.currentTarget.currentTime) * 1000)
            }
          }}
          onLoadedMetadata={(event) => {
            const audio = event.currentTarget
            renewing.current = false
            if (Number.isFinite(audio.duration)) {
              setAudioDurationMs(Math.round(audio.duration * 1000))
            }

            if (resumeAt.current !== null) {
              audio.currentTime = resumeAt.current
              resumeAt.current = null
            }

            if (wantsToPlay.current) audio.play().catch(() => {})
          }}
          onError={(event) => {
            if (renewing.current) {
              setFailed(true)
              return
            }

            renewing.current = true
            resumeAt.current = event.currentTarget.currentTime
            void query.refetch()
          }}
        />

        {/* En móvil los tiempos bajan bajo la pista, a los extremos. */}
        <div className="flex items-center gap-4 max-sm:gap-3">
          <Button
            size="icon"
            aria-label={playing ? 'Pausar' : 'Reproducir'}
            className="size-11 shrink-0 rounded-full"
            onClick={togglePlay}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-4 max-sm:flex-wrap max-sm:gap-x-0 max-sm:gap-y-1">
            <span className="text-sm text-muted-foreground tabular-nums max-sm:order-2">
              {position}
            </span>
            <div className="relative h-6 flex-1 max-sm:order-1 max-sm:basis-full">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-[#2e2e2e]"
              >
                <div
                  data-testid="playback-progress"
                  className="h-full rounded-full bg-ring"
                  style={{ width: `${progress}%` }}
                />
              </div>
              {/* Invisible sobre la línea dibujada: da el teclado y el arrastre. */}
              <input
                type="range"
                aria-label="Posición"
                aria-valuetext={`${position} de ${duration}`}
                min={0}
                max={Math.ceil(durationMs / 1000)}
                step={1}
                value={positionMs / 1000}
                onChange={(event) => seekTo(Number(event.target.value) * 1000, false)}
                className="peer absolute inset-0 w-full cursor-pointer opacity-0"
              />
              {/* Después del input en el DOM: peer-focus-visible solo mira hacia atrás. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 size-3.5 -translate-1/2 rounded-full bg-white ring-ring peer-focus-visible:ring-2"
                style={{ left: `${progress}%` }}
              />
              {canComment && (
                <CommentTimeline version={version} positionMs={positionMs} onSeek={seekTo} />
              )}
            </div>
            <span className="text-sm text-muted-foreground tabular-nums max-sm:order-3 max-sm:ml-auto">
              {duration}
            </span>
          </div>
        </div>
      </>
    )

    details = (
      <>
        {/* Fuera de la key del <audio>: al renovar la URL se conserva lo escrito y no se vuelve a pedir el listado. */}
        {canComment && (
          <CommentForm
            version={version}
            getCurrentTime={() => resumeAt.current ?? audioRef.current?.currentTime ?? 0}
            positionMs={positionMs}
          />
        )}
        <TechnicalCheck version={version} />
      </>
    )
  }

  // Sin etiqueta, versionTitle da «v{n}», que repetiría el número.
  const heading = version.label
    ? `V${version.version_number} · ${version.label}`
    : `V${version.version_number}`

  return (
    <>
      <section aria-label="Reproductor" className="rounded-lg border border-border bg-card">
        {/* Solo la barra queda fija: el chequeo y los comentarios pasan por debajo al bajar. */}
        <div className="sticky top-0 z-10 space-y-3 max-lg:top-16 rounded-t-lg border-b border-border bg-popover p-5 max-sm:p-4">
          {/* La X va fuera del bloque que salta de línea: siempre en la esquina superior derecha. */}
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-[11px] font-semibold tracking-[1px] text-muted-foreground uppercase">
                Sonando
              </p>
              <p className="min-w-0 text-lg font-medium break-words max-sm:basis-full">{heading}</p>
              {version.change_category && (
                <span className={cn(CHIP_CLASS, 'bg-accent text-accent-foreground')}>
                  {changeCategoryLabel(version.change_category)}
                </span>
              )}
              {version.review_status && <ReviewStatusBadge status={version.review_status} />}
            </div>
            {onClose && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Cerrar reproductor"
                title="Cerrar reproductor"
                className="-mt-2 -mr-2 size-10 shrink-0"
                onClick={onClose}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
          {body}
        </div>
        {details && <div className="space-y-4 p-5 max-sm:p-4">{details}</div>}
      </section>
      {details && canComment && (
        <div className="mt-6">
          <CommentList version={version} onSeek={seekTo} />
        </div>
      )}
    </>
  )
}
