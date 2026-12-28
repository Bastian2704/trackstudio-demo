import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { Fragment, useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { formatDate, formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import {
  fetchDashboardProcess,
  type ProcessProduction,
  type ProcessSong,
  type ProcessSummary,
} from './dashboardApi'
import SectionError from './SectionError'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// Se trunca: 1 d 2 h no promete horas que aún no pasaron.
function formatResponseTime(ms: number): string {
  if (ms >= DAY) {
    const hours = Math.floor((ms % DAY) / HOUR)
    return `${Math.floor(ms / DAY)} d` + (hours ? ` ${hours} h` : '')
  }
  if (ms >= HOUR) {
    const minutes = Math.floor((ms % HOUR) / MINUTE)
    return `${Math.floor(ms / HOUR)} h` + (minutes ? ` ${minutes} min` : '')
  }
  if (ms >= MINUTE) return `${Math.floor(ms / MINUTE)} min`
  return 'menos de 1 min'
}

function ResponseTime({ ms }: { ms: number | null }) {
  if (ms === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="sr-only">Sin decisiones</span>
      </>
    )
  }
  return formatResponseTime(ms)
}

const CHIP_TONES = {
  danger: 'bg-destructive/15 text-destructive',
  warning: 'bg-warning/12 text-warning',
  success: 'bg-success/12 text-success',
  info: 'bg-primary/15 text-accent-foreground',
  neutral: 'bg-placeholder/15 text-muted-foreground',
}

function Chip({ tone, children }: { tone: keyof typeof CHIP_TONES; children: ReactNode }) {
  return (
    <span className={cn('rounded px-2 py-0.5 text-[11px] font-semibold', CHIP_TONES[tone])}>
      {children}
    </span>
  )
}

const HEAD_CLASS =
  'pb-2 text-left text-[11px] font-semibold tracking-[0.6px] text-muted-foreground uppercase'
// En móvil cada fila es una tarjeta y cada celda muestra su etiqueta.
const CELL_CLASS =
  'py-3 pr-4 align-middle max-md:block max-md:py-1 max-md:before:block max-md:before:text-[10px] max-md:before:font-semibold max-md:before:tracking-[0.6px] max-md:before:text-muted-foreground max-md:before:uppercase max-md:before:content-[attr(data-label)]'

function SongState({ song }: { song: ProcessSong }) {
  if (song.is_approved) return <Chip tone="success">Aprobada</Chip>
  if (song.waiting_since === null) return <Chip tone="neutral">Pendiente del productor</Chip>
  return (
    <span className="flex flex-wrap items-center gap-2">
      {song.is_review_overdue ? (
        <Chip tone="warning">Revisión vencida</Chip>
      ) : (
        <Chip tone="info">Esperando al artista</Chip>
      )}
      <span
        className={cn(
          'text-xs',
          song.is_review_overdue ? 'text-amber-400' : 'text-muted-foreground',
        )}
      >
        {`Desde el ${formatDateTime(song.waiting_since)}`}
      </span>
    </span>
  )
}

function SongsTable({ production }: { production: ProcessProduction }) {
  return (
    <table role="table" className="w-full rounded-lg bg-muted px-4 text-sm">
      <caption className="sr-only">{`Canciones de ${production.name}`}</caption>
      <thead className="max-md:hidden">
        <tr role="row">
          <th role="columnheader" scope="col" className={cn(HEAD_CLASS, 'px-4 pt-3')}>
            Canción
          </th>
          <th role="columnheader" scope="col" className={cn(HEAD_CLASS, 'w-20 pt-3')}>
            Cambios
          </th>
          <th role="columnheader" scope="col" className={cn(HEAD_CLASS, 'pt-3')}>
            Estado
          </th>
        </tr>
      </thead>
      <tbody>
        {production.songs.map((song) => (
          <tr key={song.id} role="row" className="border-t border-border max-md:block max-md:py-2">
            <td role="cell" data-label="Canción" className={cn(CELL_CLASS, 'px-4')}>
              <Link
                to={`/canciones/${song.id}/editar`}
                className="font-medium text-accent-foreground underline"
              >
                {song.name}
              </Link>
            </td>
            <td role="cell" data-label="Cambios" className={cn(CELL_CLASS, 'max-md:px-4')}>
              {song.rounds}
            </td>
            <td role="cell" data-label="Estado" className={cn(CELL_CLASS, 'max-md:px-4')}>
              <SongState song={song} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ProductionRow({
  production,
  open,
  onToggle,
}: {
  production: ProcessProduction
  open: boolean
  onToggle: () => void
}) {
  const detailId = `canciones-${production.id}`
  const progress = production.songs_total ? production.songs_approved / production.songs_total : 0
  const overdueReviews = production.songs_review_overdue

  return (
    <Fragment>
      <tr
        role="row"
        className="border-t border-border max-md:block max-md:rounded-lg max-md:border max-md:bg-muted max-md:p-3"
      >
        <td role="cell" data-label="Producción" className={CELL_CLASS}>
          <Link
            to={`/producciones/${production.id}/editar`}
            className="font-semibold hover:underline"
          >
            {production.name}
          </Link>
          <p className="text-xs text-muted-foreground">{production.artist.name}</p>
          {(production.is_overdue || overdueReviews > 0) && (
            <span className="mt-1 flex flex-wrap gap-1.5">
              {production.is_overdue && <Chip tone="danger">Vencida</Chip>}
              {overdueReviews > 0 && (
                <Chip tone="warning">
                  {overdueReviews === 1
                    ? '1 revisión vencida'
                    : `${overdueReviews} revisiones vencidas`}
                </Chip>
              )}
            </span>
          )}
        </td>
        <td
          role="cell"
          data-label="Entrega"
          className={cn(
            CELL_CLASS,
            production.is_overdue && 'text-destructive',
            production.due_date === null && 'text-muted-foreground',
          )}
        >
          {production.due_date === null ? 'Sin fecha' : formatDate(production.due_date)}
        </td>
        <td role="cell" data-label="Avance" className={CELL_CLASS}>
          {production.songs_total === 0 ? (
            <span className="text-muted-foreground">Sin canciones</span>
          ) : (
            <>
              {`${production.songs_approved} de ${production.songs_total} aprobadas`}
              <div aria-hidden="true" className="mt-1.5 h-1.5 w-36 rounded-full bg-border/50">
                <div
                  className="h-full rounded-full bg-accent-foreground"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
            </>
          )}
        </td>
        <td role="cell" data-label="Versiones" className={CELL_CLASS}>
          <p>
            {production.versions_verified === 1
              ? '1 verificada'
              : `${production.versions_verified} verificadas`}
          </p>
          <p
            className={cn(
              'text-xs',
              production.versions_with_warnings ? 'text-amber-400' : 'text-muted-foreground',
            )}
          >
            {production.versions_with_warnings
              ? `${production.versions_with_warnings} con advertencias`
              : 'Sin advertencias'}
          </p>
        </td>
        <td role="cell" data-label="Respuesta media" className={CELL_CLASS}>
          <ResponseTime ms={production.avg_response_ms} />
        </td>
        <td
          role="cell"
          className={cn(
            'py-3 align-middle max-md:block md:w-10',
            production.songs_total === 0 && 'max-md:hidden',
          )}
        >
          {production.songs_total > 0 && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={detailId}
              aria-label={`Ver canciones de ${production.name}`}
              onClick={onToggle}
              className={cn(
                'flex h-7 items-center justify-center gap-1.5 rounded-md text-sm focus-visible:outline-2 focus-visible:outline-ring max-md:h-11 max-md:w-full max-md:border max-md:border-border md:w-7',
                open && 'bg-accent-foreground/12 text-accent-foreground',
              )}
            >
              <span aria-hidden="true" className="md:hidden">
                {`${open ? 'Ocultar' : 'Ver'} canciones (${production.songs_total})`}
              </span>
              <ChevronDown aria-hidden="true" className={cn('size-5', open && 'rotate-180')} />
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr id={detailId} role="row" className="max-md:block">
          <td role="cell" colSpan={6} className="pb-4 max-md:block">
            <SongsTable production={production} />
          </td>
        </tr>
      )}
    </Fragment>
  )
}

export default function ProcessSection() {
  const [open, setOpen] = useState(false)
  const id = useId()
  // Es la petición más pesada de la página: no se hace hasta abrir la sección.
  const query = useQuery({
    queryKey: ['dashboard', 'process'],
    queryFn: fetchDashboardProcess,
    enabled: open,
  })

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    body = (
      <SectionError
        message="No pudimos cargar tus producciones."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    body = <Process process={query.data} />
  }

  return (
    <section
      aria-label="Todas las producciones"
      // Cerrada también está «pending», pero no hay nada cargando.
      aria-busy={(open && query.isPending) || undefined}
      className={cn(PANEL_CLASS, 'p-4 md:p-6')}
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-contenido`}
          aria-labelledby={`${id}-titulo`}
          aria-describedby={`${id}-subtitulo`}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center gap-4 rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="min-w-0 flex-1">
            <span id={`${id}-titulo`} className="block text-lg font-semibold">
              Todas las producciones
            </span>
            <span id={`${id}-subtitulo`} className="block text-xs text-placeholder">
              Entregas, avance y revisiones de cada una.
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('size-5 shrink-0 text-accent-foreground', open && 'rotate-180')}
          />
        </button>
      </h2>
      {open && (
        <div id={`${id}-contenido`} className="mt-4 space-y-4">
          {body}
        </div>
      )}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-12 animate-pulse rounded bg-placeholder/15" />
      ))}
    </div>
  )
}

function Process({ process }: { process: ProcessSummary }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set())

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          {`Revisión vencida: más de ${process.review_overdue_after_hours} h sin decisión del artista.`}
        </p>
        <dl className="text-right">
          <dt className="text-[11px] font-semibold tracking-[0.6px] text-muted-foreground uppercase">
            Respuesta media del artista, desde el inicio
          </dt>
          <dd className="text-xl font-bold">
            <ResponseTime ms={process.avg_response_ms} />
          </dd>
        </dl>
      </div>

      {process.productions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no hay producciones.</p>
      ) : (
        <table role="table" className="w-full text-sm max-md:block">
          <caption className="sr-only">Producciones</caption>
          <thead className="max-md:hidden">
            <tr role="row">
              {['Producción', 'Entrega', 'Avance', 'Versiones', 'Respuesta media'].map((title) => (
                <th key={title} role="columnheader" scope="col" className={HEAD_CLASS}>
                  {title}
                </th>
              ))}
              <th role="columnheader" scope="col" className={HEAD_CLASS}>
                <span className="sr-only">Canciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="max-md:block max-md:space-y-2.5">
            {process.productions.map((production) => (
              <ProductionRow
                key={production.id}
                production={production}
                open={open.has(production.id)}
                onToggle={() => toggle(production.id)}
              />
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
