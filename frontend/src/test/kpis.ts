import { vi } from 'vitest'

import type {
  DashboardKpis,
  IndicatorDetail,
  IndicatorId,
  KpiIndicator,
  PeriodRange,
  PeriodType,
} from '@/routes/dashboard/dashboardApi'
import { problema, simularApi, type PeticionRegistrada, type RespuestaSimulada } from '@/test/api'
import { calidad, URL_CALIDAD } from '@/test/calidad'
import { entregas, URL_ENTREGAS } from '@/test/entregas'
import { estudio, formatos, URL_ESTUDIO, URL_FORMATOS } from '@/test/estudio'
import { hoy, sesionesHoy, URL_HOY, URL_SESIONES } from '@/test/hoy'

/*
 * TS-105 — dobles del dashboard nuevo (spec frontend TS-105 §4).
 *
 * `kpis()` es la respuesta de GET /api/v1/dashboard/kpis del marco 39 (spec
 * backend TS-105 §3.4): diciembre de 2026 hasta el lunes 14, comparado con
 * noviembre, generada a las 10:42 en UTC-5. `semana()` es la de la semana del
 * 14 al 20 de diciembre, generada el miércoles 16 a las 10:00. `detalle()` es
 * GET /api/v1/dashboard/indicators/{id} (§3.5).
 */
export const URL_KPIS = '/api/v1/dashboard/kpis'
export const URL_DETALLE = '/api/v1/dashboard/indicators/'

export const TITULOS: Record<IndicatorId, string> = {
  on_time_deliveries: 'Entregadas a tiempo',
  approved_without_changes: 'Aprobadas sin cambios',
  artist_response_time: 'Respuesta del artista',
  changes_per_song: 'Cambios por canción',
}

export const ORDEN: IndicatorId[] = [
  'on_time_deliveries',
  'approved_without_changes',
  'artist_response_time',
  'changes_per_song',
]

const MESES = ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']
const SEMANAS = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']

export const DICIEMBRE: PeriodRange = { type: 'month', start: '2026-12-01', end: '2026-12-31' }
export const NOVIEMBRE: PeriodRange = { type: 'month', start: '2026-11-01', end: '2026-11-30' }
export const SEMANA_14: PeriodRange = { type: 'week', start: '2026-12-14', end: '2026-12-20' }
export const SEMANA_7: PeriodRange = { type: 'week', start: '2026-12-07', end: '2026-12-13' }

export const PIE_MES = {
  versions_verified: 48,
  responses: 30,
  comments: 64,
  sessions: 20,
  generated_at: '2026-12-14T15:42:00+00:00',
}
export const PIE_SEMANA = { ...PIE_MES, generated_at: '2026-12-16T15:00:00+00:00' }

type Base = Omit<KpiIndicator, 'trend'> & { serie: (number | null)[] }

const VALORES: Record<IndicatorId, Base> = {
  on_time_deliveries: {
    id: 'on_time_deliveries',
    higher_is_better: true,
    value: 80,
    previous: 60,
    variation: 20,
    hits: 4,
    inputs: 5,
    serie: [null, 50, 67, 75, 60, 80],
  },
  approved_without_changes: {
    id: 'approved_without_changes',
    higher_is_better: true,
    value: 62,
    previous: 70,
    variation: -8,
    hits: 8,
    inputs: 13,
    serie: [55, 60, 58, 65, 70, 62],
  },
  artist_response_time: {
    id: 'artist_response_time',
    higher_is_better: false,
    value: 31.4,
    previous: 26,
    variation: 5.4,
    hits: null,
    inputs: 12,
    serie: [null, 40, 35.5, 30, 26, 31.4],
  },
  changes_per_song: {
    id: 'changes_per_song',
    higher_is_better: false,
    value: 1.4,
    previous: 1.7,
    variation: -0.3,
    hits: null,
    inputs: 13,
    serie: [2, 1.8, 1.9, 1.6, 1.7, 1.4],
  },
}

export type PorKpi = Partial<Record<IndicatorId, Partial<KpiIndicator>>>

function indicadores(inicios: string[], porKpi: PorKpi): KpiIndicator[] {
  return ORDEN.map((id) => {
    const { serie, ...resto } = VALORES[id]
    const trend = inicios.map((start, i) => ({ start, value: serie[i] }))
    return { ...resto, trend, ...porKpi[id] }
  })
}

const RESUMEN_MARCO_39: DashboardKpis['summary'] = {
  improved: { id: 'on_time_deliveries', variation: 20 },
  worsened: { id: 'artist_response_time', variation: 5.4 },
  urgent: {
    id: 'prod-r',
    name: 'Raíces',
    due_date: '2026-12-12',
    songs_total: 9,
    songs_pending: 2,
    // Vencida y con fin estimado: la frase la decide `state` (TS-106 §3.7).
    state: 'overdue',
    estimated_finish: '2026-12-28',
  },
}

export function kpis(cambios: Partial<DashboardKpis> = {}, porKpi: PorKpi = {}): DashboardKpis {
  return {
    period: DICIEMBRE,
    previous_period: NOVIEMBRE,
    indicators: indicadores(MESES, porKpi),
    summary: RESUMEN_MARCO_39,
    footer: PIE_MES,
    ...cambios,
  }
}

