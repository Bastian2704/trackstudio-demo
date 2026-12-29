import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import type { PRODUCTION_FORMATS } from '../productions/productionSchema'
import type { SessionAttendance } from '../sessions/sessionApi'
import type { TechnicalCheckResult } from '../versions/versionSchema'

import { api } from '@/lib/api'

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

export async function fetchDashboardProcess(): Promise<ProcessSummary> {
  const res = await api.get<{ data: { process: ProcessSummary } }>('/api/v1/dashboard')
  return res.data.data.process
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
    urgent: UrgentProduction | null
  }
  footer: {
    versions_verified: number
    responses: number
    comments: number
    sessions: number
    generated_at: string
  }
}

// Vencida o, si no hay ninguna, la primera que no llega: esa siempre trae fin estimado.
export type UrgentProduction = {
  id: string
  name: string
  due_date: string
  songs_total: number
  songs_pending: number
} & (
  | { state: 'overdue'; estimated_finish: string | null }
  | { state: 'late'; estimated_finish: string }
)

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

export type DeliveryBucket = 'overdue' | 'two_days' | 'this_week' | 'later'

export type DeliveryState = 'overdue' | 'late' | 'tight' | 'on_time' | 'insufficient_data'

export interface Delivery {
  id: string
  name: string
  artist: Named
  due_date: string
  bucket: DeliveryBucket
  state: DeliveryState
  songs_total: number
  songs_approved: number
  songs_pending: number
  forecast: {
    days_elapsed: number | null
    pace_per_week: number | null
    estimated_finish: string | null
    // Positivo si el fin estimado se pasa de la fecha; negativo si sobra tiempo.
    days_from_due: number | null
  }
}

export interface DashboardDeliveries {
  counts: Record<DeliveryBucket, number>
  productions: Delivery[]
  undated: Named[]
  rules: { min_approvals: number; min_days: number; tight_days: number }
  generated_at: string
}

export async function fetchDashboardDeliveries(): Promise<DashboardDeliveries> {
  const res = await api.get<{ data: DashboardDeliveries }>('/api/v1/dashboard/deliveries')
  return res.data.data
}

interface PendingBase {
  production: Named
  artist: Named
}

interface PendingSong extends PendingBase {
  song: Named
  version_number: number
}

export type PendingTask =
  | (PendingBase & {
      type: 'delivery'
      due_date: string
      songs_total: number
      songs_pending: number
    } & (
        | { state: 'overdue'; estimated_finish: string | null }
        | { state: 'late'; estimated_finish: string }
      ))
  | (PendingSong & { type: 'review_overdue'; waiting_since: string })
  | (PendingSong & { type: 'changes_requested'; decided_at: string })
  | (PendingBase & {
      type: 'session_request'
      session: { id: string; starts_at: string; ends_at: string }
    })
  | (PendingBase & { type: 'invitation_expired'; expired_at: string })

export interface WaitingSide {
  hours: number | null
  inputs: number
  // Parte de la espera total, en %. Es null si no hay con qué comparar.
  share: number | null
}

export interface DashboardToday {
  period: PeriodRange
  pending: PendingTask[]
  waiting: { artist: WaitingSide; producer: WaitingSide }
  generated_at: string
}

export interface TodaySession {
  id: string
  production: Named
  artist: Named
  starts_at: string
  ends_at: string
  status: 'confirmada' | 'solicitada'
  artist_attendance: SessionAttendance
}

export interface DashboardSessions {
  period: PeriodRange
  today: TodaySession[]
  this_week: number
  pending_requests: number
  weekly_average: number
  studio_hours: number
  attendance: Record<SessionAttendance, number>
  generated_at: string
}

export type AudioProblem = 'volume_low' | 'volume_high' | 'true_peak' | 'clipping' | 'silence'

export interface DashboardQuality {
  period: PeriodRange
  versions: {
    total: number
    approved: number
    changes_requested: number
    unanswered: number
    without_comments: number
  }
  technical_check: { clean: number; with_problems: number; not_reviewed: number }
  // De más a menos versiones. Una versión puede contar en varios problemas.
  problems: { type: AudioProblem; versions: number }[]
  thresholds: TechnicalCheckResult['thresholds']
  generated_at: string
}

export interface DashboardProductionMix {
  period: { start: string; end: string }
  formats: {
    format: (typeof PRODUCTION_FORMATS)[number]
    finished: number
    // Son null si no se terminó ninguna de ese formato.
    avg_changes_per_song: number | null
    avg_days: number | null
  }[]
  generated_at: string
}

interface StorageUsage extends Named {
  bytes: number
}

// Los que más ocupan, de más a menos, y el resto sumado.
interface TopUsage<T extends StorageUsage> {
  items: T[]
  others: { count: number; bytes: number }
}

export interface DashboardStudio {
  storage: {
    quota_bytes: number
    in_use_bytes: number
    deleted_bytes: number
    failed_bytes: number
  }
  top: {
    by_production: TopUsage<StorageUsage & { artist: Named }>
    by_artist: TopUsage<StorageUsage>
  }
  artists: {
    active: number
    invited: number
    invitation_expired: number
    not_invited: number
    inactive: number
    // Como mucho 5, aunque haya más invitaciones vencidas.
    not_accepted: Named[]
  }
  generated_at: string
}

export async function fetchDashboardProductionMix(): Promise<DashboardProductionMix> {
  const res = await api.get<{ data: DashboardProductionMix }>('/api/v1/dashboard/production-mix')
  return res.data.data
}

export async function fetchDashboardStudio(): Promise<DashboardStudio> {
  const res = await api.get<{ data: DashboardStudio }>('/api/v1/dashboard/studio')
  return res.data.data
}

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
    // Cambian al trabajar en otras pantallas: al volver se piden de nuevo.
    staleTime: 0,
  })
}

export async function fetchDashboardToday(period: PeriodType): Promise<DashboardToday> {
  const res = await api.get<{ data: DashboardToday }>('/api/v1/dashboard/today', {
    params: { period },
  })
  return res.data.data
}

export async function fetchDashboardSessions(period: PeriodType): Promise<DashboardSessions> {
  const res = await api.get<{ data: DashboardSessions }>('/api/v1/dashboard/sessions', {
    params: { period },
  })
  return res.data.data
}

export async function fetchDashboardQuality(period: PeriodType): Promise<DashboardQuality> {
  const res = await api.get<{ data: DashboardQuality }>('/api/v1/dashboard/quality', {
    params: { period },
  })
  return res.data.data
}

// Lo pendiente se resuelve en otras pantallas: al volver se pide de nuevo, sin esperar a la caché.
// Al cambiar de periodo se conserva lo anterior a la vista hasta que llega la respuesta.
const ALWAYS_FRESH = { staleTime: 0, placeholderData: keepPreviousData }

export function todayQuery(period: PeriodType) {
  return queryOptions({
    queryKey: ['dashboard', 'today', period],
    queryFn: () => fetchDashboardToday(period),
    ...ALWAYS_FRESH,
  })
}

export function sessionsQuery(period: PeriodType) {
  return queryOptions({
    queryKey: ['dashboard', 'sessions', period],
    queryFn: () => fetchDashboardSessions(period),
    ...ALWAYS_FRESH,
  })
}

export function qualityQuery(period: PeriodType) {
  return queryOptions({
    queryKey: ['dashboard', 'quality', period],
    queryFn: () => fetchDashboardQuality(period),
    placeholderData: keepPreviousData,
  })
}
