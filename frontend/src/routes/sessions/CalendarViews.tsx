import { UserX } from 'lucide-react'
import { useEffect, useRef, type CSSProperties } from 'react'

import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import {
  capitalize,
  dayNumber,
  fullDay,
  HOURS,
  isAbsent,
  LEGEND,
  piecesOfDay,
  sessionLabel,
  shortWeekday,
  stateKey,
  tagOf,
  timeRange,
  type Display,
  type View,
} from './calendar'
import type { BusySlot, StudioSession } from './sessionApi'

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const HOUR_PX = 48
const SCROLL_TO_HOUR = 8

// Todos los fondos son opacos: uno translúcido deja pasar las líneas de la rejilla
// y la franja parece acabar en la primera hora.
const BUSY_CLASS =
  'border border-l-2 border-dashed [border-left-style:solid] border-border bg-background [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgb(255_255_255/0.05)_6px_12px)]'

// La barra izquierda dice el estado; el borde discontinuo, que aún no está confirmada.
const PENDING_CLASS = 'border border-l-2 border-dashed [border-left-style:solid] bg-background'

const STATE_CLASS: Record<string, string> = {
  confirmada:
    'border-l-2 border-accent-foreground bg-[color-mix(in_srgb,var(--accent-foreground)_10%,var(--background))]',
  solicitada: cn(PENDING_CLASS, 'border-accent-foreground/50 border-l-accent-foreground'),
  'horario-ocupado': cn(PENDING_CLASS, 'border-destructive/50 border-l-destructive'),
  'sin-confirmar': cn(
    PENDING_CLASS,
    'border-accent-foreground/50 border-l-accent-foreground opacity-60',
  ),
  cancelada: 'border-l-2 border-border bg-muted opacity-50',
  rechazada: 'border-l-2 border-destructive bg-muted opacity-60',
  ocupado: BUSY_CLASS,
}

// Una sola línea sin relleno vertical: una sesión de 20 minutos cabe sin invadir la siguiente.
const COMPACT_CLASS = 'py-0 leading-4'

// Estados cuyo título va en el color de acento.
const ACCENT_TITLE = ['confirmada', 'solicitada', 'sin-confirmar']

// Sábado o domingo; el día llega como AAAA-MM-DD.
const isWeekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())

const GRID_LINE = 'border-border/30'

const ABSENT_LABEL = 'No podrá asistir'

// La ausencia no es un estado de la sesión: va en su propio atributo y no cambia `data-estado`.
function AbsentIcon({ className }: { className?: string }) {
  return (
    <UserX
      aria-hidden="true"
      data-asistencia="no-asistira"
      className={cn('size-3 shrink-0 text-destructive', className)}
    />
  )
}

interface CardProps {
  session: StudioSession
  display: Display
  onOpen: (session: StudioSession) => void
  /** Una sola línea, para sesiones cortas en semana y día. */
  compact?: boolean
  className?: string
  style?: CSSProperties
}

function SessionCard({ session, display, onOpen, compact, className, style }: CardProps) {
  const key = stateKey(display)
  const absent = isAbsent(session)
  const tag = tagOf(display) ?? (absent ? ABSENT_LABEL : null)
  const icon = absent && <AbsentIcon className="mr-1 inline align-[-2px]" />
  const titleClass = cn('font-semibold', ACCENT_TITLE.includes(key) && 'text-accent-foreground')
  return (
    <button
      type="button"
      aria-label={sessionLabel(session, display)}
      data-estado={key}
      data-asistencia={absent ? 'no-asistira' : undefined}
      onClick={() => onOpen(session)}
      style={style}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-[2px] px-1.5 py-1 text-left text-xs hover:brightness-125',
        STATE_CLASS[key],
        (display === 'cancelada' || display === 'rechazada') && 'line-through',
        compact && COMPACT_CLASS,
        className,
      )}
    >
      {compact ? (
        <span className="block truncate">
          {icon}
          <span className={titleClass}>{`${ecuadorTime(session.starts_at)} `}</span>
          {`${session.production.name} · ${session.production.artist.name}`}
        </span>
      ) : (
        <>
          <span className={cn('block truncate', titleClass)}>
            {icon}
            {`${ecuadorTime(session.starts_at)} ${session.production.name}`}
          </span>
          <span className="block truncate text-muted-foreground">
            {tag && (
              <span
                className={cn(
                  'font-semibold',
                  display === 'horario ocupado' || display === 'rechazada' || absent
                    ? 'text-destructive'
                    : 'text-accent-foreground',
                )}
              >{`${tag} · `}</span>
            )}
            {session.production.artist.name}
          </span>
        </>
      )}
    </button>
  )
}

