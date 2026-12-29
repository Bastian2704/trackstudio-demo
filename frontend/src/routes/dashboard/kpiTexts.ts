import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import type {
  DashboardKpis,
  IndicatorDetail,
  IndicatorId,
  KpiIndicator,
  PeriodType,
  UrgentProduction,
} from './dashboardApi'

export const NUMBER = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 })
export const ONE_DECIMAL = new Intl.NumberFormat('es-EC', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

// Las fechas 'AAAA-MM-DD' se formatean en UTC: en UTC-5 el día 1 sería el último del mes anterior.
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
const MONTH = new Intl.DateTimeFormat('es-EC', { month: 'long', timeZone: 'UTC' })
const DAY_SHORT_MONTH = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const DAY_SHORT_MONTH_YEAR = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const WEEKDAY = new Intl.DateTimeFormat('es-EC', { weekday: 'long', timeZone: 'UTC' })
const DAY_MONTH = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const DAY_MONTH_YEAR = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const day = (ymd: string) => Number(ymd.slice(8, 10))
const monthName = (ymd: string) => MONTH.format(utc(ymd))
const shortDate = (ymd: string) => DAY_SHORT_MONTH.format(utc(ymd))
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const longWeekday = (ymd: string) => WEEKDAY.format(utc(ymd))
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const percentText = (part: number, total: number) =>
  `${total === 0 ? 0 : Math.round((part / total) * 100)} %`

export const daysBetween = (from: string, to: string) =>
  (utc(to).getTime() - utc(from).getTime()) / 86_400_000

// A más de medio año, «12 dic» ya no dice de qué diciembre se habla.
const YEAR_AFTER_DAYS = 183

export function dateText(ymd: string, today: string, month: 'short' | 'long'): string {
  const far = Math.abs(daysBetween(today, ymd)) > YEAR_AFTER_DAYS
  const [near, withYear] =
    month === 'short' ? [DAY_SHORT_MONTH, DAY_SHORT_MONTH_YEAR] : [DAY_MONTH, DAY_MONTH_YEAR]
  return (far ? withYear : near).format(utc(ymd))
}

export const KPI_TITLES: Record<IndicatorId, string> = {
  on_time_deliveries: 'Entregadas a tiempo',
  approved_without_changes: 'Aprobadas sin cambios',
  artist_response_time: 'Respuesta del artista',
  changes_per_song: 'Cambios por canción',
}

export interface PeriodTexts {
  thisPeriod: string
  ThisPeriod: string
  previousIn: string
  previousName: string
  versus: string
  range: string
  header: string
  subtitle: string
  generatedAt: string
  trendTitle: string
  lastPeriods: string
  trendEntry: (start: string) => string
}

// Tramo transcurrido del periodo: del primer día hasta hoy, con hoy según el servidor.
function periodRange({ period, footer }: Pick<DashboardKpis, 'period' | 'footer'>): string {
  const today = ecuadorDay(footer.generated_at)
  const end = today < period.end ? today : period.end

  if (period.type === 'month') {
    const month = monthName(period.start)
    return day(end) === 1 ? `${month}, día 1` : `${month}, del 1 al ${day(end)}`
  }
  if (end === period.start) {
    return `del ${longWeekday(period.start)} ${shortDate(period.start)}`
  }
  const sameMonth = period.start.slice(0, 7) === end.slice(0, 7)
  return `del ${sameMonth ? day(period.start) : shortDate(period.start)} al ${shortDate(end)}`
}

export const periodName = (type: PeriodType) => (type === 'week' ? 'esta semana' : 'este mes')

export function periodTexts(
  data: Pick<DashboardKpis, 'period' | 'previous_period' | 'footer'>,
): PeriodTexts {
  const range = periodRange(data)
  const generatedAt = data.footer.generated_at
  const thisPeriod = periodName(data.period.type)
  const ThisPeriod = capitalize(thisPeriod)

  if (data.period.type === 'week') {
    return {
      thisPeriod,
      ThisPeriod,
      previousIn: 'la semana anterior',
      previousName: 'la semana anterior',
      versus: 'vs. semana anterior',
      range,
      header: `Semana ${range} · comparada con la semana anterior completa`,
      subtitle: `Esta semana · ${range}`,
      generatedAt,
      trendTitle: 'Tendencia de las últimas 6 semanas',
      lastPeriods: 'Últimas 6 semanas',
      trendEntry: (start) => `semana del ${shortDate(start)}`,
    }
  }

  const previous = monthName(data.previous_period.start)
  return {
    thisPeriod,
    ThisPeriod,
    previousIn: `en ${previous}`,
    previousName: previous,
    versus: `vs. ${previous}`,
    range,
    header: `${capitalize(range)} · comparado con ${previous} completo`,
    subtitle: `Este mes · ${range}`,
    generatedAt,
    trendTitle: 'Tendencia de los últimos 6 meses',
    lastPeriods: 'Últimos 6 meses',
    trendEntry: monthName,
  }
}

const UNIT: Record<IndicatorId, string> = {
  on_time_deliveries: ' %',
  approved_without_changes: ' %',
  artist_response_time: ' h',
  changes_per_song: '',
}

export const withUnit = (id: IndicatorId, n: number) => `${NUMBER.format(n)}${UNIT[id]}`

// Las entregas se cuentan («4 de 5»); los demás KPIs muestran su valor con unidad.
export function formatValue(kpi: Pick<KpiIndicator, 'id' | 'value' | 'hits' | 'inputs'>): string {
  return kpi.id === 'on_time_deliveries'
    ? `${kpi.hits ?? 0} de ${kpi.inputs}`
    : withUnit(kpi.id, kpi.value ?? 0)
}

// Sin signo: el sentido lo dicen la flecha y el texto accesible.
export function formatVariation(id: IndicatorId, variation: number): string {
  const abs = Math.abs(variation)
  if (UNIT[id] === ' %') return `${NUMBER.format(abs)} ${abs === 1 ? 'pt' : 'pts'}`
  return withUnit(id, abs)
}

export type Effect = 'better' | 'worse' | 'same'

export function effectOf(variation: number | null, higherIsBetter: boolean): Effect {
  if (!variation) return 'same'
  return variation > 0 === higherIsBetter ? 'better' : 'worse'
}

// Las entregas que vencen más adelante, o hoy sin terminar, todavía no cuentan: por eso «aún».
const EMPTY_VALUE: Record<IndicatorId, string> = {
  on_time_deliveries: 'Aún sin entregas que contar',
  approved_without_changes: 'Sin aprobaciones',
  artist_response_time: 'Sin respuestas',
  changes_per_song: 'Sin aprobaciones',
}

export const emptyValue = (id: IndicatorId, t: PeriodTexts) => `${EMPTY_VALUE[id]} ${t.thisPeriod}`

// Un hueco se lee «sin datos», nunca 0.
export const trendValue = (id: IndicatorId, value: number | null) =>
  value === null ? 'sin datos' : withUnit(id, value)

export function trendLabel(kpi: KpiIndicator, t: PeriodTexts): string {
  const entries = kpi.trend.map(
    (point) => `${t.trendEntry(point.start)}, ${trendValue(kpi.id, point.value)}`,
  )
  return `${t.trendTitle}: ${entries.join('; ')}`
}

const IMPROVES: Record<IndicatorId, string> = {
  on_time_deliveries: 'entregas más a tiempo',
  approved_without_changes: 'se aprueban más canciones sin cambios',
  artist_response_time: 'los artistas responden más rápido',
  changes_per_song: 'las canciones necesitan menos cambios',
}

const WORSENS: Record<IndicatorId, string> = {
  on_time_deliveries: 'entregas menos a tiempo',
  approved_without_changes: 'se aprueban menos canciones sin cambios',
  artist_response_time: 'los artistas tardan más en responder',
  changes_per_song: 'las canciones necesitan más cambios',
}

// El servidor elige qué KPI mejoró y cuál empeoró; aquí solo se redacta.
export function firstSentence(data: DashboardKpis, t: PeriodTexts): string {
  const { improved, worsened, urgent } = data.summary
  if (improved && worsened) {
    return `${t.ThisPeriod} ${IMPROVES[improved.id]}, pero ${WORSENS[worsened.id]}.`
  }
  if (improved) return `${t.ThisPeriod} ${IMPROVES[improved.id]}.`
  if (worsened) return `${t.ThisPeriod} ${WORSENS[worsened.id]}.`
  if (data.indicators.some((kpi) => kpi.value !== null)) {
    return data.period.type === 'week'
      ? 'Esta semana va igual que la anterior.'
      : 'Este mes va igual que el anterior.'
  }
  const still = `Todavía no hay movimiento ${t.thisPeriod}.`
  // Con una producción urgente, la segunda frase ya dice qué hacer.
  return urgent
    ? still
    : `${still} Cuando subas versiones y tus artistas respondan, aquí verás cómo vas.`
}

export function missingSongs({
  songs_total,
  songs_pending,
}: Pick<UrgentProduction, 'songs_total' | 'songs_pending'>): string {
  if (songs_total === 0) return 'aún no tiene canciones'
  return songs_pending === 1 ? 'le falta 1 canción' : `le faltan ${songs_pending} canciones`
}

// Lo que sigue al enlace «Ojo con …».
export function urgentTail(urgent: UrgentProduction, generatedAt: string): string {
  const today = ecuadorDay(generatedAt)
  const date = dateText(urgent.due_date, today, 'long')
  if (urgent.state === 'late') {
    const finish = dateText(urgent.estimated_finish, today, 'long')
    return `: vence el ${date} y, a este ritmo, terminarás el ${finish}.`
  }
  return `: venció el ${date} y ${missingSongs(urgent)}.`
}

export function footerText(data: DashboardKpis, t: PeriodTexts): string {
  const { versions_verified, responses, comments, sessions, generated_at } = data.footer
  const versions = plural(versions_verified, 'versión verificada', 'versiones verificadas')
  const answers = plural(responses, 'respuesta de artista', 'respuestas de artistas')
  const written = plural(comments, 'comentario', 'comentarios')
  const booked = plural(sessions, 'sesión', 'sesiones')
  return `Datos de ${t.thisPeriod}: ${versions}, ${answers}, ${written} y ${booked}. Actualizado a las ${ecuadorTime(generated_at)}.`
}

// Los KPIs no cambian si una canción se reabre, aunque «Ojo con…» y «Todas
// las producciones» sí la vean pendiente: la segunda frase lo dice para que las cifras no choquen.
const FIRST_APPROVAL = 'Cuenta la primera aprobación de cada canción, aunque después se reabra.'

export function whatItMeasures(id: IndicatorId, t: PeriodTexts): string {
  switch (id) {
    case 'on_time_deliveries':
      return `De las producciones que vencían ${t.thisPeriod} y cuya fecha ya llegó, cuántas tuvieron todas sus canciones aprobadas a más tardar en su fecha de entrega. La que vence hoy cuenta en cuanto está terminada. ${FIRST_APPROVAL}`
    case 'approved_without_changes':
      return `De las canciones aprobadas ${t.thisPeriod}, cuántas aprobó el artista sin pedirte cambios. ${FIRST_APPROVAL}`
    case 'artist_response_time':
      return `Cuánto tarda el artista en aprobar o pedir cambios desde que subes una versión. Solo cuenta las respuestas de ${t.thisPeriod}; la de «Todas las producciones» cuenta desde el inicio.`
    case 'changes_per_song':
      return 'Cuántas veces, en promedio, el artista pidió cambios antes de aprobar cada canción. Solo cuentan los cambios anteriores a la primera aprobación, aunque la canción se reabra después.'
  }
}

const NONE: Record<IndicatorId, string> = {
  on_time_deliveries: 'entregas',
  approved_without_changes: 'canciones aprobadas',
  artist_response_time: 'respuestas',
  changes_per_song: 'canciones aprobadas',
}

// Frase de «Cómo sale el número». Los números se pintan resaltados.
export function howParts(detail: IndicatorDetail, t: PeriodTexts): (string | number)[] {
  if (detail.value === null) {
    return detail.id === 'on_time_deliveries'
      ? [`${t.ThisPeriod} aún no hay entregas que contar.`]
      : [`${t.ThisPeriod} no hubo ${NONE[detail.id]}.`]
  }

  const { inputs } = detail
  const hits = detail.hits ?? 0
  const one = inputs === 1
  switch (detail.id) {
    case 'on_time_deliveries': {
      const verb = hits === 1 ? 'llegó' : 'llegaron'
      return one
        ? ['De ', 1, ` producción que ya cuenta ${t.thisPeriod}, `, hits, ` ${verb} a tiempo.`]
        : [
            'De las ',
            inputs,
            ` producciones que ya cuentan ${t.thisPeriod}, `,
            hits,
            ` ${verb} a tiempo.`,
          ]
    }
    case 'approved_without_changes': {
      const verb = hits === 1 ? 'salió' : 'salieron'
      return one
        ? ['De ', 1, ` canción aprobada ${t.thisPeriod}, `, hits, ` ${verb} sin cambios.`]
        : [
            'De las ',
            inputs,
            ` canciones aprobadas ${t.thisPeriod}, `,
            hits,
            ` ${verb} sin cambios.`,
          ]
    }
    case 'artist_response_time':
      return one
        ? ['Sale de ', 1, ` respuesta de ${t.thisPeriod}.`]
        : ['Promedio de las ', inputs, ` respuestas de ${t.thisPeriod}.`]
    case 'changes_per_song':
      return one
        ? ['Cambios de ', 1, ` canción aprobada ${t.thisPeriod}.`]
        : ['Promedio de cambios de las ', inputs, ` canciones aprobadas ${t.thisPeriod}.`]
  }
}

export function comparison(detail: IndicatorDetail, t: PeriodTexts): string {
  if (detail.previous === null) return `${t.previousIn} no hubo ${NONE[detail.id]}`

  const value = withUnit(detail.id, detail.previous)
  switch (detail.id) {
    case 'on_time_deliveries':
      return `${t.previousIn} fueron ${detail.previous_hits ?? 0} de ${detail.previous_inputs}`
    case 'artist_response_time':
      return `${t.previousIn} fueron ${value} (${plural(detail.previous_inputs, 'respuesta', 'respuestas')})`
    default:
      return `${t.previousIn} fueron ${value} (${plural(detail.previous_inputs, 'canción', 'canciones')})`
  }
}

export const LIST_SUBTITLE: Record<IndicatorId, string> = {
  on_time_deliveries: 'Las que llegaron tarde o siguen sin terminar',
  approved_without_changes: 'Las que necesitaron más cambios',
  artist_response_time: 'Las esperas más largas',
  changes_per_song: 'Las que tuvieron más cambios',
}

export interface ContributorRow {
  key: string
  left: string
  right: string
}

// Filas en el orden del servidor, que ya las manda de la que más pesó a la que menos.
export function contributorRows(detail: IndicatorDetail): ContributorRow[] {
  switch (detail.id) {
    case 'on_time_deliveries':
      return detail.contributors.map((c) => ({
        key: c.production.id,
        left: `«${c.production.name}» · ${c.artist.name}`,
        right: `${c.finished_on === null ? 'Sin terminar · ' : ''}${plural(c.days_late, 'día', 'días')} tarde`,
      }))
    case 'artist_response_time':
      return detail.contributors.map((c) => ({
        key: c.version.id,
        left: `«${c.song.name}» v${c.version.number} · ${c.artist.name}`,
        right: `${ONE_DECIMAL.format(c.hours)} h`,
      }))
    default:
      return detail.contributors.map((c) => ({
        key: c.song.id,
        left: `«${c.song.name}» · ${c.artist.name}`,
        right: plural(c.changes, 'cambio', 'cambios'),
      }))
  }
}

const ALL_GOOD: Partial<Record<IndicatorId, string>> = {
  on_time_deliveries: 'Todas llegaron a tiempo.',
  approved_without_changes: 'Todas se aprobaron sin cambios.',
}

export function emptyList(detail: IndicatorDetail, t: PeriodTexts): string {
  const noData = `${detail.id === 'on_time_deliveries' ? 'Aún no hay' : 'No hubo'} datos ${t.thisPeriod}.`
  return detail.inputs === 0 ? noData : (ALL_GOOD[detail.id] ?? noData)
}
