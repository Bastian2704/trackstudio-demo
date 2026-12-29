import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Calendar, CircleAlert, Clock, Info, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { ecuadorDay } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import {
  fetchDashboardDeliveries,
  type DashboardDeliveries,
  type Delivery,
  type DeliveryBucket,
} from './dashboardApi'
import DeliveryDialog from './DeliveryDialog'
import DeliveryStateBadge from './DeliveryStateBadge'
import { BUCKET_LABELS, dueText, paceText, progressText, undatedText } from './deliveryTexts'
import SectionError from './SectionError'

const VISIBLE_ROWS = 5

const COUNTERS: { bucket: DeliveryBucket; icon: LucideIcon; iconClass: string }[] = [
  { bucket: 'overdue', icon: CircleAlert, iconClass: 'text-destructive' },
  { bucket: 'two_days', icon: Clock, iconClass: 'text-[#fb923c]' },
  { bucket: 'this_week', icon: Calendar, iconClass: 'text-warning' },
  { bucket: 'later', icon: ArrowRight, iconClass: 'text-muted-foreground' },
]

const LINK_CLASS =
  'text-sm font-semibold text-accent-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring'

export default function DeliveriesSection() {
  const query = useQuery({
    queryKey: ['dashboard', 'deliveries'],
    queryFn: fetchDashboardDeliveries,
    // Las canciones se aprueban en otras pantallas: al volver se pide de nuevo.
    staleTime: 0,
  })

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar tus entregas."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    const { productions, undated } = query.data
    body = (
      <>
        {productions.length === 0 ? <Empty /> : <Deliveries data={query.data} />}
        {undated.length > 0 && (
          <p className="text-xs break-words text-placeholder">{undatedText(undated)}</p>
        )}
      </>
    )
  }

  return (
    <section
      aria-label="Entregas"
      aria-busy={query.isPending || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">Entregas</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded bg-placeholder/15" />
        ))}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-10 animate-pulse rounded bg-placeholder/15" />
      ))}
    </div>
  )
}

function Empty() {
  return (
    <div className="space-y-1.5 py-3">
      <p className="text-sm font-semibold">No tienes entregas pendientes.</p>
      <p className="text-sm text-muted-foreground">
        Ponle fecha de entrega a una producción y aquí verás si llegas a tiempo.
      </p>
      <Link to="/producciones" className={cn(LINK_CLASS, 'inline-block py-1')}>
        Ir a Producciones
      </Link>
    </div>
  )
}

function Deliveries({ data }: { data: DashboardDeliveries }) {
  const [filter, setFilter] = useState<DeliveryBucket | null>(null)
  const [expanded, setExpanded] = useState(false)
  const activeCounter = useRef<HTMLButtonElement>(null)

  const today = ecuadorDay(data.generated_at)
  const matching = filter ? data.productions.filter((p) => p.bucket === filter) : data.productions
  const visible = expanded ? matching : matching.slice(0, VISIBLE_ROWS)
  const hidden = matching.length - VISIBLE_ROWS

  function changeFilter(next: DeliveryBucket | null) {
    setFilter(next)
    setExpanded(false)
  }

  function clearFilter() {
    // El botón desaparece al pulsarlo: sin esto, el foco se perdería.
    activeCounter.current?.focus()
    changeFilter(null)
  }

  return (
    <>
      <p className="-mt-3 text-xs text-placeholder">
        Qué vence y si llegas, al ritmo al que se aprueban las canciones.
      </p>

      <div
        role="group"
        aria-label="Filtrar por plazo"
        className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3"
      >
        {COUNTERS.map(({ bucket, icon: Icon, iconClass }) => (
          <button
            key={bucket}
            ref={filter === bucket ? activeCounter : undefined}
            type="button"
            aria-pressed={filter === bucket}
            onClick={() => changeFilter(filter === bucket ? null : bucket)}
            className="flex min-h-16 items-center gap-2 rounded-[8px] border border-[#2e2e2e] bg-background px-2.5 py-2 text-left text-[13px] font-medium text-muted-foreground hover:border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-accent-foreground aria-pressed:bg-[#947dff24] aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:inset-ring aria-pressed:inset-ring-accent-foreground xl:gap-3 xl:px-3.5"
          >
            <Icon aria-hidden="true" className={cn('size-5 shrink-0', iconClass)} />
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {data.counts[bucket]}
            </span>{' '}
            <span className="min-w-0">{BUCKET_LABELS[bucket]}</span>
          </button>
        ))}
      </div>

      <div className="flex min-h-11 items-center justify-between gap-3 text-[13px] font-semibold">
        <p role="status" className="text-muted-foreground">
          {`${filter ? BUCKET_LABELS[filter] : 'Todas'} · ${matching.length}`}
        </p>
        {filter && (
          <button type="button" onClick={clearFilter} className={cn(LINK_CLASS, 'min-h-11')}>
            Quitar filtro
          </button>
        )}
      </div>

      {matching.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguna producción en este plazo.</p>
      ) : (
        <ul>
          {visible.map((delivery) => (
            <DeliveryRow key={delivery.id} delivery={delivery} rules={data.rules} today={today} />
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
            {expanded ? 'Ver menos' : 'Ver todas'}
          </Button>
        </div>
      )}
    </>
  )
}

interface RowProps {
  delivery: Delivery
  rules: DashboardDeliveries['rules']
  today: string
}

function DeliveryRow({ delivery, rules, today }: RowProps) {
  const infoRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  return (
    // El enlace «Abrir» se estira hasta este <li>: nada entre los dos puede ser `relative`.
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-[#2e2e2e] py-3.5 [grid-template-areas:'name_state'_'dates_progress'_'dates_open'] hover:bg-accent/50 xl:grid-cols-[minmax(0,1fr)_140px_180px_140px_auto] xl:items-center xl:gap-x-4 xl:py-3 xl:[grid-template-areas:'name_progress_dates_state_open']">
      <div className="space-y-1 break-words [grid-area:name]">
        <p className="text-sm font-semibold">{`«${delivery.name}»`}</p>
        <p className="text-xs text-muted-foreground">{delivery.artist.name}</p>
      </div>
      <p className="text-right text-[13px] font-medium tabular-nums [grid-area:progress] xl:text-left">
        {progressText(delivery)}
      </p>
      <div className="space-y-1 [grid-area:dates]">
        <p
          className={cn(
            'text-[13px] font-medium',
            delivery.bucket === 'overdue' && 'text-destructive',
          )}
        >
          {dueText(delivery, today)}
        </p>
        <p className="text-xs text-placeholder">{paceText(delivery, today)}</p>
      </div>
      <div className="flex items-center justify-end gap-1 self-start [grid-area:state] xl:justify-between xl:self-center">
        <DeliveryStateBadge state={delivery.state} />
        <button
          ref={infoRef}
          type="button"
          aria-label={`Cómo sale la fecha de «${delivery.name}»`}
          onClick={() => setOpen(true)}
          className="relative z-10 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Info aria-hidden="true" className="size-4" />
        </button>
      </div>
      <Link
        to={`/producciones/${delivery.id}/editar`}
        aria-label={`Abrir «${delivery.name}»`}
        className="justify-self-end text-sm font-semibold text-accent-foreground outline-none [grid-area:open] after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
      >
        Abrir
      </Link>

      <DeliveryDialog
        delivery={delivery}
        rules={rules}
        today={today}
        open={open}
        onOpenChange={setOpen}
        returnFocus={infoRef}
      />
    </li>
  )
}
