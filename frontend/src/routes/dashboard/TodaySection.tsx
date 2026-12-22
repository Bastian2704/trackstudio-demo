import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { ecuadorDay } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import {
  todayQuery,
  type DashboardToday,
  type PendingTask,
  type PeriodType,
  type WaitingSide,
} from './dashboardApi'
import { periodName } from './kpiTexts'
import PendingRow from './PendingRow'
import SectionError from './SectionError'
import { pendingKey, waitingText } from './todayTexts'

const VISIBLE_ROWS = 8

const COLUMNS_CLASS = 'grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-10'
const BLOCK_TITLE_CLASS = 'text-[13px] font-semibold text-muted-foreground'

export default function TodaySection({ period }: { period: PeriodType }) {
  const query = useQuery(todayQuery(period))

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar tus pendientes."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    const { pending, generated_at } = query.data
    body = (
      <>
        {pending.length > 0 && (
          <p className="-mt-3 text-xs text-placeholder">
            Lo que tienes pendiente y a quién se espera.
          </p>
        )}
        <div className={COLUMNS_CLASS}>
          <Pending tasks={pending} today={ecuadorDay(generated_at)} />
          <Waiting data={query.data} />
        </div>
      </>
    )
  }

  return (
    <section
      aria-label="Para hoy"
      aria-busy={query.isPending || query.isPlaceholderData || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">Para hoy</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={COLUMNS_CLASS}>
      <div className="space-y-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded bg-placeholder/15" />
        ))}
      </div>
      <div className="space-y-4">
        {[0, 1].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded bg-placeholder/15" />
        ))}
      </div>
    </div>
  )
}

function Pending({ tasks, today }: { tasks: PendingTask[]; today: string }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? tasks : tasks.slice(0, VISIBLE_ROWS)
  const hidden = tasks.length - VISIBLE_ROWS

  return (
    <div className="min-w-0 space-y-3">
      <h3 className={BLOCK_TITLE_CLASS}>{`Por hacer · ${tasks.length}`}</h3>
      {tasks.length === 0 ? (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">No tienes nada pendiente.</p>
          <p className="text-sm text-muted-foreground">
            Cuando algo necesite tu atención, aparecerá aquí.
          </p>
        </div>
      ) : (
        <ul>
          {visible.map((task) => (
            <PendingRow key={pendingKey(task)} task={task} today={today} />
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <div className="flex items-center justify-between gap-4 border-t border-[#2e2e2e] text-[13px]">
          {!expanded && <span className="text-placeholder">{`y ${hidden} más`}</span>}
          {/* Un solo botón que cambia de texto: el foco sigue en él al desplegar. */}
          <Button
            type="button"
            variant="ghost"
            className="ml-auto h-11 font-semibold text-accent-foreground"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Ver menos' : `Ver todos (${tasks.length})`}
          </Button>
        </div>
      )}
    </div>
  )
}

function Waiting({ data: { period, waiting } }: { data: DashboardToday }) {
  // Del periodo que trae la respuesta: al cambiar el selector, la cifra anterior sigue a la vista.
  const thisPeriod = periodName(period.type)
  const nobodyWaits = waiting.artist.hours === null && waiting.producer.hours === null

  return (
    <div className="min-w-0 space-y-4">
      <h3 className={BLOCK_TITLE_CLASS}>{`¿A quién se espera? · ${thisPeriod}`}</h3>
      {nobodyWaits ? (
        <p className="text-sm text-muted-foreground">
          {`Todavía no hay esperas que medir ${thisPeriod}.`}
        </p>
      ) : (
        <>
          <dl className="space-y-4">
            <WaitingRow label="Al artista" side={waiting.artist} barClass="bg-primary" />
            <WaitingRow label="A ti" side={waiting.producer} barClass="bg-accent-foreground" />
          </dl>
          <p className="text-xs text-placeholder">
            Tiempo medio que una canción pasa esperando a cada uno.
          </p>
        </>
      )}
    </div>
  )
}

interface WaitingRowProps {
  label: string
  side: WaitingSide
  barClass: string
}

function WaitingRow({ label, side, barClass }: WaitingRowProps) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-2 text-sm">
      <dt className="font-medium">{label}</dt>
      {/* `contents` deja la cifra junto a la etiqueta y la barra debajo, a todo el ancho. */}
      <dd className="contents">
        <span className="font-semibold">{waitingText(side)}</span>
        {side.share !== null && (
          <span
            aria-hidden="true"
            data-testid="barra-espera"
            className="col-span-2 h-2 overflow-hidden rounded-[4px] bg-[#2e2e2e]"
          >
            <span
              className={cn('block h-full rounded-[4px]', barClass)}
              style={{ width: `${side.share}%` }}
            />
          </span>
        )}
      </dd>
    </div>
  )
}
