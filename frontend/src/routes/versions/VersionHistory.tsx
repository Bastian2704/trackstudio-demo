import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import ErrorAlert from '@/components/ErrorAlert'
import { Button, buttonVariants } from '@/components/ui/button'
import { useHasRole } from '@/hooks/useRole'
import { formatDateTime } from '@/lib/dates'

import ReviewActions, { type ReviewNotice } from './ReviewActions'
import { fetchVersions } from './versionApi'
import { TechnicalCheckBadge } from './TechnicalCheck'
import { changeCategoryLabel, reviewStatusLabel, type Version, versionTitle } from './versionSchema'
import VersionPlayer from './VersionPlayer'

export default function VersionHistory({ songId }: { songId: string }) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<{ version: Version; n: number } | null>(null)
  const [notice, setNotice] = useState<ReviewNotice | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isArtist = useHasRole('artista')

  // Tras decidir, los botones desaparecen: el foco va al encabezado (spec TS-92 §3.5).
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

  if (query.isPending) {
    body = <p>Cargando historial…</p>
  } else if (query.isError) {
    body = <ErrorAlert>No se pudo cargar el historial de versiones.</ErrorAlert>
  } else if (query.data.meta.total === 0) {
    body = <p>Todavía no hay versiones verificadas.</p>
  } else {
    const { data, meta } = query.data

    body = (
      <>
        <ol className="space-y-3">
          {data.map((v, index) => (
            <li key={v.id} className="border-b pb-3">
              <p className="font-medium">
                {versionTitle(v)}
                {v.change_category && (
                  <span className="ml-2 rounded bg-accent px-2 py-0.5 align-middle text-[11px] font-semibold text-accent-foreground">
                    {changeCategoryLabel(v.change_category)}
                  </span>
                )}
                {v.review_status && (
                  <span className="ml-2 rounded bg-secondary px-2 py-0.5 align-middle text-[11px] font-semibold text-secondary-foreground">
                    {reviewStatusLabel(v.review_status)}
                  </span>
                )}
              </p>
              {v.verified_at && (
                <time dateTime={v.verified_at} className="text-sm text-muted-foreground">
                  {formatDateTime(v.verified_at)}
                </time>
              )}

              <p>
                <TechnicalCheckBadge check={v.technical_check} />
              </p>

              {v.description && <p>{v.description}</p>}
              {v.review?.decision === 'cambios_pedidos' && v.review.body && (
                <p className="border-l-2 pl-3 text-sm">{`Cambios pedidos: «${v.review.body}»`}</p>
              )}
              {isArtist && v.review_status === 'en_revision' && (
                <ReviewActions version={v} onNotice={setNotice} />
              )}
              <div className="flex gap-2">
                <Button
                  aria-label={`Reproducir ${versionTitle(v)}`}
                  onClick={() => setSelected((prev) => ({ version: v, n: (prev?.n ?? 0) + 1 }))}
                >
                  Reproducir
                </Button>
                {/* La más antigua de la canción no tiene una anterior con la que compararse. */}
                {!(meta.current_page === meta.last_page && index === data.length - 1) && (
                  <Link
                    to={`/canciones/${songId}/comparar?b=${v.id}`}
                    aria-label={`Comparar ${versionTitle(v)}`}
                    className={buttonVariants({ variant: 'outline' })}
                  >
                    Comparar
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>

        {meta.last_page > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm">
              {`Mostrando ${meta.from}–${meta.to} de ${meta.total} versiones`}
            </p>

            <div className="space-x-2">
              <Button disabled={meta.current_page <= 1} onClick={() => goTo(meta.current_page - 1)}>
                Anterior
              </Button>

              <Button
                disabled={meta.current_page >= meta.last_page}
                onClick={() => goTo(meta.current_page + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <section className="space-y-4">
      <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
        Historial de versiones
      </h2>
      {notice?.kind === 'status' && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice.text}
        </p>
      )}
      {notice?.kind === 'alert' && <ErrorAlert>{notice.text}</ErrorAlert>}
      {selected && (
        <VersionPlayer key={`${selected.version.id}-${selected.n}`} version={selected.version} />
      )}
      {body}
    </section>
  )
}
