import type { DashboardQuality, PeriodRange, PeriodType } from '@/routes/dashboard/dashboardApi'

/*
 * TS-108 — doble de GET /api/v1/dashboard/quality (spec frontend TS-108 §4;
 * contrato en la spec backend TS-108 §3.3). Son las cifras del marco 56.
 */
export const URL_CALIDAD = '/api/v1/dashboard/quality'

const PERIODOS: Record<PeriodType, PeriodRange> = {
  month: { type: 'month', start: '2026-12-01', end: '2026-12-31' },
  week: { type: 'week', start: '2026-12-14', end: '2026-12-20' },
}

const CIFRAS: Record<
  PeriodType,
  Pick<DashboardQuality, 'versions' | 'technical_check' | 'problems'>
> = {
  month: {
    versions: {
      total: 48,
      approved: 18,
      changes_requested: 22,
      unanswered: 8,
      without_comments: 15,
    },
    technical_check: { clean: 29, with_problems: 12, not_reviewed: 7 },
    problems: [
      { type: 'volume_low', versions: 7 },
      { type: 'clipping', versions: 5 },
      { type: 'true_peak', versions: 4 },
      { type: 'silence', versions: 2 },
      { type: 'volume_high', versions: 1 },
    ],
  },
  week: {
    versions: {
      total: 9,
      approved: 4,
      changes_requested: 3,
      unanswered: 2,
      without_comments: 3,
    },
    technical_check: { clean: 5, with_problems: 2, not_reviewed: 2 },
    problems: [
      { type: 'clipping', versions: 2 },
      { type: 'volume_low', versions: 1 },
      { type: 'volume_high', versions: 0 },
      { type: 'true_peak', versions: 0 },
      { type: 'silence', versions: 0 },
    ],
  },
}

export function calidad(
  cambios: Partial<DashboardQuality> = {},
  periodo: PeriodType = 'month',
): DashboardQuality {
  return {
    period: PERIODOS[periodo],
    ...CIFRAS[periodo],
    thresholds: {
      integrated_lufs_target: -14,
      integrated_lufs_tolerance: 1,
      true_peak_max_dbtp: -1,
      clip_events_min: 1,
      silence_min_ms: 2000,
    },
    generated_at: '2026-12-14T15:42:00+00:00',
    ...cambios,
  }
}

const SIN_PROBLEMAS: DashboardQuality['problems'] = (
  ['volume_low', 'volume_high', 'true_peak', 'clipping', 'silence'] as const
).map((type) => ({ type, versions: 0 }))

/** Revisadas y todas bien (marco 58). */
export const TODO_BIEN = {
  technical_check: { clean: 41, with_problems: 0, not_reviewed: 7 },
  problems: SIN_PROBLEMAS,
}

/** Hay versiones, pero ninguna con análisis. */
export const NINGUNA_REVISADA = {
  technical_check: { clean: 0, with_problems: 0, not_reviewed: 48 },
  problems: SIN_PROBLEMAS,
}

/** Sin versiones en el periodo: claves completas, con 0. */
export const SIN_VERSIONES = {
  versions: { total: 0, approved: 0, changes_requested: 0, unanswered: 0, without_comments: 0 },
  technical_check: { clean: 0, with_problems: 0, not_reviewed: 0 },
  problems: SIN_PROBLEMAS,
}

const normalizar = (texto: string | null | undefined) => (texto ?? '').replace(/\s+/g, ' ').trim()

/** Nombre y cifra de cada fila de una tabla, sin la de encabezados. */
export function filasDe(tabla: HTMLElement) {
  return Array.from(tabla.querySelectorAll('tr'))
    .filter((fila) => fila.querySelector('td'))
    .map((fila) => [
      normalizar(fila.querySelector('th[scope="row"]')?.textContent),
      normalizar(Array.from(fila.querySelectorAll('td')).at(-1)?.textContent),
    ])
}

/** Cifra y texto del centro de una dona. */
export function centroDe(dona: HTMLElement) {
  return normalizar(dona.querySelector('[data-testid="centro"]')?.textContent)
}
