import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import { kpisQuery, type DashboardKpis, type PeriodType } from './dashboardApi'
import KpiCard from './KpiCard'
import { firstSentence, periodTexts, urgentTail, type PeriodTexts } from './kpiTexts'
import SectionError from './SectionError'

// Carga y falla por su cuenta: un error aquí no esconde el resto del dashboard.
export default function KpiSection({ period }: { period: PeriodType }) {
  const query = useQuery(kpisQuery(period))

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar tus indicadores."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    const texts = periodTexts(query.data)
    body = (
      <>
        {/* En el orden del servidor. */}
        <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {query.data.indicators.map((kpi) => (
            <KpiCard key={kpi.id} kpi={kpi} period={period} texts={texts} />
          ))}
        </ul>
        <Summary data={query.data} texts={texts} />
      </>
    )
  }

  return (
    <section
      aria-label="Indicadores"
      aria-busy={query.isPending || undefined}
      className="space-y-4"
    >
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cn(PANEL_CLASS, 'h-40 animate-pulse bg-placeholder/15')} />
        ))}
      </div>
      <div className="h-12 animate-pulse rounded-[8px] bg-placeholder/15" />
    </div>
  )
}

function Summary({ data, texts }: { data: DashboardKpis; texts: PeriodTexts }) {
  const { urgent } = data.summary

  return (
    <section
      aria-label="Resumen"
      className="rounded-r-[8px] border-l-3 border-primary bg-[#947dff0f] px-4 py-3"
    >
      <p className="text-sm/[1.55]">
        {firstSentence(data, texts)}
        {urgent && (
          <>
            {' '}
            <Link
              to={`/producciones/${urgent.id}/editar`}
              className="font-semibold text-accent-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {`Ojo con «${urgent.name}»`}
            </Link>
            {urgentTail(urgent, texts.generatedAt)}
          </>
        )}
      </p>
    </section>
  )
}