interface BusyProps {
  slot: BusySlot
  /** Mes: una línea con punto medio. Semana y día: dos líneas, o una si es corto. */
  layout: 'month' | 'grid' | 'compact'
  className?: string
  style?: CSSProperties
}

// Una sesión ajena: se ve su horario, pero no se abre.
function BusyBlock({ slot, layout, className, style }: BusyProps) {
  const range = timeRange(slot)
  return (
    <div
      role="note"
      aria-label={`Ocupado ${range}`}
      data-estado="ocupado"
      style={style}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-[2px] px-1.5 py-1 text-xs text-muted-foreground',
        BUSY_CLASS,
        layout === 'compact' && COMPACT_CLASS,
        className,
      )}
    >
      {layout === 'grid' ? (
        <>
          <span className="block truncate font-semibold">Ocupado</span>
          <span className="block truncate">{range}</span>
        </>
      ) : (
        <span className="block truncate">
          {layout === 'month' ? `Ocupado · ${range}` : `Ocupado ${range}`}
        </span>
      )}
    </div>
  )
}

type Entry = StudioSession | BusySlot

const isSession = (entry: Entry): entry is StudioSession => 'id' in entry

const byStart = (a: Entry, b: Entry) => Date.parse(a.starts_at) - Date.parse(b.starts_at)

interface ViewProps {
  view: View
  day: string
  days: string[]
  sessions: StudioSession[]
  busy: BusySlot[]
  /** El estado que muestra cada tarjeta: puede haber vencido o chocar con otra sesión. */
  stateOf: (session: StudioSession) => Display
  /** Día de hoy en Ecuador; sin datos todavía, ninguno. */
  today?: string
  /** «Nueva sesión» o «Solicitar sesión», según quién crea. */
  createLabel: string
  onOpen: (session: StudioSession) => void
  /** Alta desde un día, o desde una hora en semana y día. */
  onCreate: (day: string, hour?: number) => void
}

const SLOT_CLASS = 'absolute cursor-pointer hover:bg-accent/40'

// Recorta 2 px abajo para que dos sesiones seguidas no se vean como un solo bloque.
// Con el foco no se recorta, para que el contorno se vea entero.
const GRID_PIECE_CLASS =
  'absolute min-h-4 [clip-path:inset(0_0_2px_0_round_2px)] focus-visible:[clip-path:none]'

function StateSwatch({ display }: { display: Display | 'ocupado' }) {
  const key = stateKey(display)
  return (
    <li className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        data-estado={key}
        className={cn('size-3 rounded-[2px]', STATE_CLASS[key])}
      />
      {capitalize(display)}
    </li>
  )
}

// «Ocupado» solo lo ve el artista: el productor ve todas las sesiones.
export function Legend({ withBusy }: { withBusy: boolean }) {
  return (
    <ul
      aria-label="Leyenda"
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
    >
      {LEGEND.map((display) => (
        <StateSwatch key={display} display={display} />
      ))}
      <li className="flex items-center gap-1.5">
        <AbsentIcon />
        {ABSENT_LABEL}
      </li>
      {withBusy && <StateSwatch display="ocupado" />}
    </ul>
  )
}

export default function CalendarView(props: ViewProps) {
  return props.view === 'mes' ? <MonthView {...props} /> : <TimeGrid {...props} />
}

