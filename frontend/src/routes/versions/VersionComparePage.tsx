import { useQuery } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import ErrorAlert from '@/components/ErrorAlert'
import { useHasRole } from '@/hooks/useRole'
import { formatDateTime } from '@/lib/dates'
import {
  BACK_LINK_CLASS,
  LABEL_CLASS,
  PANEL_CLASS,
  SELECT_CLASS,
  TITLE_CLASS,
} from '@/routes/artists/artistStyles'
import { fetchSong } from '@/routes/songs/songApi'

import AbPlayer from './AbPlayer'
import { globalDiffs, resolvePair } from './compareSchema'
import ReviewActions, { type ReviewNotice } from './ReviewActions'
import { fetchAllVersions } from './versionApi'
import { changeCategoryLabel, type Version, versionTitle } from './versionSchema'

const SELECTS = [
  { side: 'a', label: 'A · antes' },
  { side: 'b', label: 'B · después' },
] as const

export default function VersionComparePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const selectId = useId()
  const isArtist = useHasRole('artista')
  const isProducer = useHasRole('productor')
  const [notice, setNotice] = useState<ReviewNotice | null>(null)
  const decisionRef = useRef<HTMLHeadingElement>(null)

  const song = useQuery({ queryKey: ['songs', id], queryFn: () => fetchSong(id) })
  // Cuelga de ['versions', 'list', id]: decidir invalida esa clave y la lista se refresca.
  const versions = useQuery({
    queryKey: ['versions', 'list', id, 'all'],
    queryFn: () => fetchAllVersions(id),
  })

  // Tras decidir, los botones desaparecen: el foco va al encabezado del aviso.
  useEffect(() => {
    if (notice) decisionRef.current?.focus()
  }, [notice])

  let body

  if (versions.isPending) {
    body = <p role="status">Cargando versiones…</p>
  } else if (versions.isError) {
    body = <ErrorAlert>No se pudo cargar el historial de versiones.</ErrorAlert>
  } else {
    const list = versions.data
    const pair = resolvePair(list, params.get('a'), params.get('b'))

    if (!pair) {
      body = <p>Hacen falta dos versiones verificadas para comparar.</p>
    } else {
      const { a, b } = pair
      const choose = (side: 'a' | 'b', value: string) => {
        setNotice(null)
        setParams({ a: a.id, b: b.id, [side]: value }, { replace: true })
      }
      const option = (v: Version) =>
        `${versionTitle(v)} · ${formatDateTime(v.verified_at ?? v.created_at)}`

      body = (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {SELECTS.map(({ side, label }) => {
              // Comparar una versión consigo misma no dice nada: cada selector excluye la del otro.
              const other = side === 'a' ? b : a
              return (
                <div key={side} className="space-y-1">
                  <label htmlFor={`${selectId}-${side}`} className={LABEL_CLASS}>
                    {label}
                  </label>
                  <select
                    id={`${selectId}-${side}`}
                    className={SELECT_CLASS}
                    value={pair[side].id}
                    onChange={(event) => choose(side, event.target.value)}
                  >
                    {list
                      .filter((v) => v.id !== other.id)
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {option(v)}
                        </option>
                      ))}
                  </select>
                </div>
              )
            })}
          </div>

          {/* La key remonta el reproductor al cambiar el par: vuelve a empezar desde 0. */}
          <AbPlayer key={`${a.id}-${b.id}`} a={a} b={b} />

          <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
            <section className={`space-y-2 p-4 ${PANEL_CLASS}`}>
              <h2 className="font-semibold">
                {`Qué cambió en ${versionTitle(b)}`}
                {b.change_category && (
                  <span className="ml-2 rounded bg-accent px-2 py-0.5 align-middle text-[11px] font-semibold text-accent-foreground">
                    {changeCategoryLabel(b.change_category)}
                  </span>
                )}
              </h2>
              {b.description ? (
                <p>{b.description}</p>
              ) : (
                !b.change_category && (
                  <p className="text-muted-foreground">Sin motivo registrado.</p>
                )
              )}
            </section>

            <section className="space-y-2">
              <h2 className="font-semibold">Diferencias globales · B frente a A</h2>
              <dl className="grid gap-2 sm:grid-cols-3">
                {globalDiffs(a, b).map((row) => (
                  <div key={row.label} className={`p-3 ${PANEL_CLASS}`}>
                    <dt className="text-xs text-muted-foreground">{row.label}</dt>
                    <dd className="font-semibold">{row.value}</dd>
                    {row.delta && <dd className="text-xs text-muted-foreground">{row.delta}</dd>}
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">
                Las métricas vienen del análisis de cada versión. Sin análisis en A o en B, la fila
                muestra «—».
              </p>
            </section>
          </div>

          {/* Se mantiene con el aviso aunque B ya no esté en revisión tras decidir. */}
          {isArtist && (b.review_status === 'en_revision' || notice) && (
            <section className={`space-y-3 p-4 ${PANEL_CLASS}`}>
              <h2 ref={decisionRef} tabIndex={-1} className="font-semibold outline-none">
                {`Decisión sobre ${versionTitle(b)}`}
              </h2>
              {notice?.kind === 'status' && (
                <p role="status" className="text-sm text-muted-foreground">
                  {notice.text}
                </p>
              )}
              {notice?.kind === 'alert' && <ErrorAlert>{notice.text}</ErrorAlert>}
              {b.review_status === 'en_revision' && (
                <ReviewActions version={b} onNotice={setNotice} />
              )}
            </section>
          )}
        </>
      )
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6">
      {/* Cada rol vuelve a su página de la canción: el productor a la de edición, donde sube versiones. */}
      <Link
        to={isProducer ? `/canciones/${id}/editar` : `/canciones/${id}`}
        className={BACK_LINK_CLASS}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
        Volver al historial
      </Link>
      <div className="space-y-1">
        <h1 className={TITLE_CLASS}>Comparar versiones</h1>
        {song.data && (
          <p className="text-sm text-muted-foreground">
            {`«${song.data.name}» · escucha las dos versiones en el mismo punto y mira qué cambió`}
          </p>
        )}
      </div>
      {body}
    </main>
  )
}
