import type { DashboardDeliveries, Delivery, DeliveryBucket } from './dashboardApi'
import { dateText, daysBetween, NUMBER, plural } from './kpiTexts'

export const BUCKET_LABELS: Record<DeliveryBucket, string> = {
  overdue: 'Vencidas',
  two_days: 'Vencen en 2 días',
  // Cuenta desde hoy, no de lunes a domingo.
  this_week: 'Vencen en 3 a 7 días',
  later: 'Más adelante',
}

const LIST = new Intl.ListFormat('es')

// Solo las semanas exactas se dicen en semanas: redondear descuadraría la cuenta.
function duration(days: number): string {
  return days >= 7 && days % 7 === 0
    ? plural(days / 7, 'semana', 'semanas')
    : plural(days, 'día', 'días')
}

export function undatedText(undated: DashboardDeliveries['undated']): string {
  const names = LIST.format(undated.map((production) => `«${production.name}»`))
  return `${plural(undated.length, 'producción', 'producciones')} sin fecha de entrega: ${names}.`
}

export function progressText({ songs_approved, songs_total }: Delivery): string {
  if (songs_total === 0) return 'Sin canciones'
  return `${songs_approved} de ${songs_total} ${songs_total === 1 ? 'aprobada' : 'aprobadas'}`
}

export function dueText(delivery: Delivery, today: string): string {
  const verb = delivery.bucket === 'overdue' ? 'Venció' : 'Vence'
  return `${verb} el ${dateText(delivery.due_date, today, 'short')}`
}

export function paceText({ forecast }: Delivery, today: string): string {
  return forecast.estimated_finish === null
    ? 'Aún no se puede calcular'
    : `A este ritmo, ${dateText(forecast.estimated_finish, today, 'short')}`
}

export function dialogSubtitle(delivery: Delivery, today: string): string {
  const verb = delivery.bucket === 'overdue' ? 'venció' : 'vence'
  return `${delivery.artist.name} · ${verb} el ${dateText(delivery.due_date, today, 'long')}`
}

export function approvedLabel(daysElapsed: number | null): string {
  if (daysElapsed === null) return 'Aprobadas'
  return daysElapsed === 0 ? 'Aprobadas hoy' : `Aprobadas en ${duration(daysElapsed)}`
}

export const approvedCount = (delivery: Delivery) =>
  plural(delivery.songs_approved, 'canción', 'canciones')

// El servidor manda el ritmo redondeado: un 0 es un ritmo muy lento, no la falta de uno.
export const weeklyPace = (pace: number) =>
  `${pace === 0 ? 'menos de 0,1' : NUMBER.format(pace)} por semana`

export const pendingText = ({ songs_pending, songs_total }: Delivery) =>
  songs_total === 0 ? 'Aún no tiene canciones' : `${songs_pending} de ${songs_total}`

function marginText(daysFromDue: number): string {
  if (daysFromDue === 0) return 'Es el mismo día de tu fecha.'
  const days = Math.abs(daysFromDue)
  const side = daysFromDue > 0 ? 'después' : 'antes'
  return `${days === 1 ? 'Es' : 'Son'} ${plural(days, 'día', 'días')} ${side} de tu fecha.`
}

export function finishText({ forecast }: Delivery, today: string): string {
  if (forecast.estimated_finish === null || forecast.days_from_due === null) {
    return 'Todavía no hay fin estimado.'
  }
  const left = duration(daysBetween(today, forecast.estimated_finish))
  return `Fin estimado: hoy más ${left}. ${marginText(forecast.days_from_due)}`
}

export function stateReason(delivery: Delivery, rules: DashboardDeliveries['rules']): string {
  switch (delivery.state) {
    case 'overdue':
      return delivery.songs_total === 0
        ? 'La fecha de entrega ya pasó y aún no tiene canciones.'
        : 'La fecha de entrega ya pasó y aún faltan canciones.'
    case 'late':
      return 'El fin estimado cae después de la fecha de entrega.'
    case 'tight':
      return `El fin estimado cae en la fecha de entrega o hasta ${rules.tight_days} días antes.`
    case 'on_time':
      return `El fin estimado cae más de ${rules.tight_days} días antes de la fecha de entrega.`
    case 'insufficient_data':
      if (delivery.songs_total === 1) return 'Con una sola canción no hay ritmo que medir.'
      // Con 2 aprobadas ya estaría terminada, así que el mínimo general no se podría cumplir.
      if (delivery.songs_total === 2) {
        return `Hace falta al menos 1 canción aprobada y ${rules.min_days} días desde la primera versión.`
      }
      return `Hacen falta al menos ${rules.min_approvals} canciones aprobadas y ${rules.min_days} días desde la primera versión.`
  }
}
