import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import ErrorAlert from '@/components/ErrorAlert'
import { Button, buttonVariants } from '@/components/ui/button'
import { useHasRole } from '@/hooks/useRole'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { CHIP_CLASS, PAGE_BUTTON, PANEL_CLASS } from '@/routes/artists/artistStyles'
import { formatTimestamp } from '@/routes/comments/commentSchema'

import FormatBadge from './FormatBadge'
import ReviewActions, { type ReviewNotice } from './ReviewActions'
import ReviewStatusBadge from './ReviewStatusBadge'
import { fetchVersions } from './versionApi'
import { TechnicalCheckBadge } from './TechnicalCheck'
import { changeCategoryLabel, type Version, versionTitle } from './versionSchema'
import VersionPlayer from './VersionPlayer'

export default function VersionHistory({ songId }: { songId: string }) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<{
    version: Version
    n: number
    autoPlay: boolean
  } | null>(null)
  const [notice, setNotice] = useState<ReviewNotice | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isArtist = useHasRole('artista')

  // Tras decidir, los botones desaparecen: el foco va al encabezado.
  useEffect(() => {
    if (notice) headingRef.current?.focus()
  }, [notice])

  function goTo(next: number) {
    setNotice(null)
    setPage(next)
  }

  const query = useQuery({
    queryKey: ['versions', 'list', songId, page],
    queryFn: () => fetchVersions(songId, page),
  })

  let body
  let footer = null

  if (query.isPending) {
    body = <p className="text-sm text-muted-foreground">Cargando historial…</p>
  } else if (query.isError) {
    body = <ErrorAlert>No se pudo cargar el historial de versiones.</ErrorAlert>
  } else if (query.data.meta.total === 0) {
    body = <p className="text-sm text-muted-foreground">Todavía no hay versiones verificadas.</p>
  } else {
    const { data, meta } = query.data

    body = (
      <ol className="space-y-3">
        {data.map((v, index) => {
          const playing = selected?.version.id === v.id
          const title = versionTitle(v)

          return (
            // Atajo de ratón: con teclado se abre con «Reproducir».
            <li
              key={v.id}
              aria-current={playing ? 'true' : undefined}
              className={cn(
                'flex cursor-pointer gap-6 rounded-lg border bg-card p-5 max-lg:flex-col max-lg:gap-3 lg:items-center',
                playing ? 'border-primary' : 'border-border hover:border-ring/60',
              )}
              onClick={(event) => {
                const target = event.target as Element
                // Los clics de un diálogo llegan por el árbol de React aunque estén en un portal.
                if (!event.currentTarget.contains(target)) return
                if (target.closest('a, button, input, textarea, select, label, form')) return
                if (playing) return
                setSelected((prev) => ({ version: v, n: (prev?.n ?? 0) + 1, autoPlay: false }))
              }}
            >
              {/* El título ya nombra la versión; el número grande es solo visual. */}
              <span
                aria-hidden="true"
                className={cn(
                  'shrink-0 text-3xl font-bold lg:w-16 lg:text-center',
                  playing ? 'text-accent-foreground' : 'text-muted-foreground',
                )}
              >
                {`V${v.version_number}`}
              </span>

              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-xl/7 font-medium break-words">{title}</span>
                  <FormatBadge contentType={v.content_type} />
                  {v.change_category && (
                    <span className={cn(CHIP_CLASS, 'bg-accent text-accent-foreground')}>
                      {changeCategoryLabel(v.change_category)}
                    </span>
                  )}
                  {v.review_status && <ReviewStatusBadge status={v.review_status} />}
                </p>

                {v.description && <p className="text-sm break-words">{v.description}</p>}
                {v.review?.decision === 'cambios_pedidos' && v.review.body && (
                  <p className="rounded-[4px] border-l-2 border-warning bg-[rgba(251,191,36,0.06)] px-3 py-2 text-sm break-words">{`Cambios pedidos: «${v.review.body}»`}</p>
                )}

                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                  {v.verified_at && (
                    <time dateTime={v.verified_at}>{formatDateTime(v.verified_at)}</time>
                  )}
                  {v.duration_ms !== null && <span>{formatTimestamp(v.duration_ms)}</span>}
                  <TechnicalCheckBadge check={v.technical_check} />
                </p>

                {isArtist && v.review_status === 'en_revision' && (
                  <ReviewActions version={v} onNotice={setNotice} />
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`Reproducir ${title}`}
                  title={`Reproducir ${title}`}
                  className="size-10 rounded-full"
                  onClick={() =>
                    setSelected((prev) => ({ version: v, n: (prev?.n ?? 0) + 1, autoPlay: true }))
                  }
                >
                  <Play aria-hidden="true" />
                </Button>
                {/* La más antigua de la canción no tiene una anterior con la que compararse. */}
                {!(meta.current_page === meta.last_page && index === data.length - 1) && (
                  <Link
                    to={`/canciones/${songId}/comparar?b=${v.id}`}
                    aria-label={`Comparar ${title}`}
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    Comparar
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    )

    if (meta.last_page > 1) {
      footer = (
        <div className="flex items-center justify-between gap-4 border-t border-border px-6 py-4 max-sm:flex-col max-sm:items-start max-sm:px-4">
          <p className="text-xs font-semibold tracking-[0.6px] text-muted-foreground">
            {`Mostrando ${meta.from}–${meta.to} de ${meta.total} versiones`}
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Anterior"
              className={PAGE_BUTTON}
              disabled={meta.current_page <= 1}
              onClick={() => goTo(meta.current_page - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Siguiente"
              className={PAGE_BUTTON}
              disabled={meta.current_page >= meta.last_page}
              onClick={() => goTo(meta.current_page + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )
    }
  }

  const total = query.data?.meta.total ?? 0

  return (
    <section className={PANEL_CLASS}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-6 py-5 max-sm:px-4">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl/7 font-semibold outline-none">
          Historial de versiones
        </h2>
        {total > 0 && (
          <p className="text-sm text-muted-foreground">
            {`${total} ${total === 1 ? 'versión' : 'versiones'}`}
          </p>
        )}
      </div>

      <div className="space-y-4 p-6 max-sm:p-4">
        {notice?.kind === 'status' && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice.text}
          </p>
        )}
        {notice?.kind === 'alert' && <ErrorAlert>{notice.text}</ErrorAlert>}
        {selected && (
          <VersionPlayer
            key={`${selected.version.id}-${selected.n}`}
            version={selected.version}
            autoPlay={selected.autoPlay}
            onClose={() => {
              setSelected(null)
              // El botón de cerrar desaparece: el foco no se pierde, va al encabezado.
              headingRef.current?.focus()
            }}
          />
        )}
        {body}
      </div>

      {footer}
    </section>
  )
}
