import { queryOptions } from '@tanstack/react-query'

import type { Artist } from '../artists/artistSchema'
import type { PRODUCTION_FORMATS } from '../productions/productionSchema'
import type { SongStatus } from '../songs/songSchema'

import { api } from '@/lib/api'

export interface DashboardSummary {
  artists: { total: number; by_status: Record<Artist['status'], number> }
  productions: { total: number; by_format: Record<(typeof PRODUCTION_FORMATS)[number], number> }
  songs: {
    total: number
    by_status: Record<SongStatus, number>
    without_verified_version: number
  }
  versions: { verified: number; total_size_bytes: number; total_duration_ms: number }
  recent_versions: RecentVersion[]
  process: ProcessSummary
}

export interface ProcessSummary {
  review_overdue_after_hours: number
  avg_response_ms: number | null
  productions: ProcessProduction[]
}

export interface ProcessProduction {
  id: string
  name: string
  artist: { id: string; name: string }
  due_date: string | null
  is_overdue: boolean
  songs_total: number
  songs_approved: number
  versions_verified: number
  versions_with_warnings: number
  avg_response_ms: number | null
  songs_review_overdue: number
  songs: ProcessSong[]
}

export interface ProcessSong {
  id: string
  name: string
  rounds: number
  is_approved: boolean
  waiting_since: string | null
  is_review_overdue: boolean
}

export interface RecentVersion {
  id: string
  version_number: number
  label: string | null
  verified_at: string
  song: { id: string; name: string }
  production: { id: string; name: string }
  artist: { id: string; name: string }
}

export async function fetchDashboard(): Promise<DashboardSummary> {
  const res = await api.get<{ data: DashboardSummary }>('/api/v1/dashboard')
  return res.data.data
}

export type PeriodType = 'month' | 'week'

export type IndicatorId =
  'on_time_deliveries' | 'approved_without_changes' | 'artist_response_time' | 'changes_per_song'

export interface PeriodRange {
  type: PeriodType
  start: string
  end: string
}

export interface KpiIndicator {
  id: IndicatorId
  higher_is_better: boolean
  value: number | null
  previous: number | null
  variation: number | null
  hits: number | null
  inputs: number
  // De la más antigua a la actual.
  trend: { start: string; value: number | null }[]
}

export interface DashboardKpis {
  period: PeriodRange
  previous_period: PeriodRange
  indicators: KpiIndicator[]
  summary: {
    improved: { id: IndicatorId; variation: number } | null
    worsened: { id: IndicatorId; variation: number } | null
    urgent: {
      id: string
      name: string
      due_date: string
      songs_total: number
      songs_pending: number
    } | null
  }
  footer: { versions_verified: number; responses: number; generated_at: string }
}

interface Named {
  id: string
  name: string
}

export interface LateProduction {
  production: Named
  artist: Named
  due_date: string
  finished_on: string | null
  days_late: number
}

export interface SongChanges {
  song: Named
  production: Named
  artist: Named
  changes: number
  approved_at: string
}

export interface ArtistResponse {
  version: { id: string; number: number }
  song: Named
  production: Named
  artist: Named
  hours: number
  decided_at: string
}

interface DetailBase<I extends IndicatorId, C> {
  id: I
  higher_is_better: boolean
  period: PeriodRange
  previous_period: PeriodRange
  value: number | null
  previous: number | null
  variation: number | null
  hits: number | null
  previous_hits: number | null
  inputs: number
  previous_inputs: number
  contributors: C[]
}

export type IndicatorDetail =
  | DetailBase<'on_time_deliveries', LateProduction>
  | DetailBase<'approved_without_changes' | 'changes_per_song', SongChanges>
  | DetailBase<'artist_response_time', ArtistResponse>

// El periodo va siempre explícito: la petición dice lo que pinta la pantalla.
export async function fetchDashboardKpis(period: PeriodType): Promise<DashboardKpis> {
  const res = await api.get<{ data: DashboardKpis }>('/api/v1/dashboard/kpis', {
    params: { period },
  })
  return res.data.data
}

export async function fetchIndicatorDetail(
  id: IndicatorId,
  period: PeriodType,
): Promise<IndicatorDetail> {
  const res = await api.get<{ data: IndicatorDetail }>(`/api/v1/dashboard/indicators/${id}`, {
    params: { period },
  })
  return res.data.data
}

// Cabecera, sección y pie comparten la clave: una sola petición.
export function kpisQuery(period: PeriodType) {
  return queryOptions({
    queryKey: ['dashboard', 'kpis', period],
    queryFn: () => fetchDashboardKpis(period),
  })
}