export function semana(cambios: Partial<DashboardKpis> = {}, porKpi: PorKpi = {}): DashboardKpis {
  return {
    period: SEMANA_14,
    previous_period: SEMANA_7,
    indicators: indicadores(SEMANAS, porKpi),
    summary: RESUMEN_MARCO_39,
    footer: PIE_SEMANA,
    ...cambios,
  }
}

/** Un KPI sin datos: sin valor, sin anterior y con la tendencia vacía. */
export function sinDatos(periodo: PeriodType = 'month'): Partial<KpiIndicator> {
  const inicios = periodo === 'week' ? SEMANAS : MESES
  return {
    value: null,
    previous: null,
    variation: null,
    hits: null,
    inputs: 0,
    trend: inicios.map((start) => ({ start, value: null })),
  }
}

/** Los cuatro KPIs sin datos; el resumen, sin mejora, empeora ni urgente. */
export function sinMovimiento(
  periodo: PeriodType = 'month',
  cambios: Partial<DashboardKpis> = {},
): DashboardKpis {
  const porKpi = Object.fromEntries(ORDEN.map((id) => [id, sinDatos(periodo)])) as PorKpi
  const base = periodo === 'week' ? semana : kpis
  return base({ summary: { improved: null, worsened: null, urgent: null }, ...cambios }, porKpi)
}

const ANA = { id: 'art-1', name: 'Ana Vega' }
const MATEO = { id: 'art-2', name: 'Mateo Salas' }
const RAICES = { id: 'prod-r', name: 'Raíces' }

function espera(n: number, cancion: string, horas: number) {
  return {
    version: { id: `ver-${n}`, number: 1 },
    song: { id: `song-${n}`, name: cancion },
    production: RAICES,
    artist: n === 1 ? ANA : MATEO,
    hours: horas,
    decided_at: '2026-12-03T17:10:00+00:00',
  }
}

/*
 * Las 12 respuestas del marco 41. Las horas no van ordenadas (la tercera pesa
 * más que la segunda): el orden lo decide el servidor y cualquier ordenación
 * en el cliente lo cambia.
 */
export const DOCE_RESPUESTAS = [
  espera(1, 'Mar adentro', 52.3),
  espera(2, 'Faro', 47),
  espera(3, 'Bruma', 49.5),
  ...Array.from({ length: 9 }, (_, i) => espera(i + 4, `Canción ${i + 4}`, 20 - i)),
]

function cambiosDe(n: number, cancion: string, cambios: number) {
  return {
    song: { id: `song-${n}`, name: cancion },
    production: RAICES,
    artist: MATEO,
    changes: cambios,
    approved_at: '2026-12-04T15:00:00+00:00',
  }
}

const DETALLES: Record<IndicatorId, Record<string, unknown>> = {
  on_time_deliveries: {
    higher_is_better: true,
    value: 80,
    previous: 60,
    variation: 20,
    hits: 4,
    previous_hits: 3,
    inputs: 5,
    previous_inputs: 5,
    contributors: [
      // Sin terminar con menos días que una terminada: el estado sale de finished_on.
      {
        production: { id: 'prod-e', name: 'Ecos del Puerto' },
        artist: MATEO,
        due_date: '2026-12-05',
        finished_on: '2026-12-08',
        days_late: 3,
      },
      {
        production: RAICES,
        artist: { id: 'art-3', name: 'Ana Torres' },
        due_date: '2026-12-12',
        finished_on: null,
        days_late: 2,
      },
      {
        production: { id: 'prod-h', name: 'Horizonte Azul' },
        artist: { id: 'art-4', name: 'Luna Rivera' },
        due_date: '2026-12-01',
        finished_on: '2026-12-02',
        days_late: 1,
      },
    ],
  },
  approved_without_changes: {
    higher_is_better: true,
    value: 62,
    previous: 70,
    variation: -8,
    hits: 8,
    previous_hits: 7,
    inputs: 13,
    previous_inputs: 10,
    contributors: [cambiosDe(1, 'Faro', 3), cambiosDe(2, 'Bruma', 1)],
  },
  artist_response_time: {
    higher_is_better: false,
    value: 31.4,
    previous: 26,
    variation: 5.4,
    hits: null,
    previous_hits: null,
    inputs: 12,
    previous_inputs: 9,
    contributors: DOCE_RESPUESTAS,
  },
  changes_per_song: {
    higher_is_better: false,
    value: 1.4,
    previous: 1.7,
    variation: -0.3,
    hits: null,
    previous_hits: null,
    inputs: 13,
    previous_inputs: 10,
    contributors: [cambiosDe(1, 'Faro', 3), cambiosDe(2, 'Bruma', 1), cambiosDe(3, 'Marea', 0)],
  },
}

export function detalle(
  id: IndicatorId,
  cambios: Record<string, unknown> = {},
  periodo: PeriodType = 'month',
): IndicatorDetail {
  return {
    id,
    period: periodo === 'week' ? SEMANA_14 : DICIEMBRE,
    previous_period: periodo === 'week' ? SEMANA_7 : NOVIEMBRE,
    ...DETALLES[id],
    ...cambios,
  } as unknown as IndicatorDetail
}

