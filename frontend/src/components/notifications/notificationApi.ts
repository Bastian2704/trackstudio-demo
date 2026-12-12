import { api } from '@/lib/api'

const URL = '/api/v1/notifications'

export type NotificationType =
  'comentario_nuevo' | 'sesion_solicitada' | 'sesion_confirmada' | 'sesion_rechazada'

// «App» para no chocar con la Notification del navegador.
export interface AppNotification {
  id: string
  type: NotificationType
  read_at: string | null
  created_at: string
  production: { id: string; name: string }
  /** Solo en `comentario_nuevo`. `author_name` es null cuando comenta el productor. */
  comment: {
    id: string
    body: string
    timestamp_ms: number
    version_id: string
    version_number: number
    song_id: string
    song_name: string
    author_name: string | null
  } | null
  /** Solo en los avisos de sesión. */
  session: {
    id: string
    starts_at: string
    ends_at: string
    status: string
    rejection_reason: string | null
  } | null
}

export interface NotificationList {
  items: AppNotification[]
  /** Todos los no leídos, no solo los de `items` (el servidor manda los 20 más recientes). */
  unreadCount: number
}

export async function fetchNotifications(): Promise<NotificationList> {
  const res = await api.get<{ data: AppNotification[]; meta: { unread_count: number } }>(URL)
  return { items: res.data.data, unreadCount: res.data.meta.unread_count }
}

export async function markNotificationRead(id: string): Promise<void> {
  await api.post(`${URL}/${id}/read`)
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post(`${URL}/read-all`)
}
