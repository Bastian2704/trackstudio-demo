import { useQuery } from '@tanstack/react-query'
import { CircleCheck, CircleMinus, Clock, RotateCcw, TriangleAlert } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import { qualityQuery, type DashboardQuality, type PeriodType } from './dashboardApi'
import DonutChart, { type DonutPart } from './DonutChart'
import { percentText, periodName, plural } from './kpiTexts'
import { PROBLEM_LABELS, problemsNote } from './qualityTexts'
import SectionError from './SectionError'

const TITLE = 'Revisiones y calidad del audio'
const COLUMNS_CLASS =
  'grid gap-8 md:grid-cols-2 xl:grid-cols-3 [&>:last-child]:md:col-span-2 [&>:last-child]:xl:col-span-1'
const BLOCK_CLASS = 'min-w-0 space-y-3'
const BLOCK_TITLE_CLASS = 'text-[13px] font-semibold text-muted-foreground'

const GOOD = { color: 'var(--success)', icon: CircleCheck, iconClass: 'text-success' }
const BAD = { color: 'var(--warning)', iconClass: 'text-warning' }
const PENDING = { color: '#77738a', iconClass: 'text-muted-foreground' }

export default function QualitySection({ period }: { period: PeriodType }) {
  const query = useQuery(qualityQuery(period))

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar tus revisiones."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    body = <Quality data={query.data} />
  }

  return (
    <section
      aria-label={TITLE}
      aria-busy={query.isPending || query.isPlaceholderData || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">{TITLE}</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={COLUMNS_CLASS}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-48 animate-pulse rounded bg-placeholder/15" />
      ))}
    </div>
  )
}

function Quality({ data }: { data: DashboardQuality }) {
  // Del periodo que trae la respuesta: al cambiar el selector, la cifra anterior sigue a la vista.
  const thisPeriod = periodName(data.period.type)

  if (data.versions.total === 0) {
    return (
      <div className="space-y-1">
        <p className="text-sm font-semibold">{`No hay versiones verificadas ${thisPeriod}.`}</p>
        <p className="text-[13px] text-muted-foreground">
          Cuando subas una versión, aquí verás qué responde el artista y cómo está el audio.
        </p>
      </div>
    )
  }

  return (
    <>
      <p className="-mt-3 text-xs text-placeholder">
        Cómo responden a tus versiones y qué se repite en el audio.
      </p>
      <div className={COLUMNS_CLASS}>
        <Reviews versions={data.versions} thisPeriod={thisPeriod} />
        <TechnicalReview check={data.technical_check} thisPeriod={thisPeriod} />
        <Problems data={data} thisPeriod={thisPeriod} />
      </div>
    </>
  )
}

interface ReviewsProps {
  versions: DashboardQuality['versions']
  thisPeriod: string
}

function Reviews({ versions, thisPeriod }: ReviewsProps) {
  const { total, approved, changes_requested, unanswered, without_comments } = versions
  const title = `Versiones que enviaste · ${thisPeriod}`
  const parts: DonutPart[] = [
    {
      ...GOOD,
      key: 'approved',
      label: 'Aprobadas',
      centerLabel: approved === 1 ? 'aprobada' : 'aprobadas',
      value: approved,
    },
    {
      ...BAD,
      key: 'changes_requested',
      label: 'Con cambios',
      centerLabel: 'con cambios',
      value: changes_requested,
      icon: RotateCcw,
    },
    {
      ...PENDING,
      key: 'unanswered',
      label: 'Sin respuesta',
      centerLabel: 'sin respuesta',
      value: unanswered,
      icon: Clock,
    },
  ]

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
      <DonutChart
        title={title}
        column="Respuesta"
        parts={parts}
        center={{ value: String(total), label: total === 1 ? 'versión' : 'versiones' }}
        partValue={(part) => String(part.value)}
      />
      <dl className="flex justify-between gap-2 border-t border-[#2e2e2e] pt-3 text-[13px]">
        <dt>Nadie comentó</dt>
        <dd className="font-semibold whitespace-nowrap tabular-nums">
          {`${without_comments} de ${total} · ${percentText(without_comments, total)}`}
        </dd>
      </dl>
    </div>
  )
}

interface TechnicalReviewProps {
  check: DashboardQuality['technical_check']
  thisPeriod: string
}

function TechnicalReview({ check, thisPeriod }: TechnicalReviewProps) {
  const { clean, with_problems, not_reviewed } = check
  const total = clean + with_problems + not_reviewed
  const title = `Revisión técnica del audio · ${thisPeriod}`

  // Con la dona se leería «0 % sin problemas», como si todas los tuvieran.
  if (clean + with_problems === 0) {
    return (
      <div className={BLOCK_CLASS}>
        <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
        <p className="text-sm text-muted-foreground">Ninguna versión revisada todavía.</p>
      </div>
    )
  }

  const parts: DonutPart[] = [
    {
      ...GOOD,
      key: 'clean',
      label: 'Sin problemas',
      centerLabel: 'sin problemas',
      value: clean,
    },
    {
      ...BAD,
      key: 'with_problems',
      label: 'Con problemas',
      centerLabel: 'con problemas',
      value: with_problems,
      icon: TriangleAlert,
    },
    {
      ...PENDING,
      key: 'not_reviewed',
      label: 'Sin revisar',
      centerLabel: 'sin revisar',
      value: not_reviewed,
      icon: CircleMinus,
    },
  ]

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
      <DonutChart
        title={title}
        column="Resultado"
        parts={parts}
        center={{ value: percentText(clean, total), label: 'sin problemas' }}
        partValue={(part) => percentText(part.value, total)}
      />
      <p className="text-xs text-placeholder">
        «Sin revisar»: el análisis no terminó o la canción es muy larga.
      </p>
    </div>
  )
}

function Problems({ data, thisPeriod }: { data: DashboardQuality; thisPeriod: string }) {
  const { technical_check, problems, thresholds } = data
  const reviewed = technical_check.clean + technical_check.with_problems
  const title = `Problemas más comunes · ${thisPeriod}`

  if (reviewed === 0) {
    return (
      <div className={BLOCK_CLASS}>
        <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
        <p className="text-sm text-muted-foreground">
          {`Todavía no hay versiones revisadas ${thisPeriod}.`}
        </p>
      </div>
    )
  }

  // La barra más larga es la del problema más repetido, no el total de revisadas.
  const most = Math.max(...problems.map((problem) => problem.versions))

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>{title}</h3>
      <p className="text-xs text-placeholder">
        {`De ${plural(reviewed, 'versión revisada', 'versiones revisadas')}`}
      </p>
      {technical_check.with_problems === 0 ? (
        <p className="text-[13px]">Ninguna versión revisada tiene problemas.</p>
      ) : (
        <table className="w-full text-[13px]">
          <caption className="sr-only">{title}</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Problema</th>
              <th scope="col">Versiones</th>
            </tr>
          </thead>
          <tbody>
            {problems.map(({ type, versions }) => (
              <tr key={type}>
                <th scope="row" className="w-[126px] py-1.5 text-left font-normal">
                  {PROBLEM_LABELS[type]}
                </th>
                <td className="py-1.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      data-testid="barra-problema"
                      className="h-2 flex-1 overflow-hidden rounded-[4px] bg-[#2e2e2e]"
                    >
                      <div
                        className="h-full rounded-[4px] bg-warning"
                        style={{ width: `${(versions / most) * 100}%` }}
                      />
                    </div>
                    <span className="min-w-[18px] text-right font-semibold tabular-nums">
                      {versions}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-xs text-placeholder">{problemsNote(thresholds)}</p>
    </div>
  )
}
