import type { DashboardDeliveries, Delivery } from '@/routes/dashboard/dashboardApi'

/*
 * TS-106 — doble de GET /api/v1/dashboard/deliveries (spec frontend TS-106 §4;
 * contrato en la spec backend TS-106 §3.4). Son las entregas del marco 44, con
 * hoy el 14 de diciembre de 2026 a las 10:42 en UTC-5.
 */
export const URL_ENTREGAS = '/api/v1/dashboard/deliveries'

type Cambios = Partial<Omit<Delivery, 'forecast'>> & { forecast?: Partial<Delivery['forecast']> }

const NEON: Delivery = {
  id: 'prod-n',
  name: 'Neón',
  artist: { id: 'art-p', name: 'Los Pumas' },
  due_date: '2026-12-16',
  bucket: 'two_days',
  state: 'late',
  songs_total: 5,
  songs_approved: 3,
  songs_pending: 2,
  forecast: {
    days_elapsed: 21,
    pace_per_week: 1,
    estimated_finish: '2026-12-28',
    days_from_due: 12,
  },
}

/** Una producción: «Neón» con los cambios del caso. */
export function entrega({ forecast, ...cambios }: Cambios = {}): Delivery {
  return { ...NEON, ...cambios, forecast: { ...NEON.forecast, ...forecast } }
}

export const SIN_PROYECCION = { pace_per_week: null, estimated_finish: null, days_from_due: null }

/*
 * En el orden del servidor (por estado). «Luz» vence antes que «Neón», así que
 * ordenar por fecha en el cliente lo cambia.
 */
export const PRODUCCIONES: Delivery[] = [
  entrega({
    id: 'prod-r',
    name: 'Raíces',
    artist: { id: 'art-1', name: 'Ana Vega' },
    due_date: '2026-12-12',
    bucket: 'overdue',
    state: 'overdue',
    songs_total: 9,
    songs_approved: 7,
    forecast: { days_elapsed: 49, days_from_due: 16 },
  }),
  entrega(),
  entrega({
    id: 'prod-m',
    name: 'Marea alta',
    artist: { id: 'art-l', name: 'Luna Rivera' },
    due_date: '2026-12-21',
    bucket: 'this_week',
    state: 'tight',
    songs_total: 7,
    songs_approved: 6,
    songs_pending: 1,
    forecast: { days_elapsed: 42, estimated_finish: '2026-12-21', days_from_due: 0 },
  }),
  entrega({
    id: 'prod-e',
    name: 'Ecos del Puerto',
    artist: { id: 'art-2', name: 'Mateo Salas' },
    due_date: '2027-01-15',
    bucket: 'later',
    state: 'on_time',
    songs_total: 6,
    songs_approved: 4,
    forecast: { days_elapsed: 28, days_from_due: -18 },
  }),
  entrega({
    id: 'prod-l',
    name: 'Luz',
    artist: { id: 'art-d', name: 'Dúo Sal' },
    due_date: '2026-12-15',
    state: 'insufficient_data',
    songs_total: 1,
    songs_approved: 0,
    songs_pending: 1,
    forecast: { days_elapsed: 5, ...SIN_PROYECCION },
  }),
  entrega({
    id: 'prod-c',
    name: 'Cartas al mar',
    artist: { id: 'art-d', name: 'Dúo Sal' },
    due_date: '2027-01-23',
    bucket: 'later',
    state: 'insufficient_data',
    songs_total: 2,
    songs_approved: 1,
    songs_pending: 1,
    forecast: { days_elapsed: 12, ...SIN_PROYECCION },
  }),
]

export function entregas(cambios: Partial<DashboardDeliveries> = {}): DashboardDeliveries {
  return {
    counts: { overdue: 1, two_days: 2, this_week: 1, later: 2 },
    productions: PRODUCCIONES,
    undated: [{ id: 'prod-d', name: 'Demo acústica' }],
    rules: { min_approvals: 2, min_days: 7, tight_days: 2 },
    generated_at: '2026-12-14T15:42:00+00:00',
    ...cambios,
  }
}
