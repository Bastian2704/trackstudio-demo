import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import type { BusySlot, SessionRange, SessionStatus, StudioSession } from './sessionApi'

/** Cualquier franja con inicio y fin: una sesión o un bloque ocupado. */
type Slot = BusySlot

/*
 * Un "día" aquí es un texto AAAA-MM-DD de calendario, sin zona. Se opera con
 * Date en UTC solo para sumar días y saber el día de la semana; Ecuador no tiene
 * horario de verano, así que su medianoche es siempre `T00:00:00-05:00`.
 */
export type View = 'mes' | 'semana' | 'dia'

export const VIEWS: { value: View; label: string }[] = [
  { value: 'mes', label: 'Mes' },
  { value: 'semana', label: 'Semana' },
  { value: 'dia', label: 'Día' },
]

export const NAV_LABELS: Record<View, { prev: string; next: string }> = {
  mes: { prev: 'Mes anterior', next: 'Mes siguiente' },
  semana: { prev: 'Semana anterior', next: 'Semana siguiente' },
  dia: { prev: 'Día anterior', next: 'Día siguiente' },
}

const DAY_MS = 86_400_000

/** «00:00» … «23:00» */
export const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)

const toDate = (day: string) => new Date(`${day}T00:00:00Z`)
const toDay = (date: Date) => date.toISOString().slice(0, 10)

export const addDays = (day: string, n: number) =>
  toDay(new Date(toDate(day).getTime() + n * DAY_MS))

// 0 = lunes … 6 = domingo
const weekday = (day: string) => (toDate(day).getUTCDay() + 6) % 7

const mondayOf = (day: string) => addDays(day, -weekday(day))

const firstOfMonth = (day: string, offset = 0) => {
  const date = toDate(day)
  return toDay(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1)))
}

const startOfEcuadorDay = (day: string) => `${day}T00:00:00-05:00`

export function parseView(value: string | null): View {
  return value === 'semana' || value === 'dia' ? value : 'mes'
}

// Rechaza también fechas imposibles como 2026-02-30.
export function parseDay(value: string | null): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(toDate(value)) === value) return value
  return ecuadorDay(new Date().toISOString())
}

/** Días que pinta la vista: semanas completas de lunes a domingo en el mes. */
export function visibleDays(view: View, day: string): string[] {
  if (view === 'dia') return [day]
  const first = view === 'mes' ? mondayOf(firstOfMonth(day)) : mondayOf(day)
  const last =
    view === 'mes' ? addDays(mondayOf(addDays(firstOfMonth(day, 1), -1)), 6) : addDays(first, 6)
  const count = (toDate(last).getTime() - toDate(first).getTime()) / DAY_MS + 1
  return Array.from({ length: count }, (_, i) => addDays(first, i))
}

export function rangeOf(days: string[]): SessionRange {
  return {
    from: startOfEcuadorDay(days[0]),
    to: startOfEcuadorDay(addDays(days[days.length - 1], 1)),
  }
}

/** La fecha de referencia del periodo anterior (-1) o siguiente (1). */
export function shift(view: View, day: string, direction: 1 | -1): string {
  if (view === 'mes') return firstOfMonth(day, direction)
  return addDays(day, direction * (view === 'semana' ? 7 : 1))
}

