import type { AppNotification, NotificationType } from '@/components/notifications/notificationApi'

/*
 * TS-82 — dobles de avisos (spec frontend TS-82 §4.1).
 *
 * `aviso(n)` es el `NotificationResource` de un comentario nuevo sin leer
 * (backend TS-82 §3.5): Luna Rivera en «Noche de Neón» v3, de «Álbum Aurora»,
 * creado el 12 de diciembre de 2026 a las 10:42 en UTC-5. `avisoDeSesion`
 * cambia el comentario por una sesión del 15 de diciembre, de 14:00 a 16:00 en
 * UTC-5. El id se deriva de `n`, así cada test puede reconstruir la URL.
 */
export function idDeAviso(n: number) {
  return `9d500000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

export const ID_CANCION = '9d4a0000-0000-4000-8000-000000000001'

const BASE = {
  read_at: null,
  created_at: '2026-12-12T15:42:00+00:00',
  production: { id: '9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f', name: 'Álbum Aurora' },
}

export function aviso(n: number, cambios: Partial<AppNotification> = {}): AppNotification {
  return {
    ...BASE,
    id: idDeAviso(n),
    type: 'comentario_nuevo',
    comment: {
      id: `9d510000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      body: 'En 1:22 la voz queda baja frente al bajo.',
      timestamp_ms: 82000,
      version_id: '9d4b0000-0000-4000-8000-000000000003',
      version_number: 3,
      song_id: ID_CANCION,
      song_name: 'Noche de Neón',
      author_name: 'Luna Rivera',
    },
    session: null,
    ...cambios,
  }
}

const ESTADO_DE: Record<Exclude<NotificationType, 'comentario_nuevo'>, string> = {
  sesion_solicitada: 'solicitada',
  sesion_confirmada: 'confirmada',
  sesion_rechazada: 'rechazada',
}

export function avisoDeSesion(
  n: number,
  type: Exclude<NotificationType, 'comentario_nuevo'>,
  cambios: Partial<NonNullable<AppNotification['session']>> = {},
): AppNotification {
  return {
    ...BASE,
    id: idDeAviso(n),
    type,
    comment: null,
    session: {
      id: `9d3f0000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      starts_at: '2026-12-15T19:00:00+00:00',
      ends_at: '2026-12-15T21:00:00+00:00',
      status: ESTADO_DE[type],
      rejection_reason: null,
      ...cambios,
    },
  }
}

/** Respuesta de GET /notifications; por defecto cuenta los no leídos de `items`. */
export function listaDeAvisos(items: AppNotification[], unread_count?: number) {
  return {
    status: 200,
    data: {
      data: items,
      meta: { unread_count: unread_count ?? items.filter((a) => a.read_at === null).length },
    },
  }
}