// Cada sesión o bloque aparece solo en el día en que empieza.
function MonthView({
  day,
  days,
  sessions,
  busy,
  stateOf,
  today,
  createLabel,
  onOpen,
  onCreate,
}: ViewProps) {
  const month = day.slice(0, 7)
  const entries = [...sessions, ...busy].sort(byStart)
  return (
    <div className="grid grid-cols-7 overflow-hidden rounded-[8px] border border-border bg-sidebar">
      {WEEKDAYS.map((name, i) => (
        <div
          key={name}
          className={cn(
            'border-b border-border bg-muted py-2 text-center text-xs font-bold tracking-[1.2px] uppercase',
            isWeekend(days[i]) && 'text-weekend',
          )}
        >
          <span aria-hidden="true" className="sm:hidden">
            {name.charAt(0)}
          </span>
          <span className="max-sm:sr-only">{name}</span>
        </div>
      ))}
      {days.map((d) => (
        <div
          key={d}
          role="group"
          aria-label={fullDay(d)}
          aria-current={d === today ? 'date' : undefined}
          className={cn(
            'relative min-h-[140px] space-y-2 border-b border-l p-2 lg:min-h-[180px] [&:nth-child(7n+1)]:border-l-0',
            GRID_LINE,
            isWeekend(d) && 'bg-muted/20',
            !d.startsWith(month) && 'bg-black/30',
          )}
        >
          {/* Atajo de ratón; con teclado está el botón de la cabecera. */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${createLabel} el ${fullDay(d)}`}
            onClick={() => onCreate(d)}
            className={cn(SLOT_CLASS, 'inset-0')}
          />
          <span
            className={cn(
              'pointer-events-none relative block text-xs font-bold',
              isWeekend(d) && 'text-weekend',
              d === today && 'text-accent-foreground',
              !d.startsWith(month) && 'opacity-50',
            )}
          >
            {dayNumber(d)}
          </span>
          {entries
            .filter((e) => ecuadorDay(e.starts_at) === d)
            .map((e, i) =>
              isSession(e) ? (
                <SessionCard
                  key={e.id}
                  session={e}
                  display={stateOf(e)}
                  onOpen={onOpen}
                  className="relative"
                />
              ) : (
                <BusyBlock key={`busy-${i}`} slot={e} layout="month" className="relative" />
              ),
            )}
        </div>
      ))}
    </div>
  )
}

// Semana y día: una columna por día con las sesiones colocadas por su hora.
function TimeGrid({
  view,
  days,
  sessions,
  busy,
  stateOf,
  today,
  createLabel,
  onOpen,
  onCreate,
}: ViewProps) {
  const scroller = useRef<HTMLDivElement>(null)
  // Los bloques ocupados entran en el reparto de carriles: una solicitud propia puede caer encima.
  const entries = [...sessions, ...busy].sort(byStart)

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = SCROLL_TO_HOUR * HOUR_PX
  }, [view])

  return (
    <div className="overflow-hidden rounded-[8px] border border-border bg-sidebar">
      <div className="flex border-b border-border bg-muted pl-14">
        {days.map((d) => (
          <div
            key={d}
            className={cn(
              'flex-1 py-2 text-center text-xs font-bold tracking-[1.2px] uppercase',
              isWeekend(d) && 'text-weekend',
              d === today && 'text-accent-foreground',
            )}
          >
            {`${shortWeekday(d)} ${dayNumber(d)}`}
          </div>
        ))}
      </div>
      <div ref={scroller} className="flex max-h-[600px] overflow-y-auto">
        <div className="w-14 shrink-0">
          {HOURS.map((hour) => (
            <div
              key={hour}
              style={{ height: HOUR_PX }}
              className="px-2 text-xs text-muted-foreground"
            >
              {hour}
            </div>
          ))}
        </div>
        {days.map((d) => (
          <div
            key={d}
            role="group"
            aria-label={fullDay(d)}
            aria-current={d === today ? 'date' : undefined}
            style={{ height: HOUR_PX * 24 }}
            className={cn('relative flex-1 border-l', GRID_LINE, isWeekend(d) && 'bg-muted/20')}
          >
            {HOURS.map((hour, h) => (
              <button
                key={hour}
                type="button"
                tabIndex={-1}
                aria-label={`${createLabel} el ${fullDay(d)} a las ${hour}`}
                onClick={() => onCreate(d, h)}
                style={{ top: h * HOUR_PX, height: HOUR_PX }}
                className={cn(SLOT_CLASS, 'inset-x-0 border-t first:border-t-0', GRID_LINE)}
              />
            ))}
            {piecesOfDay(entries, d).map((piece, i) => {
              const style = {
                top: `${piece.top}%`,
                height: `${piece.height}%`,
                left: `${(piece.lane * 100) / piece.lanes}%`,
                width: `${100 / piece.lanes}%`,
              }
              // height está en % de 1440 minutos; dos líneas caben desde unos 50.
              const compact = piece.height * 14.4 < 50
              const entry = piece.item
              return isSession(entry) ? (
                <SessionCard
                  key={entry.id}
                  session={entry}
                  display={stateOf(entry)}
                  onOpen={onOpen}
                  compact={compact}
                  className={GRID_PIECE_CLASS}
                  style={style}
                />
              ) : (
                <BusyBlock
                  key={`busy-${i}`}
                  slot={entry}
                  layout={compact ? 'compact' : 'grid'}
                  className={GRID_PIECE_CLASS}
                  style={style}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
