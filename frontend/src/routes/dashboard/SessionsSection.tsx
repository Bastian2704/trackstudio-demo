import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { ecuadorDay } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import { capitalize, dayNumber, timeRange } from '../sessions/calendar'
import type { SessionAttendance } from '../sessions/sessionApi'
import AttendanceBadge from './AttendanceBadge'
import {
  sessionsQuery,
  type DashboardSessions,
  type PeriodType,
  type TodaySession,
} from './dashboardApi'
import { longWeekday, NUMBER, periodName } from './kpiTexts'
import SectionError from './SectionError'
import { calendarDayPath } from './todayTexts'

const COLUMNS_CLASS =
  'grid gap-8 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_252px_232px] [&>:first-child]:md:col-span-2 [&>:first-child]:xl:col-span-1'
const BLOCK_TITLE_CLASS = 'text-[13px] font-semibold text-muted-foreground'

const ATTENDANCE: { key: SessionAttendance; label: string; color: string }[] = [
  { key: 'asistira', label: 'Vienen', color: 'bg-success' },
  { key: 'no_asistira', label: 'No vienen', color: 'bg-destructive' },
  { key: 'sin_responder', label: 'No confirman', color: 'bg-[#77738a]' },
]

export default function SessionsSection({ period }: { period: PeriodType }) {
  const query = useQuery(sessionsQuery(period))

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar tus sesiones."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    // Del periodo que trae la respuesta: al cambiar el selector, la cifra anterior sigue a la vista.
    const thisPeriod = periodName(query.data.period.type)
    body = (
      <>
        <p className="-mt-3 text-xs text-placeholder">
          Quién viene hoy y cuánto se usa el estudio.
        </p>
        <div className={COLUMNS_CLASS}>
          <Agenda sessions={query.data.today} today={ecuadorDay(query.data.generated_at)} />
          <Figures data={query.data} thisPeriod={thisPeriod} />
          <Attendance counts={query.data.attendance} thisPeriod={thisPeriod} />
        </div>
      </>
    )
  }

  return (
    <section
      aria-label="Sesiones"
      aria-busy={query.isPending || query.isPlaceholderData || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">Sesiones</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={COLUMNS_CLASS}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-40 animate-pulse rounded bg-placeholder/15" />
      ))}
    </div>
  )
}

function Agenda({ sessions, today }: { sessions: TodaySession[]; today: string }) {
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className={BLOCK_TITLE_CLASS}>{`Hoy · ${longWeekday(today)} ${dayNumber(today)}`}</h3>
        {/* El margen negativo da 44 px de área de toque sin separar el título de la lista. */}
        <Link
          to="/sesiones"
          className="-my-3 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-accent-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          Ver calendario
        </Link>
      </div>
      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tienes sesiones hoy.</p>
      ) : (
        <ul>
          {sessions.map((session) => (
            <li key={session.id} className="border-t border-[#2e2e2e]">
              {/* Los {' '} separan los textos para el lector de pantalla. */}
              <Link
                to={calendarDayPath(session.starts_at)}
                className="flex min-h-11 items-center gap-3 py-3 hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="shrink-0 text-[13px] font-semibold text-accent-foreground tabular-nums">
                  {timeRange(session)}
                </span>{' '}
                <span className="min-w-0 flex-1 space-y-1 break-words">
                  <span className="block text-sm font-semibold">{`«${session.production.name}»`}</span>{' '}
                  <span className="block text-xs text-muted-foreground">{session.artist.name}</span>
                </span>{' '}
                <AttendanceBadge session={session} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Figures({ data, thisPeriod }: { data: DashboardSessions; thisPeriod: string }) {
  const { this_week, pending_requests, weekly_average, studio_hours } = data

  return (
    <dl className="grid grid-cols-2 content-start gap-3">
      <Figure
        label="Esta semana"
        value={NUMBER.format(this_week)}
        unit={this_week === 1 ? 'confirmada' : 'confirmadas'}
      />
      <Figure
        label="Por responder"
        value={NUMBER.format(pending_requests)}
        unit={pending_requests === 1 ? 'solicitud' : 'solicitudes'}
        highlight={pending_requests > 0}
      />
      <Figure label="Por semana" value={NUMBER.format(weekly_average)} unit="media de 4 semanas" />
      <Figure
        label={capitalize(thisPeriod)}
        value={`${NUMBER.format(studio_hours)} h`}
        unit="de estudio"
      />
    </dl>
  )
}

interface FigureProps {
  label: string
  value: string
  unit: string
  highlight?: boolean
}

function Figure({ label, value, unit, highlight = false }: FigureProps) {
  return (
    <div className="min-w-0 space-y-1 rounded-[8px] border border-[#2e2e2e] bg-background px-3.5 py-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="space-y-1">
        <span className={cn('block text-2xl font-bold tabular-nums', highlight && 'text-warning')}>
          {value}
        </span>{' '}
        <span className="block text-xs text-placeholder">{unit}</span>
      </dd>
    </div>
  )
}

interface AttendanceProps {
  counts: DashboardSessions['attendance']
  thisPeriod: string
}

function Attendance({ counts, thisPeriod }: AttendanceProps) {
  const total = ATTENDANCE.reduce((sum, { key }) => sum + counts[key], 0)

  return (
    <div className="min-w-0 space-y-3">
      <h3 className={BLOCK_TITLE_CLASS}>{`¿Confirman que vienen? · ${thisPeriod}`}</h3>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">
          {`No hay sesiones confirmadas ${thisPeriod}.`}
        </p>
      ) : (
        <>
          <div aria-hidden="true" data-testid="barra-asistencia" className="flex h-3 gap-0.5">
            {ATTENDANCE.filter(({ key }) => counts[key] > 0).map(({ key, color }) => (
              <div
                key={key}
                className={cn('basis-0 rounded-[2px]', color)}
                style={{ flexGrow: counts[key] }}
              />
            ))}
          </div>
          <dl className="space-y-3 text-[13px]">
            {ATTENDANCE.map(({ key, label, color }) => (
              <div key={key} className="flex items-center gap-2">
                <dt className="flex flex-1 items-center gap-2">
                  <span aria-hidden="true" className={cn('size-2.5 rounded-[3px]', color)} />
                  {label}
                </dt>
                {/* Cada porcentaje se redondea solo: la suma puede dar 99 o 101. */}
                <dd className="font-semibold tabular-nums">
                  {`${counts[key]} · ${Math.round((counts[key] / total) * 100)} %`}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  )
}
