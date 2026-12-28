import { useQuery } from '@tanstack/react-query'
import { Disc3, ListMusic, Music, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import { FORMAT_LABELS } from '../productions/productionSchema'
import { fetchDashboardProductionMix, type DashboardProductionMix } from './dashboardApi'
import DonutChart, { type DonutPart } from './DonutChart'
import { ONE_DECIMAL, plural } from './kpiTexts'
import SectionError from './SectionError'
import { BLOCK_CLASS, BLOCK_TITLE_CLASS } from './sectionStyles'

const COLUMNS_CLASS = 'grid gap-8 md:grid-cols-[240px_1fr] xl:grid-cols-3'

type FormatEffort = DashboardProductionMix['formats'][number]

const FORMAT_LOOK: Record<
  FormatEffort['format'],
  { color: string; icon: LucideIcon; one: string; many: string }
> = {
  sencillo: { color: 'var(--primary)', icon: Music, one: 'sencillo', many: 'sencillos' },
  ep: { color: 'var(--accent-foreground)', icon: ListMusic, one: 'EP', many: 'EP' },
  album: { color: '#ffb77d', icon: Disc3, one: 'álbum', many: 'álbumes' },
}

export default function ProductionMixSection() {
  const query = useQuery({
    queryKey: ['dashboard', 'production-mix'],
    queryFn: fetchDashboardProductionMix,
  })

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar lo que produces."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    body = <ProductionMix formats={query.data.formats} />
  }

  return (
    <section
      aria-label="Qué produces"
      aria-busy={query.isPending || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">Qué produces · últimos 6 meses</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={COLUMNS_CLASS}>
      <div className="h-48 animate-pulse rounded bg-placeholder/15" />
      <div className="space-y-3 xl:col-span-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded bg-placeholder/15" />
        ))}
      </div>
    </div>
  )
}

function ProductionMix({ formats }: { formats: FormatEffort[] }) {
  const total = formats.reduce((sum, { finished }) => sum + finished, 0)

  if (total === 0) {
    return (
      <div className="space-y-1">
        <p className="text-sm font-semibold">No terminaste ninguna producción en estos 6 meses.</p>
        <p className="text-[13px] text-muted-foreground">
          Cuando se aprueben todas las canciones de una, aquí verás cuánto trabajo te llevó.
        </p>
      </div>
    )
  }

  return (
    <>
      <p className="-mt-3 text-xs text-placeholder">
        Qué terminas y cuánto trabajo te lleva cada formato. No cambia con «Este mes» o «Esta
        semana».
      </p>
      <div className={COLUMNS_CLASS}>
        <Finished formats={formats} total={total} />
        <Effort formats={formats} />
      </div>
    </>
  )
}

function Finished({ formats, total }: { formats: FormatEffort[]; total: number }) {
  const title = 'Terminadas por formato'
  const parts: DonutPart[] = formats.map(({ format, finished }) => {
    const { color, icon, one, many } = FORMAT_LOOK[format]
    return {
      key: format,
      label: FORMAT_LABELS[format],
      centerLabel: finished === 1 ? one : many,
      value: finished,
      color,
      icon,
      iconClass: 'text-muted-foreground',
    }
  })

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
      <DonutChart
        title={title}
        column="Formato"
        valueColumn="Producciones"
        parts={parts}
        center={{ value: String(total), label: total === 1 ? 'producción' : 'producciones' }}
        partValue={(part) => String(part.value)}
      />
    </div>
  )
}

const HEAD_CLASS = 'pb-2.5 pl-4 text-right align-bottom text-xs font-normal text-placeholder'
// En el teléfono cada fila es una tarjeta y cada celda muestra su etiqueta.
const CELL_CLASS =
  'text-right font-semibold tabular-nums max-md:flex max-md:justify-between max-md:gap-2 max-md:pt-2 max-md:before:font-normal max-md:before:text-muted-foreground max-md:before:content-[attr(data-label)] md:py-3.5 md:pl-4'

// Los roles van explícitos: con `display: block` la tabla pierde su semántica.
function Effort({ formats }: { formats: FormatEffort[] }) {
  const title = 'Cuánto trabajo lleva cada formato'

  return (
    <div className={cn(BLOCK_CLASS, 'xl:col-span-2')}>
      <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
      <table role="table" className="w-full text-[13px] max-md:block">
        <caption className="sr-only">{title}</caption>
        <thead className="max-md:hidden">
          <tr role="row">
            <th role="columnheader" scope="col" className={cn(HEAD_CLASS, 'pl-0 text-left')}>
              Formato
            </th>
            {['Terminadas', 'Cambios por canción', 'Días hasta terminar'].map((column) => (
              <th key={column} role="columnheader" scope="col" className={HEAD_CLASS}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block max-md:space-y-3">
          {formats.map(({ format, finished, avg_changes_per_song, avg_days }) => (
            <tr
              key={format}
              role="row"
              className="border-[#2e2e2e] max-md:block max-md:rounded-lg max-md:border max-md:p-3 md:border-t"
            >
              <th
                role="rowheader"
                scope="row"
                className="text-left font-normal max-md:block max-md:font-semibold md:py-3.5"
              >
                {FORMAT_LABELS[format]}
              </th>
              <td role="cell" data-label="Terminadas" className={CELL_CLASS}>
                {finished}
              </td>
              <td role="cell" data-label="Cambios por canción" className={CELL_CLASS}>
                {avg_changes_per_song === null ? (
                  <NoData />
                ) : (
                  ONE_DECIMAL.format(avg_changes_per_song)
                )}
              </td>
              <td role="cell" data-label="Días hasta terminar" className={CELL_CLASS}>
                {avg_days === null ? <NoData /> : daysText(avg_days)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-placeholder">
        Medias de lo que terminaste. Los días cuentan desde que creaste la producción hasta que se
        aprobó su última canción.
      </p>
    </div>
  )
}

const daysText = (days: number) => (days === 0 ? 'menos de 1 día' : plural(days, 'día', 'días'))

function NoData() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin datos</span>
    </>
  )
}
