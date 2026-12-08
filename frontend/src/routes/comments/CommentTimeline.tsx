import { useQuery } from '@tanstack/react-query'

import { cn } from '@/lib/utils'
import type { Version } from '@/routes/versions/versionSchema'

import { commentsQuery } from './commentApi'
import { formatTimestamp, groupMarkers } from './commentSchema'

interface CommentTimelineProps {
  version: Version
  /** Posición del audio en ms: separa los comentarios ya escuchados de los pendientes. */
  positionMs: number
  onSeek: (ms: number) => void
}

/**
 * Capa sobre la pista del reproductor con un marcador por grupo de
 * comentarios. Cada marcador es un botón que salta a su comentario; un grupo
 * salta al primero.
 */
export default function CommentTimeline({ version, positionMs, onSeek }: CommentTimelineProps) {
  const query = useQuery(commentsQuery(version.id))
  const duration = version.duration_ms

  if (duration === null) return null

  const groups = query.data
    ? groupMarkers(
        query.data.map((comment) => comment.timestamp_ms),
        duration,
      )
    : []

  return (
    // Sin eventos en la capa: los clics entre marcadores llegan a la pista de debajo.
    <div data-testid="comment-timeline" className="pointer-events-none absolute inset-0">
      {groups.map((group) => {
        const ms = Math.round(group.fraction * duration)
        const mark = formatTimestamp(ms)
        const label =
          group.count > 1
            ? `Ir a los ${group.count} comentarios desde ${mark}`
            : `Ir al comentario en ${mark}`
        const played = ms <= positionMs

        return (
          <button
            key={group.fraction}
            type="button"
            data-testid="comment-marker"
            data-state={played ? 'played' : 'upcoming'}
            aria-label={label}
            title={label}
            className="pointer-events-auto absolute top-1/2 flex size-6 -translate-1/2 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ left: `${group.fraction * 100}%` }}
            onClick={() => onSeek(ms)}
          >
            {/* El borde del color de la barra lo separa de la línea y del avance. */}
            <span
              className={cn(
                'flex items-center justify-center rounded-full ring-2 ring-popover',
                group.count > 1 ? 'size-[18px] text-[10px] font-bold' : 'size-3',
                played ? 'bg-foreground text-background' : 'bg-ring text-background',
              )}
            >
              {group.count > 1 ? group.count : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
