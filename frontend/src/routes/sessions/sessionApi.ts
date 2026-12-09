import { api } from '@/lib/api'

export type SessionStatus = 'confirmada' | 'solicitada' | 'cancelada' | 'rechazada'

/** Si el artista asistirá. Vuelve a `sin_responder` cuando el productor mueve la sesión. */
export type SessionAttendance = 'sin_responder' | 'asistira' | 'no_asistira'

export interface StudioSession {
  id: string
  production_id: string
  production: { id: string; name: string; artist: { id: string; name: string } }
  starts_at: string
  ends_at: string
  status: SessionStatus
  notes: string | null
  created_by: string
  creator: { role: 'productor' | 'artista'; name: string | null }
  cancelled_at: string | null
  rejected_at: string | null
  rejection_reason: string | null
  artist_attendance: SessionAttendance
  created_at: string
  updated_at: string
}

// Las fechas van con offset explícito (-05:00); el backend rechaza `Z`.
export interface SessionInput {
  production_id: string
  starts_at: string
  ends_at: string
  notes: string | null
}

/** Horario de una sesión confirmada ajena: el artista solo ve que está ocupado. */
export interface BusySlot {
  starts_at: string
  ends_at: string
}

export interface Calendar {
  sessions: StudioSession[]
  busy: BusySlot[]
}

export interface SessionRange {
  from: string
  to: string
}

const URL = '/api/v1/studio-sessions'

export async function fetchSessions(range: SessionRange): Promise<Calendar> {
  const res = await api.get<{ data: StudioSession[]; busy?: BusySlot[] }>(URL, { params: range })
  return { sessions: res.data.data, busy: res.data.busy ?? [] }
}

export async function createSession(input: SessionInput): Promise<StudioSession> {
  const res = await api.post<{ data: StudioSession }>(URL, input)
  return res.data.data
}

export async function updateSession(id: string, input: SessionInput): Promise<StudioSession> {
  const res = await api.put<{ data: StudioSession }>(`${URL}/${id}`, input)
  return res.data.data
}

export async function cancelSession(id: string): Promise<StudioSession> {
  const res = await api.post<{ data: StudioSession }>(`${URL}/${id}/cancel`)
  return res.data.data
}

export async function rejectSession(id: string, reason: string | null): Promise<StudioSession> {
  const res = await api.post<{ data: StudioSession }>(`${URL}/${id}/reject`, { reason })
  return res.data.data
}

export async function confirmSession(id: string): Promise<StudioSession> {
  const res = await api.post<{ data: StudioSession }>(`${URL}/${id}/confirm`)
  return res.data.data
}

// El artista no puede volver a «sin responder»: solo elige entre las dos respuestas.
export async function respondAttendance(
  id: string,
  attendance: Exclude<SessionAttendance, 'sin_responder'>,
): Promise<StudioSession> {
  const res = await api.put<{ data: StudioSession }>(`${URL}/${id}/attendance`, { attendance })
  return res.data.data
}
