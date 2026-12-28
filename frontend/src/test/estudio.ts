import type { DashboardProductionMix, DashboardStudio } from '@/routes/dashboard/dashboardApi'

/*
 * TS-109 — dobles de GET /api/v1/dashboard/production-mix y /studio (spec
 * frontend TS-109 §4; contrato en la spec backend TS-109 §3.2 y §3.6). Son las
 * cifras de los marcos 63 y 65.
 */
export const URL_FORMATOS = '/api/v1/dashboard/production-mix'
export const URL_ESTUDIO = '/api/v1/dashboard/studio'

export const MB = 1024 ** 2
export const GB = 1024 ** 3
export const gb = (n: number) => Math.round(n * GB)

const GENERADO = '2026-12-14T15:42:00+00:00'

export function formatos(cambios: Partial<DashboardProductionMix> = {}): DashboardProductionMix {
  return {
    period: { start: '2026-07-01', end: '2026-12-31' },
    formats: [
      { format: 'sencillo', finished: 5, avg_changes_per_song: 0.8, avg_days: 12 },
      { format: 'ep', finished: 3, avg_changes_per_song: 1.4, avg_days: 38 },
      { format: 'album', finished: 1, avg_changes_per_song: 1.9, avg_days: 96 },
    ],
    generated_at: GENERADO,
    ...cambios,
  }
}

/** Nada terminado en los 6 meses: los tres formatos, en 0 y sin medias. */
export const SIN_TERMINADAS: Partial<DashboardProductionMix> = {
  formats: (['sencillo', 'ep', 'album'] as const).map((format) => ({
    format,
    finished: 0,
    avg_changes_per_song: null,
    avg_days: null,
  })),
}

const ANA = { id: 'art-1', name: 'Ana Vega' }
const PUMAS = { id: 'art-2', name: 'Los Pumas' }
const LUNA = { id: 'art-3', name: 'Luna Rivera' }
const MATEO = { id: 'art-4', name: 'Mateo Salas' }
const DUO = { id: 'art-5', name: 'Dúo Sal' }

export function estudio(cambios: Partial<DashboardStudio> = {}): DashboardStudio {
  return {
    storage: {
      quota_bytes: 100 * GB,
      in_use_bytes: gb(38.4),
      deleted_bytes: gb(6.3),
      failed_bytes: gb(1.2),
    },
    top: {
      by_production: {
        items: [
          { id: 'prod-r', name: 'Raíces', artist: ANA, bytes: gb(12.3) },
          { id: 'prod-n', name: 'Neón', artist: PUMAS, bytes: gb(8.1) },
          { id: 'prod-m', name: 'Marea alta', artist: LUNA, bytes: gb(6.4) },
          { id: 'prod-e', name: 'Ecos del Puerto', artist: MATEO, bytes: gb(4.2) },
          { id: 'prod-c', name: 'Costa norte', artist: ANA, bytes: gb(2.4) },
        ],
        others: { count: 9, bytes: gb(5) },
      },
      by_artist: {
        items: [
          { ...ANA, bytes: gb(14.7) },
          { ...PUMAS, bytes: gb(9.6) },
          { ...LUNA, bytes: gb(7.1) },
          { ...MATEO, bytes: gb(5.2) },
          { ...DUO, bytes: gb(1.8) },
        ],
        others: { count: 0, bytes: 0 },
      },
    },
    artists: {
      active: 6,
      invited: 1,
      invitation_expired: 1,
      not_invited: 1,
      inactive: 1,
      not_accepted: [{ id: 'art-6', name: 'Marco Ríos' }],
    },
    generated_at: GENERADO,
    ...cambios,
  }
}

const NADA = { items: [], others: { count: 0, bytes: 0 } }

export const SIN_AUDIO: Pick<DashboardStudio, 'storage' | 'top'> = {
  storage: { quota_bytes: 100 * GB, in_use_bytes: 0, deleted_bytes: 0, failed_bytes: 0 },
  top: { by_production: NADA, by_artist: NADA },
}

export const SIN_ARTISTAS: Pick<DashboardStudio, 'artists'> = {
  artists: {
    active: 0,
    invited: 0,
    invitation_expired: 0,
    not_invited: 0,
    inactive: 0,
    not_accepted: [],
  },
}
