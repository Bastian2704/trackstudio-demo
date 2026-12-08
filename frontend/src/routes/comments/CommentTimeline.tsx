import { useQuery } from '@tanstack/react-query'

import type { Version } from '@/routes/versions/versionSchema'

import { commentsQuery } from './commentApi'
import { formatTimestamp, groupMarkers } from './commentSchema'

interface CommentTimelineProps {
  version: Version
  onSeek: (ms: number) => void
}

/**
 * Capa sobre la pista del reproductor con un marcador por grupo de
 * comentarios. Cada marcador es un botón que salta a su comentario; un grupo
 * salta al primero.
 */
export default function CommentTimeline({ version, onSeek }: CommentTimelineProps) {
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
    <div
      data-testid="comment-timeline"
      className="pointer-events-none absolute inset-x-0 bottom-1/2"
    >
      {groups.map((group) => {
        const ms = Math.round(group.fraction * duration)
        const mark = formatTimestamp(ms)

        return (
          <button
            key={group.fraction}
            type="button"
            data-testid="comment-marker"
            aria-label={
              group.count > 1
                ? `Ir a los ${group.count} comentarios desde ${mark}`
                : `Ir al comentario en ${mark}`
            }
            className="pointer-events-auto absolute bottom-0 flex size-6 -translate-x-1/2 items-end justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ left: `${group.fraction * 100}%` }}
            onClick={() => onSeek(ms)}
          >
            <span
              className={
                group.count > 1
                  ? 'flex size-[18px] items-center justify-center rounded-full bg-ring text-[10px] font-bold text-background'
                  : 'size-2.5 rounded-full bg-ring'
              }
            >
              {group.count > 1 ? group.count : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}
