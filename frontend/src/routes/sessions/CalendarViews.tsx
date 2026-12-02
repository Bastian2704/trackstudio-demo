import { useEffect, useRef, type CSSProperties } from 'react'

import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { dayNumber, fullDay, piecesOfDay, sessionLabel, shortWeekday, type View } from './calendar'
import type { StudioSession } from './sessionApi'

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)
const HOUR_PX = 48
const SCROLL_TO_HOUR = 8

interface CardProps {
  session: StudioSession
  onOpen: (session: StudioSession) => void
  /** Una sola línea, para sesiones cortas en semana y día. */
  compact?: boolean
  className?: string
  style?: CSSProperties
}

function SessionCard({ session, onOpen, compact, className, style }: CardProps) {
  const cancelled = session.status === 'cancelada'
  return (
    <button
      type="button"
      aria-label={sessionLabel(session)}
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

interface ViewProps {
  view: View
  day: string
  days: string[]
  sessions: StudioSession[]
  onOpen: (session: StudioSession) => void
  /** Alta desde un día, o desde una hora en semana y día. */
  onCreate: (day: string, hour?: number) => void
}

const SLOT_CLASS = 'absolute cursor-pointer hover:bg-accent/40'

export default function CalendarView(props: ViewProps) {
  return props.view === 'mes' ? <MonthView {...props} /> : <TimeGrid {...props} />
}

// Cada sesión aparece solo en el día en que empieza.
function MonthView({ day, days, sessions, onOpen, onCreate }: ViewProps) {
  const month = day.slice(0, 7)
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
          {/* Atajo de ratón; con teclado está «Nueva sesión» de la cabecera. */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Nueva sesión el ${fullDay(d)}`}
            onClick={() => onCreate(d)}
            className={cn(SLOT_CLASS, 'inset-0')}
          />
          <span className="pointer-events-none relative block px-1 text-xs">{dayNumber(d)}</span>
          {sessions
            .filter((s) => ecuadorDay(s.starts_at) === d)
            .map((s) => (
              <SessionCard key={s.id} session={s} onOpen={onOpen} className="relative" />
            ))}
        </div>
      ))}
    </div>
  )
}

// Semana y día: una columna por día con las sesiones colocadas por su hora.
function TimeGrid({ view, days, sessions, onOpen, onCreate }: ViewProps) {
  const scroller = useRef<HTMLDivElement>(null)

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
                aria-label={`Nueva sesión el ${fullDay(d)} a las ${hour}`}
                onClick={() => onCreate(d, h)}
                style={{ top: h * HOUR_PX, height: HOUR_PX }}
                className={cn(
                  SLOT_CLASS,
                  'inset-x-0 border-t border-[#2e2e2e]/60 first:border-t-0',
                )}
              />
            ))}
            {piecesOfDay(sessions, d).map((piece) => (
              <SessionCard
                key={piece.session.id}
                session={piece.session}
                onOpen={onOpen}
                // height está en % de 1440 minutos; dos líneas caben desde unos 50.
                compact={piece.height * 14.4 < 50}
                className="absolute min-h-6"
                style={{
                  top: `${piece.top}%`,
                  height: `${piece.height}%`,
                  left: `${(piece.lane * 100) / piece.lanes}%`,
                  width: `${100 / piece.lanes}%`,
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
