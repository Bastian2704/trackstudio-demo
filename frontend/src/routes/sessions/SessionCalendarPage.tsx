import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import ErrorAlert from '@/components/ErrorAlert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useRoles } from '@/hooks/useRole'
import type { ApiErrorBody } from '@/lib/api'
import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { TITLE_CLASS } from '../artists/artistStyles'
import {
  conflictOf,
  displayOf,
  fullDay,
  NAV_LABELS,
  parseDay,
  parseView,
  periodTitle,
  rangeOf,
  shift,
  timeRange,
  visibleDays,
  VIEWS,
  type View,
} from './calendar'
import CalendarView, { Legend } from './CalendarViews'
import {
  cancelSession,
  confirmSession,
  fetchSessions,
  type SessionStatus,
  type StudioSession,
} from './sessionApi'
import SessionFormDialog from './SessionFormDialog'
import { formValuesAt, type SessionFormValues } from './sessionSchema'

const STATUS_LABELS: Record<SessionStatus, string> = {
  confirmada: 'Confirmada',
  solicitada: 'Solicitada',
  cancelada: 'Cancelada',
}

// El artista solo cancela con esta antelación; el servidor aplica la misma regla.
const ARTIST_CANCEL_NOTICE_MS = 36 * 60 * 60 * 1000

// Vacío deja el pie sin enlace.
const CONTACT_EMAIL = import.meta.env.VITE_STUDIO_CONTACT_EMAIL

// El detalle sigue abierto debajo de la confirmación de cancelación.
type Open =
  | { kind: 'nueva'; initial?: SessionFormValues }
  | { kind: 'detalle' | 'editar' | 'cancelar'; session: StudioSession }
  | null

type Notice = { kind: 'status' | 'error'; text: string } | null

function schedule(session: StudioSession): string {
  const startDay = ecuadorDay(session.starts_at)
  const endDay = ecuadorDay(session.ends_at)
  if (startDay === endDay) return `${fullDay(startDay)} · ${timeRange(session)}`
  return `${fullDay(startDay)}, ${ecuadorTime(session.starts_at)} – ${fullDay(endDay)}, ${ecuadorTime(session.ends_at)}`
}

// Cancelar una solicitud es retirarla (artista) o rechazarla (productor).
function cancelTexts(session: StudioSession, artist: boolean) {
  if (session.status !== 'solicitada') {
    return {
      title: '¿Cancelar esta sesión?',
      description: 'Quedará en el historial como cancelada y el horario quedará libre.',
      action: 'Sí, cancelar',
      done: 'Sesión cancelada.',
    }
  }
  return artist
    ? {
        title: '¿Cancelar esta solicitud?',
        description: 'El productor ya no la verá como pendiente.',
        action: 'Sí, cancelar',
        done: 'Solicitud cancelada.',
      }
    : {
        title: '¿Rechazar esta solicitud?',
        description: 'La solicitud quedará en el historial como cancelada.',
        action: 'Sí, rechazar',
        done: 'Solicitud rechazada.',
      }
}

/** Primer mensaje de validación del servidor entre las claves dadas. */
function validationMessage(error: unknown, keys: string[]): string | undefined {
  const body = isAxiosError<ApiErrorBody>(error) ? error.response?.data : undefined
  if (body?.code !== 'VALIDATION_ERROR') return undefined
  return keys.map((key) => body.errors?.[key]?.[0]).find(Boolean)
}

