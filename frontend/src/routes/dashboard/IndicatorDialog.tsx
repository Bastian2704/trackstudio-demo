import { useQuery } from '@tanstack/react-query'
import { useState, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  fetchIndicatorDetail,
  type IndicatorDetail,
  type IndicatorId,
  type KpiIndicator,
  type PeriodType,
} from './dashboardApi'
import DetailDialog from './DetailDialog'
import {
  comparison,
  contributorRows,
  emptyList,
  formatValue,
  howParts,
  KPI_TITLES,
  LIST_SUBTITLE,
  trendValue,
  whatItMeasures,
  type PeriodTexts,
} from './kpiTexts'
import Variation from './Variation'

const VISIBLE_ROWS = 3
const HEADING_CLASS = 'text-sm font-semibold'

interface Props {
  id: IndicatorId
  trend: KpiIndicator['trend']
  period: PeriodType
  texts: PeriodTexts
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocus: RefObject<HTMLButtonElement | null>
}

export default function IndicatorDialog({
  id,
  trend,
  period,
  texts,
  open,
  onOpenChange,
  returnFocus,
}: Props) {
  const query = useQuery({
    // Con la hora de los KPIs, un detalle guardado solo sirve mientras la tarjeta no cambie.
    queryKey: ['dashboard', 'indicators', id, period, texts.generatedAt],
    queryFn: () => fetchIndicatorDetail(id, period),
    enabled: open,
    // Se pide en cada apertura para que no explique un número distinto del de la tarjeta.
    staleTime: 0,
  })

  let body
  if (query.isPending) {
    body = (
      <div aria-busy="true">
        <div aria-hidden="true" className="h-48 animate-pulse rounded-[8px] bg-placeholder/15" />
      </div>
    )
  } else if (query.isLoadingError) {
    // Solo sin datos: si la tarjeta no ha cambiado, el detalle anterior sigue a la vista.
    body = (
      <div className="space-y-3">
        <p className="text-sm">No pudimos cargar el detalle.</p>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => void query.refetch()}
        >
          Reintentar
        </Button>
      </div>
    )
  } else {
    body = <Detail detail={query.data} trend={trend} texts={texts} />
  }

  return (
    <DetailDialog
      title={KPI_TITLES[id]}
      subtitle={texts.subtitle}
      open={open}
      onOpenChange={onOpenChange}
      returnFocus={returnFocus}
    >
      {body}
    </DetailDialog>
  )
}

interface DetailProps {
  detail: IndicatorDetail
  trend: KpiIndicator['trend']
  texts: PeriodTexts
}

function Detail({ detail, trend, texts }: DetailProps) {
  const [expanded, setExpanded] = useState(false)
  const rows = contributorRows(detail)
  const visible = expanded ? rows : rows.slice(0, VISIBLE_ROWS)
  const hidden = rows.length - VISIBLE_ROWS

  return (
    <div className="space-y-5">
      <section className="space-y-1">
        <h3 className={HEADING_CLASS}>Qué mide</h3>
        <p className="text-sm text-muted-foreground">{whatItMeasures(detail.id, texts)}</p>
      </section>

      <section className="space-y-2">
        <h3 className={HEADING_CLASS}>Cómo sale el número</h3>
        <p className="text-sm">
          {howParts(detail, texts).map((part, i) =>
            typeof part === 'number' ? <strong key={i}>{part}</strong> : part,
          )}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {detail.value !== null && (
            <>
              <span className="text-3xl font-bold tabular-nums">{formatValue(detail)}</span>
              {detail.variation !== null && (
                <Variation
                  id={detail.id}
                  variation={detail.variation}
                  higherIsBetter={detail.higher_is_better}
                  texts={texts}
                />
              )}
            </>
          )}
          <span className="text-sm text-muted-foreground">{comparison(detail, texts)}</span>
        </p>
      </section>

      <section className="space-y-2">
        <h3 className={HEADING_CLASS}>{texts.lastPeriods}</h3>
        <dl className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-6">
          {trend.map((point, i) => {
            const { start } = point
            const isCurrent = i === trend.length - 1
            // El detalle es más reciente que la tendencia: así la lista no contradice la cifra grande.
            const value = start === detail.period.start ? detail.value : point.value
            return (
              <div key={start} className="flex min-w-0 flex-col justify-between gap-0.5">
                <dt className={cn('text-xs', !isCurrent && 'text-placeholder')}>
                  {texts.trendEntry(start)}
                </dt>
                <dd
                  className={cn(
                    'text-sm tabular-nums',
                    value === null ? 'text-placeholder' : 'font-semibold',
                    value !== null && isCurrent && 'text-accent-foreground',
                  )}
                >
                  {trendValue(detail.id, value)}
                </dd>
              </div>
            )
          })}
        </dl>
      </section>

      <section className="space-y-2">
        <h3 className={HEADING_CLASS}>Las que más pesaron</h3>
        <p className="text-sm text-muted-foreground">{LIST_SUBTITLE[detail.id]}</p>
        {rows.length === 0 ? (
          <p className="text-sm">{emptyList(detail, texts)}</p>
        ) : (
          <>
            <ol className="divide-y divide-border">
              {visible.map((row) => (
                <li key={row.key} className="flex justify-between gap-4 py-2 text-sm">
                  <span className="min-w-0 break-words">{row.left}</span>
                  <span className="shrink-0 font-semibold tabular-nums">{row.right}</span>
                </li>
              ))}
            </ol>
            {hidden > 0 && (
              <div className="flex items-center justify-between gap-4 text-sm">
                {!expanded && <span className="text-muted-foreground">{`y ${hidden} más`}</span>}
                {/* Un solo botón que cambia de texto: el foco sigue en él al desplegar. */}
                <Button
                  type="button"
                  variant="ghost"
                  className="ml-auto"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? 'Ver menos' : 'Ver todas'}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
