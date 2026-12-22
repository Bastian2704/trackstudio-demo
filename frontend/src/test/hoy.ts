import type {
  DashboardSessions,
  DashboardToday,
  PendingTask,
  PeriodRange,
  PeriodType,
  TodaySession,
} from '@/routes/dashboard/dashboardApi'

/*
 * TS-107 — dobles de GET /api/v1/dashboard/today y /sessions (spec frontend
 * TS-107 §4; contrato en la spec backend TS-107 §3.5 y §3.6). Son los datos del
 * marco 51, con hoy el lunes 14 de diciembre de 2026 a las 10:42 en UTC-5.
 */
export const URL_HOY = '/api/v1/dashboard/today'
export const URL_SESIONES = '/api/v1/dashboard/sessions'

const GENERADA = '2026-12-14T15:42:00+00:00'

const PERIODOS: Record<PeriodType, PeriodRange> = {
  month: { type: 'month', start: '2026-12-01', end: '2026-12-31' },
  week: { type: 'week', start: '2026-12-14', end: '2026-12-20' },
}

const ANA = { id: 'art-1', name: 'Ana Vega' }
const PUMAS = { id: 'art-p', name: 'Los Pumas' }
const LUNA = { id: 'art-l', name: 'Luna Rivera' }
const DUO = { id: 'art-d', name: 'Dúo Sal' }

const RAICES = { id: 'prod-r', name: 'Raíces' }
const NEON = { id: 'prod-n', name: 'Neón' }
const MAREA = { id: 'prod-m', name: 'Marea alta' }
const LUZ = { id: 'prod-l', name: 'Luz' }

export const VENCIDA = {
  type: 'delivery',
  production: RAICES,
  artist: ANA,
  state: 'overdue',
  due_date: '2026-12-12',
  // Con fin estimado: el texto lo decide `state`.
  estimated_finish: '2026-12-28',
  songs_total: 9,
  songs_pending: 2,
} satisfies PendingTask

export const NO_LLEGA = {
  type: 'delivery',
  production: NEON,
  artist: PUMAS,
  state: 'late',
  due_date: '2026-12-16',
  estimated_finish: '2026-12-28',
  songs_total: 5,
  songs_pending: 2,
} satisfies PendingTask

export const SIN_RESPUESTA = {
  type: 'review_overdue',
  production: MAREA,
  artist: LUNA,
  song: { id: 'song-m', name: 'Mar adentro' },
  version_number: 2,
  waiting_since: '2026-12-10T14:00:00+00:00',
} satisfies PendingTask

export const CAMBIOS = {
  type: 'changes_requested',
  production: NEON,
  artist: PUMAS,
  song: { id: 'song-f', name: 'Faro' },
  version_number: 3,
  decided_at: '2026-12-12T15:00:00+00:00',
} satisfies PendingTask

// De 19:00 a 21:00 de hoy en Ecuador: en UTC ya es el día 15.
export const SOLICITUD_HOY = {
  type: 'session_request',
  production: LUZ,
  artist: DUO,
  session: {
    id: 'ses-l',
    starts_at: '2026-12-15T00:00:00+00:00',
    ends_at: '2026-12-15T02:00:00+00:00',
  },
} satisfies PendingTask

export const SOLICITUD_JUEVES = {
  type: 'session_request',
  production: NEON,
  artist: PUMAS,
  session: {
    id: 'ses-j',
    starts_at: '2026-12-17T20:00:00+00:00',
    ends_at: '2026-12-17T23:00:00+00:00',
  },
} satisfies PendingTask

export const INVITACION = {
  type: 'invitation_expired',
  production: { id: 'prod-t', name: 'Primera toma' },
  artist: { id: 'art-m', name: 'Marco Ríos' },
  expired_at: '2026-12-11T15:00:00+00:00',
} satisfies PendingTask

export const PENDIENTES: PendingTask[] = [
  VENCIDA,
  NO_LLEGA,
  SIN_RESPUESTA,
  CAMBIOS,
  SOLICITUD_HOY,
  SOLICITUD_JUEVES,
  INVITACION,
]

/** `n` pendientes distintos: «Canción 1» v1, «Canción 2» v1… */
export function muchos(n: number): PendingTask[] {
  return Array.from({ length: n }, (_, i) => ({
    ...CAMBIOS,
    song: { id: `song-${i + 1}`, name: `Canción ${i + 1}` },
    version_number: 1,
  }))
}

const ESPERAS: Record<PeriodType, DashboardToday['waiting']> = {
  month: {
    artist: { hours: 31.4, inputs: 30, share: 62 },
    producer: { hours: 19.2, inputs: 18, share: 38 },
  },
  week: {
    artist: { hours: 20, inputs: 4, share: 67 },
    producer: { hours: 10, inputs: 2, share: 33 },
  },
}

export function hoy(
  cambios: Partial<DashboardToday> = {},
  periodo: PeriodType = 'month',
): DashboardToday {
  return {
    period: PERIODOS[periodo],
    pending: PENDIENTES,
    waiting: ESPERAS[periodo],
    generated_at: GENERADA,
    ...cambios,
  }
}

export const SESION: TodaySession = {
  id: 'ses-n',
  production: NEON,
  artist: PUMAS,
  starts_at: '2026-12-14T15:00:00+00:00',
  ends_at: '2026-12-14T18:00:00+00:00',
  status: 'confirmada',
  artist_attendance: 'asistira',
}

export const AGENDA: TodaySession[] = [
  SESION,
  {
    id: 'ses-r',
    production: RAICES,
    artist: ANA,
    starts_at: '2026-12-14T21:00:00+00:00',
    ends_at: '2026-12-14T23:00:00+00:00',
    status: 'confirmada',
    artist_attendance: 'sin_responder',
  },
  {
    ...SOLICITUD_HOY.session,
    production: LUZ,
    artist: DUO,
    status: 'solicitada',
    artist_attendance: 'sin_responder',
  },
]

export function sesionesHoy(
  cambios: Partial<DashboardSessions> = {},
  periodo: PeriodType = 'month',
): DashboardSessions {
  return {
    period: PERIODOS[periodo],
    today: AGENDA,
    this_week: 7,
    pending_requests: 2,
    weekly_average: 5.5,
    studio_hours: periodo === 'week' ? 21.5 : 64,
    attendance:
      periodo === 'week'
        ? { sin_responder: 1, asistira: 5, no_asistira: 1 }
        : { sin_responder: 4, asistira: 14, no_asistira: 2 },
    generated_at: GENERADA,
    ...cambios,
  }
}
