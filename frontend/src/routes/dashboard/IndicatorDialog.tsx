import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  fetchIndicatorDetail,
  type IndicatorDetail,
  type IndicatorId,
  type PeriodType,
} from './dashboardApi'
import {
  comparison,
  contributorRows,
  emptyList,
  formatValue,
  howParts,
  KPI_TITLES,
  LIST_SUBTITLE,
  whatItMeasures,
  type PeriodTexts,
} from './kpiTexts'
import Variation from './Variation'

const VISIBLE_ROWS = 3
const HEADING_CLASS = 'text-sm font-semibold'

interface Props {
  id: IndicatorId
  period: PeriodType
  texts: PeriodTexts
  open: boolean
  onOpenChange: (open: boolean) => void
  // Se abre sin Dialog.Trigger: al cerrar, el foco vuelve aquí a mano.
  returnFocus: RefObject<HTMLButtonElement | null>
}

export default function IndicatorDialog({
  id,
  period,
  texts,
  open,
  onOpenChange,
  returnFocus,
}: Props) {
  const query = useQuery({
    queryKey: ['dashboard', 'indicators', id, period],
    queryFn: () => fetchIndicatorDetail(id, period),
    enabled: open,
  })

  let body
  if (query.isPending) {
    body = (
      <div aria-busy="true">
        <div aria-hidden="true" className="h-48 animate-pulse rounded-[8px] bg-placeholder/15" />
      </div>
    )
  } else if (query.isError) {
    body = (
      <div className="space-y-3">
        <p className="text-sm">No pudimos cargar el detalle.</p>
        <Button type="button" variant="outline" onClick={() => void query.refetch()}>
          Reintentar
        </Button>
      </div>
    )
  } else {
    body = <Detail detail={query.data} texts={texts} />
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        finalFocus={returnFocus}
        className="max-h-[calc(100dvh-2rem)] max-w-[560px] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <DialogTitle>{KPI_TITLES[id]}</DialogTitle>
            <p className="text-sm text-muted-foreground">{texts.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        {body}
      </DialogContent>
    </Dialog>
  )
}

function Detail({ detail, texts }: { detail: IndicatorDetail; texts: PeriodTexts }) {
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