export default function SessionCalendarPage() {
  const queryClient = useQueryClient()
  const roles = useRoles()
  const artist = roles.includes('artista') && !roles.includes('productor')
  const createLabel = artist ? 'Solicitar sesión' : 'Nueva sesión'
  const [params, setParams] = useSearchParams()
  const view = parseView(params.get('vista'))
  const day = parseDay(params.get('fecha'))
  const days = visibleDays(view, day)
  const range = rangeOf(days)

  const [open, setOpen] = useState<Open>(null)
  const [notice, setNotice] = useState<Notice>(null)

  const query = useQuery({
    queryKey: ['studio-sessions', range.from, range.to],
    queryFn: () => fetchSessions(range),
  })

  const settle = () => {
    setOpen(null)
    void queryClient.invalidateQueries({ queryKey: ['studio-sessions'] })
  }

  const cancelMutation = useMutation({
    mutationFn: (session: StudioSession) => cancelSession(session.id),
    onSuccess: (_, session) =>
      setNotice({ kind: 'status', text: cancelTexts(session, artist).done }),
    onError: (error) =>
      setNotice({
        kind: 'error',
        text:
          validationMessage(error, ['status', 'starts_at']) ??
          'No se pudo cancelar la sesión. Inténtalo de nuevo.',
      }),
    onSettled: settle,
  })

  const confirmMutation = useMutation({
    mutationFn: (session: StudioSession) => confirmSession(session.id),
    onSuccess: () => setNotice({ kind: 'status', text: 'Solicitud confirmada.' }),
    onError: (error) =>
      setNotice({
        kind: 'error',
        text:
          validationMessage(error, ['starts_at', 'status', 'production_id']) ??
          'No se pudo confirmar la solicitud. Inténtalo de nuevo.',
      }),
    onSettled: settle,
  })

  const go = (nextView: View, nextDay: string) => setParams({ vista: nextView, fecha: nextDay })
  const labels = NAV_LABELS[view]
  const sessions = query.data?.sessions ?? []
  const busy = query.data?.busy ?? []
  // Una solicitud choca con las confirmadas visibles: las propias y, para el artista, las ajenas.
  const blockers = [...sessions.filter((s) => s.status === 'confirmada'), ...busy]
  // «Ahora» es cuando llegaron los datos: el render queda puro y cada recarga lo actualiza.
  const now = query.dataUpdatedAt
  const stateOf = (s: StudioSession) => displayOf(s, blockers, now)
  const selected = open && open.kind !== 'nueva' ? open.session : null

  // Qué muestra el detalle según el rol, el estado y cuánto falta para la sesión.
  const detail = (session: StudioSession) => {
    const display = displayOf(session, blockers, now)
    const startsIn = Date.parse(session.starts_at) - now
    const active = session.status !== 'cancelada'
    const conflict = display === 'horario ocupado' ? conflictOf(session, blockers) : undefined

    if (artist) {
      const upcoming = active && startsIn > 0
      const canCancel = upcoming && startsIn >= ARTIST_CANCEL_NOTICE_MS
      return {
        display,
        notice:
          upcoming && conflict
            ? 'Ese horario ya está ocupado. Cambia la solicitud a otro horario o cancélala.'
            : null,
        edit: upcoming && session.status === 'solicitada' ? 'Editar solicitud' : null,
        cancel: canCancel
          ? session.status === 'solicitada'
            ? 'Cancelar solicitud'
            : 'Cancelar sesión'
          : null,
        confirm: false,
        footer: upcoming,
      }
    }

    if (session.status === 'solicitada') {
      return {
        display,
        notice:
          display === 'sin confirmar'
            ? 'Esta solicitud ya pasó sin confirmarse. Confírmala si la sesión se realizó o recházala si no.'
            : conflict
              ? `Choca con una sesión confirmada de ${ecuadorTime(conflict.starts_at)} a ${ecuadorTime(conflict.ends_at)}. Recházala para que el artista pida otro horario.`
              : null,
        edit: null,
        cancel: 'Rechazar solicitud',
        confirm: true,
        footer: false,
      }
    }

    return {
      display,
      notice: null,
      edit: active ? 'Editar' : null,
      cancel: active ? 'Cancelar sesión' : null,
      confirm: false,
      footer: false,
    }
  }

  const current = selected ? detail(selected) : null
  const confirmTexts = selected ? cancelTexts(selected, artist) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={TITLE_CLASS}>Sesiones de estudio</h1>
        <Button onClick={() => setOpen({ kind: 'nueva' })}>
          <Plus aria-hidden="true" />
          {createLabel}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div role="group" aria-label="Vista" className="flex gap-1">
          {VIEWS.map(({ value, label }) => (
            <Button
              key={value}
              variant={value === view ? 'default' : 'outline'}
              size="sm"
              aria-pressed={value === view}
              onClick={() => go(value, day)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={labels.prev}
            onClick={() => go(view, shift(view, day, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={labels.next}
            onClick={() => go(view, shift(view, day, 1))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <h2 className="text-xl font-semibold first-letter:uppercase">
          {periodTitle(view, day, days)}
        </h2>
      </div>

      {notice?.kind === 'status' && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice.text}
        </p>
      )}
      {notice?.kind === 'error' && <ErrorAlert>{notice.text}</ErrorAlert>}

      {query.isError ? (
        <ErrorAlert>No se pudo cargar el calendario.</ErrorAlert>
      ) : (
        <>
          <Legend withBusy={artist} />
          <CalendarView
            view={view}
            day={day}
            days={days}
            sessions={sessions}
            busy={busy}
            stateOf={stateOf}
            createLabel={createLabel}
            onOpen={(session) => setOpen({ kind: 'detalle', session })}
            onCreate={(d, hour) => setOpen({ kind: 'nueva', initial: formValuesAt(d, hour) })}
          />
          {query.isSuccess && sessions.length === 0 && busy.length === 0 && (
            <p className="text-sm text-muted-foreground">No hay sesiones en este periodo.</p>
          )}
        </>
      )}

      {selected &&
        current &&
        confirmTexts &&
        (open?.kind === 'detalle' || open?.kind === 'cancelar') && (
          <Dialog
            open
            onOpenChange={(isOpen) => {
              if (!isOpen && open.kind === 'detalle') setOpen(null)
            }}
          >
            <DialogContent>
              <DialogTitle>Detalle de la sesión</DialogTitle>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                {[
                  ['Artista', selected.production.artist.name],
                  ['Horario', schedule(selected)],
                  ['Producción', selected.production.name],
                  [
                    'Estado',
                    current.display === 'sin confirmar'
                      ? 'Sin confirmar'
                      : STATUS_LABELS[selected.status],
                  ],
                  [
                    'Registrada por',
                    selected.creator.role === 'productor' ? 'Productor' : selected.creator.name,
                  ],
                  ['Notas', selected.notes ?? 'Sin notas.'],
                ].map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className={cn('break-words', label === 'Notas' && 'whitespace-pre-wrap')}>
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {current.notice && <p className="text-sm">{current.notice}</p>}
              {(current.cancel || current.edit || current.confirm) && (
                <div className="flex justify-end gap-2">
                  {current.cancel && (
                    <Button
                      variant="outline"
                      onClick={() => setOpen({ kind: 'cancelar', session: selected })}
                    >
                      {current.cancel}
                    </Button>
                  )}
                  {current.edit && (
                    <Button onClick={() => setOpen({ kind: 'editar', session: selected })}>
                      {current.edit}
                    </Button>
                  )}
                  {current.confirm && (
                    <Button
                      disabled={confirmMutation.isPending}
                      onClick={() => confirmMutation.mutate(selected)}
                    >
                      Confirmar solicitud
                    </Button>
                  )}
                </div>
              )}
              {current.footer && (
                <p className="text-sm text-muted-foreground">
                  Puedes cancelar hasta 36 horas antes de la sesión. Si necesitas cancelar con menos
                  tiempo, escribe directamente al productor
                  {CONTACT_EMAIL ? (
                    <>
                      :{' '}
                      <a href={`mailto:${CONTACT_EMAIL}`} className="underline">
                        {CONTACT_EMAIL}
                      </a>
                      .
                    </>
                  ) : (
                    '.'
                  )}
                </p>
              )}

              <AlertDialog
                open={open.kind === 'cancelar'}
                onOpenChange={(isOpen) => {
                  if (!isOpen && !cancelMutation.isPending) {
                    setOpen({ kind: 'detalle', session: selected })
                  }
                }}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{confirmTexts.title}</AlertDialogTitle>
                    <AlertDialogDescription>{confirmTexts.description}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={cancelMutation.isPending}>
                      Volver
                    </AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(selected)}
                    >
                      {confirmTexts.action}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </DialogContent>
          </Dialog>
        )}

      {(open?.kind === 'nueva' || open?.kind === 'editar') && (
        <SessionFormDialog
          session={open.kind === 'editar' ? open.session : undefined}
          initial={open.kind === 'nueva' ? open.initial : undefined}
          request={artist}
          onClose={() => setOpen(null)}
          onSaved={(text) => {
            setOpen(null)
            setNotice({ kind: 'status', text })
          }}
        />
      )}
    </div>
  )
}
