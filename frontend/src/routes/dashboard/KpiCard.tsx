import { Info } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import type { KpiIndicator, PeriodType } from './dashboardApi'
import IndicatorDialog from './IndicatorDialog'
import { emptyValue, formatValue, KPI_TITLES, type PeriodTexts } from './kpiTexts'
import TrendSparkline from './TrendSparkline'
import Variation from './Variation'

interface Props {
  kpi: KpiIndicator
  period: PeriodType
  texts: PeriodTexts
}

export default function KpiCard({ kpi, period, texts }: Props) {
  const titleId = useId()
  const infoRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const title = KPI_TITLES[kpi.id]

  return (
    <li className="min-w-0">
      <section
        aria-labelledby={titleId}
        className={cn(
          PANEL_CLASS,
          'flex h-full flex-col gap-2 bg-transparent bg-[linear-gradient(165.6deg,rgb(116_85_245/0.18),rgb(26_26_26/0.6)_46.875%)] p-4',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <h3
            id={titleId}
            className="min-h-8 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase"
          >
            {title}
          </h3>
          {/* Sigue visible sin datos: explica por qué no hay número. */}
          <button
            ref={infoRef}
            type="button"
            aria-label={`Cómo sale «${title}»`}
            onClick={() => setOpen(true)}
            className="-m-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Info aria-hidden="true" className="size-4" />
          </button>
        </div>

        {kpi.value === null ? (
          <>
            <p aria-hidden="true" className="text-3xl font-bold">
              —
            </p>
            <p className="text-sm text-muted-foreground">{emptyValue(kpi.id, texts)}</p>
          </>
        ) : (
          <>
            <p className="text-3xl font-bold tabular-nums">{formatValue(kpi)}</p>
            <p>
              <Variation
                id={kpi.id}
                variation={kpi.variation}
                higherIsBetter={kpi.higher_is_better}
                texts={texts}
                withVersus
              />
            </p>
          </>
        )}

        <TrendSparkline kpi={kpi} texts={texts} />
      </section>

      <IndicatorDialog
        id={kpi.id}
        trend={kpi.trend}
        period={period}
        texts={texts}
        open={open}
        onOpenChange={setOpen}
        returnFocus={infoRef}
      />
    </li>
  )
}