const MONTH_TITLE = new Intl.DateTimeFormat('es-EC', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const DATE = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const FULL_DATE = new Intl.DateTimeFormat('es-EC', { dateStyle: 'full', timeZone: 'UTC' })
const WEEKDAY_SHORT = new Intl.DateTimeFormat('es-EC', { weekday: 'short', timeZone: 'UTC' })

/** «miércoles, 9 de diciembre de 2026» */
export const fullDay = (day: string) => FULL_DATE.format(toDate(day))

export const shortWeekday = (day: string) => WEEKDAY_SHORT.format(toDate(day))

export const dayNumber = (day: string) => Number(day.slice(8))

export function periodTitle(view: View, day: string, days: string[]): string {
  if (view === 'mes') return MONTH_TITLE.format(toDate(day))
  if (view === 'dia') return fullDay(day)
  // ICU separa el rango con espacios finos (U+2009); se dejan espacios normales.
  return DATE.formatRange(toDate(days[0]), toDate(days[6])).replaceAll('\u2009', ' ')
}

/** Lo que muestra la interfaz: una solicitud puede haber vencido o chocar con otra sesión. */
export type Display = SessionStatus | 'sin confirmar' | 'horario ocupado'

/** La primera franja que se cruza con la sesión; las contiguas no cuentan. */
export function conflictOf(session: Slot, blockers: Slot[]): Slot | undefined {
  const start = Date.parse(session.starts_at)
  const end = Date.parse(session.ends_at)
  return blockers.find((b) => start < Date.parse(b.ends_at) && Date.parse(b.starts_at) < end)
}

export function displayOf(session: StudioSession, blockers: Slot[], now: number): Display {
  if (session.status !== 'solicitada') return session.status
  if (Date.parse(session.ends_at) <= now) return 'sin confirmar'
  return conflictOf(session, blockers) ? 'horario ocupado' : 'solicitada'
}

/** Valor de `data-estado`: el estado visible, con guion en lugar de espacio. */
export const stateKey = (display: Display | 'ocupado') => display.replace(' ', '-')

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** La confirmada y la cancelada se distinguen sin etiqueta; las demás la llevan. */
export const tagOf = (display: Display) =>
  display === 'confirmada' || display === 'cancelada' ? null : capitalize(display)

export const LEGEND: Display[] = [
  'confirmada',
  'solicitada',
  'horario ocupado',
  'sin confirmar',
  'cancelada',
  'rechazada',
]

export const timeRange = (slot: Slot) =>
  `${ecuadorTime(slot.starts_at)}–${ecuadorTime(slot.ends_at)}`

/** «martes, 15 de diciembre de 2026 · 14:00–16:00», o con los dos días si cruza la medianoche. */
export function schedule(slot: Slot): string {
  const startDay = ecuadorDay(slot.starts_at)
  const endDay = ecuadorDay(slot.ends_at)
  if (startDay === endDay) return `${fullDay(startDay)} · ${timeRange(slot)}`
  return `${fullDay(startDay)}, ${ecuadorTime(slot.starts_at)} – ${fullDay(endDay)}, ${ecuadorTime(slot.ends_at)}`
}

/**
 * El artista avisó de que no irá. Solo cuenta en una confirmada: en las demás
 * la respuesta ya no importa.
 */
export const isAbsent = (session: StudioSession) =>
  session.status === 'confirmada' && session.artist_attendance === 'no_asistira'

/** Nombre accesible de la tarjeta: «14:00–16:00 Álbum Raíces · Luna Rivera (solicitada)». */
export const sessionLabel = (session: StudioSession, display: Display) =>
  `${timeRange(session)} ${session.production.name} · ${session.production.artist.name}${display === 'confirmada' ? '' : ` (${display})`}${isAbsent(session) ? ' (no podrá asistir)' : ''}`

export interface DayPiece<T extends Slot> {
  item: T
  /** Posición y alto en % de las 24 h del día. */
  top: number
  height: number
  lane: number
  lanes: number
}

/**
 * Las piezas de cada franja dentro de un día de Ecuador, recortadas a ese día
 * (una franja de madrugada aparece en los dos). Las que se cruzan se reparten
 * en carriles para que todas se vean. Espera las franjas ordenadas por inicio.
 */
export function piecesOfDay<T extends Slot>(items: T[], day: string): DayPiece<T>[] {
  const dayStart = Date.parse(startOfEcuadorDay(day))
  const dayEnd = dayStart + DAY_MS
  const pieces: DayPiece<T>[] = []
  // Un grupo son las piezas que se cruzan, directamente o encadenadas; cada grupo
  // reparte su propio ancho, así una tarjeta sola no se encoge por otras del día.
  let group: DayPiece<T>[] = []
  let laneEnds: number[] = []
  let groupEnd = -Infinity
  const closeGroup = () => group.forEach((piece) => (piece.lanes = laneEnds.length))

  for (const item of items) {
    const start = Math.max(Date.parse(item.starts_at), dayStart)
    const end = Math.min(Date.parse(item.ends_at), dayEnd)
    if (end <= start) continue
    if (start >= groupEnd) {
      closeGroup()
      group = []
      laneEnds = []
    }
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = end
    groupEnd = Math.max(groupEnd, end)
    const piece = {
      item,
      top: ((start - dayStart) / DAY_MS) * 100,
      height: ((end - start) / DAY_MS) * 100,
      lane,
      lanes: 0,
    }
    group.push(piece)
    pieces.push(piece)
  }
  closeGroup()

  return pieces
}
