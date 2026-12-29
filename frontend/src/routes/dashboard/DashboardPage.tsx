import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'

import { TITLE_CLASS } from '../artists/artistStyles'
import { kpisQuery, type PeriodType } from './dashboardApi'
import DeliveriesSection from './DeliveriesSection'
import KpiSection from './KpiSection'
import { footerText, periodTexts } from './kpiTexts'
import PeriodSelector from './PeriodSelector'
import ProcessSection from './ProcessSection'
import ProductionMixSection from './ProductionMixSection'
import QualitySection from './QualitySection'
import SessionsSection from './SessionsSection'
import StudioSection from './StudioSection'
import TodaySection from './TodaySection'

export default function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  // Cualquier valor que no sea «week» es el mes, y no se manda tal cual al servidor.
  const period: PeriodType = searchParams.get('period') === 'week' ? 'week' : 'month'
  const kpis = useQuery(kpisQuery(period))
  // Se mira `data` y no `isSuccess`: si falla una actualización, los datos anteriores siguen ahí.
  const texts = kpis.data ? periodTexts(kpis.data) : null

  return (
    <main className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className={TITLE_CLASS}>Dashboard</h1>
          {/* La línea del periodo sale del servidor; sin datos no se pinta. */}
          {kpis.isPending && (
            <div
              aria-hidden="true"
              className="h-5 w-72 max-w-full animate-pulse rounded bg-placeholder/15"
            />
          )}
          {texts && <p className="text-sm text-muted-foreground">{texts.header}</p>}
        </div>
        <PeriodSelector value={period} onChange={(next) => setSearchParams({ period: next })} />
      </header>

      <KpiSection period={period} />
      <TodaySection period={period} />
      <DeliveriesSection />
      <SessionsSection period={period} />
      <QualitySection period={period} />
      <ProductionMixSection />
      <StudioSection />
      <ProcessSection />

      {kpis.isPending && (
        <div
          aria-hidden="true"
          className="h-4 w-96 max-w-full animate-pulse rounded bg-placeholder/15"
        />
      )}
      {texts && kpis.data && (
        <footer>
          <p className="text-xs text-muted-foreground">{footerText(kpis.data, texts)}</p>
        </footer>
      )}
    </main>
  )
}