export type Responder =
  | RespuestaSimulada
  | ((peticion: PeticionRegistrada) => RespuestaSimulada | Promise<RespuestaSimulada>)

export interface OpcionesDashboard {
  /** GET /api/v1/dashboard (TS-95; desde TS-109, solo `process`). Sin él, 404. */
  resumen?: Responder
  /** GET /api/v1/dashboard/kpis. Por defecto, `kpis()` o `semana()` según `period`. */
  kpis?: Responder
  /** GET /api/v1/dashboard/indicators/{id}. Por defecto, `detalle(id)` del periodo pedido. */
  detalle?: Responder
  /** GET /api/v1/dashboard/deliveries (TS-106). Por defecto, `entregas()`. */
  entregas?: Responder
  /** GET /api/v1/dashboard/today (TS-107). Por defecto, `hoy()` del periodo pedido. */
  hoy?: Responder
  /** GET /api/v1/dashboard/sessions (TS-107). Por defecto, `sesionesHoy()` del periodo pedido. */
  sesiones?: Responder
  /** GET /api/v1/dashboard/quality (TS-108). Por defecto, `calidad()` del periodo pedido. */
  calidad?: Responder
  /** GET /api/v1/dashboard/production-mix (TS-109). Por defecto, `formatos()`. */
  formatos?: Responder
  /** GET /api/v1/dashboard/studio (TS-109). Por defecto, `estudio()`. */
  estudio?: Responder
}

export function periodoDe(peticion: PeticionRegistrada): PeriodType {
  return (peticion.params as { period?: string } | undefined)?.period === 'week' ? 'week' : 'month'
}

function responder(r: Responder, peticion: PeticionRegistrada) {
  return typeof r === 'function' ? r(peticion) : r
}

/** API simulada que responde por URL. */
export function simularDashboard(opciones: OpcionesDashboard = {}): PeticionRegistrada[] {
  return simularApi((peticion) => {
    if (peticion.url === URL_KPIS) {
      if (opciones.kpis) return responder(opciones.kpis, peticion)
      const datos = periodoDe(peticion) === 'week' ? semana() : kpis()
      return { status: 200, data: { data: datos } }
    }
    if (peticion.url.startsWith(URL_DETALLE)) {
      if (opciones.detalle) return responder(opciones.detalle, peticion)
      const id = peticion.url.slice(URL_DETALLE.length) as IndicatorId
      return { status: 200, data: { data: detalle(id, {}, periodoDe(peticion)) } }
    }
    if (peticion.url === URL_ENTREGAS) {
      return responder(opciones.entregas ?? { status: 200, data: { data: entregas() } }, peticion)
    }
    if (peticion.url === URL_HOY) {
      const datos = hoy({}, periodoDe(peticion))
      return responder(opciones.hoy ?? { status: 200, data: { data: datos } }, peticion)
    }
    if (peticion.url === URL_SESIONES) {
      const datos = sesionesHoy({}, periodoDe(peticion))
      return responder(opciones.sesiones ?? { status: 200, data: { data: datos } }, peticion)
    }
    if (peticion.url === URL_CALIDAD) {
      const datos = calidad({}, periodoDe(peticion))
      return responder(opciones.calidad ?? { status: 200, data: { data: datos } }, peticion)
    }
    if (peticion.url === URL_FORMATOS) {
      return responder(opciones.formatos ?? { status: 200, data: { data: formatos() } }, peticion)
    }
    if (peticion.url === URL_ESTUDIO) {
      return responder(opciones.estudio ?? { status: 200, data: { data: estudio() } }, peticion)
    }
    if (peticion.url === '/api/v1/dashboard' && opciones.resumen) {
      return responder(opciones.resumen, peticion)
    }
    return problema(404, 'RESOURCE_NOT_FOUND')
  })
}

/** Respuesta retenida: la petición queda pendiente hasta `soltar`. */
export function retener() {
  let soltar: (r: RespuestaSimulada) => void = () => {}
  const promesa = new Promise<RespuestaSimulada>((resolve) => {
    soltar = resolve
  })
  return { responder: () => promesa, soltar: (r: RespuestaSimulada) => soltar(r) }
}

/** Peticiones a una URL exacta o, si acaba en «/», a las que empiezan por ella. */
export function peticionesA(peticiones: PeticionRegistrada[], url: string) {
  return peticiones.filter((p) => (url.endsWith('/') ? p.url.startsWith(url) : p.url === url))
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

/**
 * El elemento más interno cuyo texto completo, con sus hijos, es `texto`. Para
 * frases con `<strong>` o enlaces dentro.
 */
export function conTexto(texto: string) {
  return (_: string, elemento: Element | null) =>
    elemento !== null &&
    normalizar(elemento.textContent) === texto &&
    !Array.from(elemento.children).some((hijo) => normalizar(hijo.textContent) === texto)
}

/** Recharts mide su contenedor con ResizeObserver, que jsdom no trae. */
export function simularResizeObserver() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
}
