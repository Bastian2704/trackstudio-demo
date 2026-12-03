import { useEffect, useRef, type CSSProperties } from 'react'

import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import {
  dayNumber,
  fullDay,
  HOURS,
  piecesOfDay,
  shortWeekday,
  timeRange,
  type View,
} from './calendar'
import type { BusySlot, StudioSession } from './sessionApi'

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const HOUR_PX = 48
const SCROLL_TO_HOUR = 8

interface CardProps {
  session: StudioSession
  label: string
  onOpen: (session: StudioSession) => void
  /** Una sola línea, para sesiones cortas en semana y día. */
  compact?: boolean
  className?: string
  style?: CSSProperties
}

function SessionCard({ session, label, onOpen, compact, className, style }: CardProps) {
  const cancelled = session.status === 'cancelada'
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => onOpen(session)}
      style={style}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-[4px] border border-[#2e2e2e] bg-muted px-2 py-1 text-left text-xs hover:bg-accent',
        cancelled && 'line-through opacity-50',
        className,
      )}
    >
      {compact ? (
        <span className="block truncate">
          <span className="font-semibold">{`${ecuadorTime(session.starts_at)} `}</span>
          {`${session.production.name} · ${session.production.artist.name}`}
        </span>
      ) : (
        <>
          <span className="block truncate font-semibold">
            {`${ecuadorTime(session.starts_at)} ${session.production.name}`}
          </span>
          <span className="block truncate text-muted-foreground">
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
      style={style}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-[4px] border border-dashed border-[#2e2e2e] px-2 py-1 text-xs text-muted-foreground',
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
  /** Nombre accesible de cada tarjeta, con su estado visible. */
  labelOf: (session: StudioSession) => string
  /** «Nueva sesión» o «Solicitar sesión», según quién crea. */
  createLabel: string
  onOpen: (session: StudioSession) => void
  /** Alta desde un día, o desde una hora en semana y día. */
  onCreate: (day: string, hour?: number) => void
}

const SLOT_CLASS = 'absolute cursor-pointer hover:bg-accent/40'

export default function CalendarView(props: ViewProps) {
  return props.view === 'mes' ? <MonthView {...props} /> : <TimeGrid {...props} />
}

// Cada sesión o bloque aparece solo en el día en que empieza.
function MonthView({
  day,
  days,
  sessions,
  busy,
  labelOf,
  createLabel,
  onOpen,
  onCreate,
}: ViewProps) {
  const month = day.slice(0, 7)
  const entries = [...sessions, ...busy].sort(byStart)
  return (
    <div className="grid grid-cols-7 overflow-hidden rounded-[8px] border border-[#2e2e2e]">
      {WEEKDAYS.map((name) => (
        <div
          key={name}
          className="border-b border-[#2e2e2e] px-2 py-2 text-xs font-semibold text-muted-foreground"
        >
          {name}
        </div>
      ))}
      {days.map((d) => (
        <div
          key={d}
          role="group"
          aria-label={fullDay(d)}
          className={cn(
            'relative min-h-28 space-y-1 border-b border-l border-[#2e2e2e] p-1 [&:nth-child(7n+1)]:border-l-0',
            !d.startsWith(month) && 'opacity-50',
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
          <span className="pointer-events-none relative block px-1 text-xs">{dayNumber(d)}</span>
          {entries
            .filter((e) => ecuadorDay(e.starts_at) === d)
            .map((e, i) =>
              isSession(e) ? (
                <SessionCard
                  key={e.id}
                  session={e}
                  label={labelOf(e)}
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
  labelOf,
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
    <div className="overflow-hidden rounded-[8px] border border-[#2e2e2e]">
      <div className="flex border-b border-[#2e2e2e] pl-14">
        {days.map((d) => (
          <div key={d} className="flex-1 px-2 py-2 text-xs font-semibold text-muted-foreground">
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
            style={{ height: HOUR_PX * 24 }}
            className="relative flex-1 border-l border-[#2e2e2e]"
          >
            {HOURS.map((hour, h) => (
              <button
                key={hour}
                type="button"
                tabIndex={-1}
                aria-label={`${createLabel} el ${fullDay(d)} a las ${hour}`}
                onClick={() => onCreate(d, h)}
                style={{ top: h * HOUR_PX, height: HOUR_PX }}
                className={cn(
                  SLOT_CLASS,
                  'inset-x-0 border-t border-[#2e2e2e]/60 first:border-t-0',
                )}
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
                  label={labelOf(entry)}
                  onOpen={onOpen}
                  compact={compact}
                  className="absolute min-h-6"
                  style={style}
                />
              ) : (
                <BusyBlock
                  key={`busy-${i}`}
                  slot={entry}
                  layout={compact ? 'compact' : 'grid'}
                  className="absolute min-h-6"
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
