import { Popover } from '@base-ui/react/popover'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { Version } from '@/routes/versions/versionSchema'

import { commentsQuery } from './commentApi'
import { authorLabel, formatTimestamp, groupMarkers } from './commentSchema'

interface CommentTimelineProps {
  version: Version
  /** Posición del audio en ms: separa los comentarios ya escuchados de los pendientes. */
  positionMs: number
  onSeek: (ms: number) => void
}

/**
 * Capa sobre la pista del reproductor con un marcador por grupo de
 * comentarios. Cada marcador salta a su comentario (un grupo, al primero) y
 * abre un globo con los comentarios del grupo.
 */
export default function CommentTimeline({ version, positionMs, onSeek }: CommentTimelineProps) {
  const query = useQuery(commentsQuery(version.id))
  const duration = version.duration_ms

  if (duration === null) return null

  // Mismo orden que agrupa groupMarkers: cada grupo toma los siguientes `count`.
  const sorted = query.data ? [...query.data].sort((a, b) => a.timestamp_ms - b.timestamp_ms) : []
  const groups = groupMarkers(
    sorted.map((comment) => comment.timestamp_ms),
    duration,
  ).map((group, index, all) => {
    const start = all.slice(0, index).reduce((total, previous) => total + previous.count, 0)
    return { ...group, comments: sorted.slice(start, start + group.count) }
  })

  return (
    // Sin eventos en la capa: los clics entre marcadores llegan a la pista de debajo.
    <div data-testid="comment-timeline" className="pointer-events-none absolute inset-0">
      {groups.map((group) => {
        const ms = Math.round(group.fraction * duration)
        const mark = formatTimestamp(ms)
        const played = ms <= positionMs
        const left = `${group.fraction * 100}%`

        return (
          <Popover.Root key={group.fraction}>
            <Popover.Trigger
              data-testid="comment-marker"
              data-state={played ? 'played' : 'upcoming'}
              aria-label={
                group.count > 1
                  ? `Ir a los ${group.count} comentarios desde ${mark}`
                  : `Ir al comentario en ${mark}`
              }
              className="peer pointer-events-auto absolute top-1/2 flex size-6 -translate-1/2 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ left }}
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
            </Popover.Trigger>

            {/* Solo al pasar el ratón o con el foco: siempre a la vista se pisarían. En táctil no hay ratón: la marca va en el globo. */}
            <span
              aria-hidden="true"
              className="absolute bottom-full mb-1 -translate-x-1/2 rounded-md bg-ring/10 px-1.5 py-0.5 text-[11px] font-medium text-ring tabular-nums opacity-0 transition-opacity peer-hover:opacity-100 peer-focus-visible:opacity-100 peer-data-[popup-open]:opacity-0 max-sm:hidden"
              style={{ left }}
            >
              {mark}
            </span>

            <Popover.Portal>
              <Popover.Positioner side="top" sideOffset={10} collisionPadding={16} className="z-50">
                <Popover.Popup className="w-[min(20rem,calc(100vw-2rem))] rounded-[12px] border border-[#2e2e2e] bg-popover text-popover-foreground shadow-lg outline-none">
                  {/* Base UI la centra sobre el marcador aunque el globo se desplace. */}
                  <Popover.Arrow className="size-3 rotate-45 border-r border-b border-[#2e2e2e] bg-popover data-[side=bottom]:-top-1.5 data-[side=bottom]:rotate-[225deg] data-[side=top]:-bottom-1.5" />

                  <div className="flex items-center justify-between gap-3 border-b border-border py-2 pr-2 pl-4">
                    <Popover.Title className="text-sm font-semibold">
                      {`${mark} · ${group.count} ${group.count === 1 ? 'comentario' : 'comentarios'}`}
                    </Popover.Title>
                    <Popover.Close
                      aria-label="Cerrar"
                      render={<Button variant="ghost" size="icon" className="size-8" />}
                    >
                      <X aria-hidden="true" />
                    </Popover.Close>
                  </div>

                  {/* Con muchos comentarios en un punto, el globo deja de crecer y hace scroll. */}
                  <ol className="max-h-[min(18rem,calc(var(--available-height)-4rem))] divide-y divide-border overflow-y-auto">
                    {group.comments.map((comment) => (
                      <li key={comment.id} className="space-y-1 px-4 py-3">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted-foreground">
                          <span className="rounded-md bg-ring/10 px-1.5 py-0.5 font-medium text-ring tabular-nums">
                            {formatTimestamp(comment.timestamp_ms)}
                          </span>
                          <span>
                            {authorLabel(comment.author)}
                            {' · '}
                            <time dateTime={comment.created_at}>
                              {formatDateTime(comment.created_at)}
                            </time>
                          </span>
                        </p>
                        <p className="text-sm break-words whitespace-pre-line">{comment.body}</p>
                      </li>
                    ))}
                  </ol>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        )
      })}
    </div>
  )
}
