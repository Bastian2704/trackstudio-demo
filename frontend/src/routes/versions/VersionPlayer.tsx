import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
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

import ReviewStatusBadge from './ReviewStatusBadge'
import { TechnicalCheck } from './TechnicalCheck'
import { fetchPlaybackUrl } from './versionApi'
import { changeCategoryLabel, type Version, versionTitle } from './versionSchema'

let mounts = 0

export default function VersionPlayer({
  version,
  onClose,
}: {
  version: Version
  onClose?: () => void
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

  const wantsToPlay = useRef(true)
  const resumeAt = useRef<number | null>(null)
  const renewing = useRef(false)
  const [failed, setFailed] = useState(false)
  // Posición para la barra y el botón, redondeada al segundo.
  const [positionMs, setPositionMs] = useState(0)

  const canComment = useHasRole('productor', 'artista')
  const audioRef = useRef<HTMLAudioElement>(null)

  /** Va a `ms` y reproduce, aunque el usuario hubiera pausado. */
  function seekTo(ms: number) {
    wantsToPlay.current = true
    setPositionMs(Math.floor(ms / 1000) * 1000)

    // Renovando la URL: el <audio> nuevo irá a esta posición al cargar.
    if (resumeAt.current !== null) {
      resumeAt.current = ms / 1000
      return
    }

    const audio = audioRef.current
    if (!audio) return

    audio.currentTime = ms / 1000
    audio.play().catch(() => {})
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
    body = (
      <audio
        // Una URL renovada puede ser idéntica (S3 firma por segundos): la key
        // monta otro <audio> para que el navegador vuelva a cargar.
        key={query.dataUpdatedAt}
        ref={audioRef}
        className="w-full"
        controls
        src={query.data.url}
        controlsList="nodownload"
        preload="metadata"
        aria-label={`Audio de ${title}`}
        onContextMenu={(event) => event.preventDefault()}
        onPlay={() => {
          wantsToPlay.current = true
        }}
        onPause={() => {
          wantsToPlay.current = false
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
    )

    details = (
      <>
        <TechnicalCheck version={version} />

        {/* Fuera de la key del <audio>: al renovar la URL se conserva lo escrito y no se vuelve a pedir el listado. */}
        {canComment && (
          <>
            <CommentTimeline version={version} positionMs={positionMs} onSeek={seekTo} />
            <CommentForm
              version={version}
              getCurrentTime={() => resumeAt.current ?? audioRef.current?.currentTime ?? 0}
              positionMs={positionMs}
            />
            <CommentList version={version} onSeek={seekTo} />
          </>
        )}
      </>
    )
  }

  // Sin etiqueta, versionTitle da «v{n}», que repetiría el número.
  const heading = version.label
    ? `V${version.version_number} · ${version.label}`
    : `V${version.version_number}`

  return (
    <section aria-label="Reproductor" className="rounded-lg border border-border bg-card">
      {/* Solo la barra queda fija: el chequeo y los comentarios pasan por debajo al bajar. */}
      <div className="sticky top-0 z-10 space-y-3 rounded-t-lg border-b border-border bg-popover p-5 max-sm:p-4">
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
  )
}
