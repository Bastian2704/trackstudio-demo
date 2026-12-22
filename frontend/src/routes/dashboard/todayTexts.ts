import { ecuadorDay } from '@/lib/dates'
import { shortWeekday, timeRange } from '../sessions/calendar'
import type { PendingTask, WaitingSide } from './dashboardApi'
import { dateText, daysBetween, missingSongs, plural, withUnit } from './kpiTexts'

export const calendarDayPath = (startsAt: string) =>
  `/sesiones?vista=dia&fecha=${ecuadorDay(startsAt)}`

// Días de calendario en Ecuador, no tramos de 24 h: lo de anoche ya es «hace 1 día».
const daysSince = (iso: string, today: string) => daysBetween(ecuadorDay(iso), today)

function agoText(iso: string, today: string): string {
  const days = daysSince(iso, today)
  return days === 0 ? 'hoy' : `hace ${plural(days, 'día', 'días')}`
}

function sessionDay(startsAt: string, today: string): string {
  const day = ecuadorDay(startsAt)
  return day === today ? 'hoy' : `${shortWeekday(day)} ${dateText(day, today, 'short')}`
}

interface PendingTexts {
  what: string
  detail: string
  action: string
  to: string
}

export function pendingTexts(task: PendingTask, today: string): PendingTexts {
  const artist = task.artist.name

  switch (task.type) {
    case 'delivery': {
      const name = `Producción «${task.production.name}»`
      const due = dateText(task.due_date, today, 'short')
      const link = { action: 'Abrir', to: `/producciones/${task.production.id}/editar` }
      if (task.state === 'overdue') {
        return {
          what: `${name} venció el ${due}`,
          detail: `${artist} · ${missingSongs(task)}`,
          ...link,
        }
      }
      const finish = dateText(task.estimated_finish, today, 'short')
      return {
        what: `${name} no llega a su fecha`,
        detail: `${artist} · vence el ${due}; a este ritmo, ${finish}`,
        ...link,
      }
    }
    case 'review_overdue': {
      const waited = plural(daysSince(task.waiting_since, today), 'día', 'días')
      return {
        what: `Canción «${task.song.name}» v${task.version_number} lleva ${waited} sin respuesta`,
        detail: `${artist} · Producción «${task.production.name}»`,
        action: 'Abrir',
        to: `/canciones/${task.song.id}/editar`,
      }
    }
    case 'changes_requested':
      return {
        what: `Cambios pedidos en la canción «${task.song.name}» v${task.version_number}`,
        detail: `${artist} · Producción «${task.production.name}» · ${agoText(task.decided_at, today)}`,
        action: 'Subir',
        to: `/canciones/${task.song.id}/editar`,
      }
    case 'session_request':
      return {
        what: `Solicitud de sesión: ${sessionDay(task.session.starts_at, today)}, ${timeRange(task.session)}`,
        detail: `${artist} · Producción «${task.production.name}»`,
        action: 'Responder',
        to: calendarDayPath(task.session.starts_at),
      }
    case 'invitation_expired':
      return {
        what: `Venció la invitación de ${artist}`,
        detail: `Producción «${task.production.name}» · ${agoText(task.expired_at, today)}`,
        action: 'Abrir',
        to: `/producciones/${task.production.id}/editar`,
      }
  }
}

// Los ids solo son únicos dentro de su tipo: por eso el tipo va delante.
export function pendingKey(task: PendingTask): string {
  switch (task.type) {
    case 'delivery':
      return `${task.type}-${task.production.id}`
    case 'review_overdue':
    case 'changes_requested':
      return `${task.type}-${task.song.id}`
    case 'session_request':
      return `${task.type}-${task.session.id}`
    case 'invitation_expired':
      return `${task.type}-${task.artist.id}`
  }
}

export function waitingText({ hours, share }: WaitingSide): string {
  if (hours === null) return 'Sin esperas'
  // El mismo formato que la tarjeta «Respuesta del artista»: las dos cifras se comparan.
  const average = `${withUnit('artist_response_time', hours)} de media`
  return share === null ? average : `${average} · ${share} %`
}
