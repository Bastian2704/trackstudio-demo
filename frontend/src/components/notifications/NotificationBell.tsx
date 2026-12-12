import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  CircleAlert,
  Inbox,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { ecuadorDay, formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { schedule } from '@/routes/sessions/calendar'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type NotificationType,
} from './notificationApi'

const QUERY_KEY = ['notifications']
// Límite: una petición por minuto y pestaña visible. Subir el intervalo si el API limita más.
const POLL_MS = 60_000
const foco = 'focus-visible:outline-2 focus-visible:outline-ring'

const TYPES: Record<NotificationType, { Icon: LucideIcon; tone: string; title: string }> = {
  comentario_nuevo: { Icon: MessageSquare, tone: 'text-sidebar-primary', title: '' },
  sesion_solicitada: {
    Icon: CalendarPlus,
    tone: 'text-sidebar-primary',
    title: 'Nueva solicitud de sesión',
  },
  sesion_confirmada: { Icon: CalendarCheck, tone: 'text-success', title: 'Sesión confirmada' },
  sesion_rechazada: { Icon: CalendarX, tone: 'text-destructive', title: 'Sesión rechazada' },
}

/** Título, líneas de detalle y destino de un aviso. */
function describeNotification(n: AppNotification) {
  const { comment, session } = n
  if (comment) {
    const author = comment.author_name ?? 'El productor'
    return {
      title: `${author} comentó en «${comment.song_name}» · v${comment.version_number}`,
      details: [`“${comment.body}”`],
      // Lleva a la canción: el historial no abre una versión concreta desde la URL.
      to: `/canciones/${comment.song_id}`,
    }
  }

  const details = session ? [schedule(session)] : []
  if (session?.rejection_reason) details.push(`Motivo: “${session.rejection_reason}”`)
  return {
    title: TYPES[n.type].title,
    details,
    // El calendario abre el día de la sesión en hora de Ecuador.
    to: session ? `/sesiones?fecha=${ecuadorDay(session.starts_at)}` : '/sesiones',
  }
}

export default function NotificationBell({ onOpen }: { onOpen?: () => void }) {
  const queryClient = useQueryClient()
  const panelId = useId()
  const headingId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [markAllFailed, setMarkAllFailed] = useState(false)

  // Se consulta aunque la lista esté cerrada: el contador se ve siempre.
  // TanStack no consulta con la pestaña oculta y vuelve a consultar al recuperar el foco.
  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: fetchNotifications,
    refetchInterval: POLL_MS,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })

  // Sin mensaje de error: si falla, el aviso sigue sin leer y se puede volver a abrir.
  const markRead = useMutation({ mutationFn: markNotificationRead, onSettled: refresh })
  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onError: () => setMarkAllFailed(true),
    onSettled: refresh,
  })

  function close() {
    setOpen(false)
    setMarkAllFailed(false)
  }

  // Clic fuera y Escape cierran; solo se escuchan con la lista abierta.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
        setMarkAllFailed(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      setMarkAllFailed(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function toggle() {
    if (open) {
      close()
      return
    }
    setOpen(true)
    onOpen?.()
  }

  const data = query.data
  const unread = data?.unreadCount ?? 0

  // Con datos se muestran aunque la última consulta haya fallado.
  let body
  if (data && data.items.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 px-4 py-8 text-sm text-muted-foreground">
        <Inbox className="size-6 text-placeholder" aria-hidden />
        <p>No tienes notificaciones.</p>
      </div>
    )
  } else if (data) {
    body = (
      <ul className="min-h-0 flex-1 divide-y divide-sidebar-border/50 overflow-y-auto">
        {data.items.map((n) => {
          const { title, details, to } = describeNotification(n)
          const { Icon, tone } = TYPES[n.type]
          const isUnread = n.read_at === null
          const footer = `${n.production.name} · ${formatDateTime(n.created_at)}`
          // El nombre se arma a mano: leído del contenido, los fragmentos quedan pegados.
          const label = [isUnread ? `Sin leer: ${title}` : title, ...details, footer].join('. ')
          return (
            <li key={n.id}>
              <Link
                to={to}
                aria-label={label}
                data-leido={isUnread ? 'false' : 'true'}
                onClick={() => {
                  // Se navega sin esperar la respuesta.
                  if (isUnread) markRead.mutate(n.id)
                  close()
                }}
                className={cn(
                  'flex min-h-11 gap-3 px-4 py-3 hover:bg-sidebar-accent',
                  foco,
                  isUnread && 'bg-sidebar-accent',
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-border/40">
                  <Icon className={cn('size-4', tone)} aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    className={cn(
                      'text-sm text-foreground',
                      isUnread ? 'font-semibold' : 'font-medium',
                    )}
                  >
                    {title}
                  </span>
                  {details.map((line) => (
                    <span key={line} className="line-clamp-2 text-[13px] text-muted-foreground">
                      {line}
                    </span>
                  ))}
                  <span className="text-xs text-placeholder">{footer}</span>
                </span>
                {isUnread && (
                  <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    )
  } else if (query.isError) {
    body = (
      <div className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm">
        <CircleAlert className="size-6 text-destructive" aria-hidden />
        <p role="alert">No se pudieron cargar las notificaciones.</p>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
          Reintentar
        </Button>
      </div>
    )
  } else {
    body = (
      <div role="status">
        <span className="sr-only">Cargando notificaciones…</span>
        <div aria-hidden className="divide-y divide-sidebar-border/50">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-3 px-4 py-3">
              <div className="size-8 shrink-0 animate-pulse rounded-full bg-border/50" />
              <div className="flex flex-1 flex-col gap-1.5">
                <div className="h-2.5 w-3/4 animate-pulse rounded bg-border/50" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-border/50" />
                <div className="h-2.5 w-2/5 animate-pulse rounded bg-border/50" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={unread > 0 ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={cn(
          'relative rounded-lg p-2 text-muted-foreground hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent',
          foco,
        )}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-3 font-bold text-primary-foreground"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <span aria-live="polite" className="sr-only">
        {unread > 0 ? `${unread} notificaciones sin leer` : ''}
      </span>

      {/* Teléfono y tableta: a todo el ancho bajo la barra fija. Escritorio: bajo la campana. */}
      <section
        id={panelId}
        aria-labelledby={headingId}
        hidden={!open}
        className="z-30 flex max-h-[70vh] flex-col overflow-hidden border-sidebar-border bg-sidebar shadow-xl max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:border-b lg:absolute lg:top-full lg:right-0 lg:mt-1 lg:w-[380px] lg:rounded-xl lg:border"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border py-3 pr-3 pl-4">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            Notificaciones
          </h2>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={markAll.isPending}
              onClick={() => {
                setMarkAllFailed(false)
                markAll.mutate()
              }}
              className="text-[13px] text-sidebar-primary"
            >
              Marcar todas como leídas
            </Button>
          )}
        </div>
        {markAllFailed && (
          <p role="alert" className="px-4 pt-3 text-sm text-destructive">
            No se pudieron marcar como leídas. Inténtalo de nuevo.
          </p>
        )}
        {body}
      </section>
    </div>
  )
}
