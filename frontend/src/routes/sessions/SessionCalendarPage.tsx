import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Check, ChevronLeft, ChevronRight, CircleX, Pencil, Plus, X } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useIsPhone } from '@/hooks/useIsPhone'
import { useRoles } from '@/hooks/useRole'
import type { ApiErrorBody } from '@/lib/api'
import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { LABEL_CLASS } from '../artists/artistStyles'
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
  type Display,
  type View,
} from './calendar'
import CalendarView, { Legend } from './CalendarViews'
import {
  cancelSession,
  confirmSession,
  fetchSessions,
  rejectSession,
  respondAttendance,
  type SessionAttendance,
  type SessionStatus,
  type StudioSession,
} from './sessionApi'
import SessionFormDialog from './SessionFormDialog'
import { formValuesAt, type SessionFormValues } from './sessionSchema'

const STATUS_LABELS: Record<SessionStatus, string> = {
  confirmada: 'Confirmada',
  solicitada: 'Solicitada',
  cancelada: 'Cancelada',
  rechazada: 'Rechazada',
}

const ATTENDANCE_LABELS: Record<SessionAttendance, string> = {
  sin_responder: 'Sin responder',
  asistira: 'Asistirá',
  no_asistira: 'No podrá asistir',
}

const ATTENDANCE_OPTIONS = [
  { value: 'asistira', label: 'Asistiré' },
  { value: 'no_asistira', label: 'No podré asistir' },
] as const

type Answer = (typeof ATTENDANCE_OPTIONS)[number]['value']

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
        description: 'El artista la verá como rechazada y podrá pedir otro horario.',
        action: 'Sí, rechazar',
        done: 'Solicitud rechazada.',
      }
}

interface DetailBlock {
  label: string
  value: string
  wide?: boolean
  /** Texto libre: respeta los saltos de línea. */
  prose?: boolean
}

// El artista no ve su propio nombre: el horario ocupa la fila entera.
function detailBlocks(session: StudioSession, display: Display, artist: boolean): DetailBlock[] {
  return [
    ...(artist ? [] : [{ label: 'Artista', value: session.production.artist.name }]),
    { label: 'Horario', value: schedule(session), wide: artist },
    { label: 'Producción relacionada', value: session.production.name, wide: true },
    {
      label: 'Estado',
      value: display === 'sin confirmar' ? 'Sin confirmar' : STATUS_LABELS[session.status],
    },
    // Una solicitud la pidió el artista, y en una cancelada o rechazada la respuesta ya no sirve.
    ...(!artist && session.status === 'confirmada'
      ? [{ label: 'Asistencia del artista', value: ATTENDANCE_LABELS[session.artist_attendance] }]
      : []),
    {
      label: 'Registrada por',
      value: session.creator.role === 'productor' ? 'Productor' : (session.creator.name ?? ''),
    },
    ...(session.rejection_reason
      ? [{ label: 'Motivo del rechazo', value: session.rejection_reason, wide: true, prose: true }]
      : []),
    { label: 'Nota', value: session.notes ?? 'Sin notas.', wide: true, prose: true },
  ]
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
  const phone = useIsPhone()

  const [open, setOpen] = useState<Open>(null)
  // La pestaña puede pasar horas abierta sin recargar: si se puede responder la asistencia se
  // mide contra el momento en que se abrió el detalle, no contra la última carga del calendario.
  const [openedAt, setOpenedAt] = useState(0)
  const [notice, setNotice] = useState<Notice>(null)
  const [reason, setReason] = useState('')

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

  const rejectMutation = useMutation({
    mutationFn: (session: StudioSession) => rejectSession(session.id, reason.trim() || null),
    onSuccess: () => setNotice({ kind: 'status', text: 'Solicitud rechazada.' }),
    onError: (error) =>
      setNotice({
        kind: 'error',
        text:
          validationMessage(error, ['status', 'reason']) ??
          'No se pudo rechazar la solicitud. Inténtalo de nuevo.',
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

  // Responder no cambia el estado de la sesión: el panel sigue abierto con la respuesta nueva.
  const attendanceMutation = useMutation({
    mutationFn: ({ session, answer }: { session: StudioSession; answer: Answer }) =>
      respondAttendance(session.id, answer),
    onSuccess: (session) => {
      setOpen((prev) =>
        prev?.kind === 'detalle' && prev.session.id === session.id
          ? { kind: 'detalle', session }
          : prev,
      )
      void queryClient.invalidateQueries({ queryKey: ['studio-sessions'] })
    },
    onError: (error) => {
      setNotice({
        kind: 'error',
        text:
          validationMessage(error, ['status', 'starts_at']) ??
          'No se pudo guardar tu respuesta. Inténtalo de nuevo.',
      })
      settle()
    },
  })

  const go = (nextView: View, nextDay: string) => setParams({ vista: nextView, fecha: nextDay })
  const labels = NAV_LABELS[view]
  const sessions = query.data?.sessions ?? []
  const busy = query.data?.busy ?? []
  // Una solicitud choca con las confirmadas visibles: las propias y, para el artista, las ajenas.
  const blockers = [...sessions.filter((s) => s.status === 'confirmada'), ...busy]
  // «Ahora» es cuando llegaron los datos: el render queda puro y cada recarga lo actualiza.
  const now = query.dataUpdatedAt
  const today = now ? ecuadorDay(new Date(now).toISOString()) : undefined
  const stateOf = (s: StudioSession) => displayOf(s, blockers, now)
  const selected = open && open.kind !== 'nueva' ? open.session : null

  // Qué muestra el detalle según el rol, el estado y cuánto falta para la sesión.
  const detail = (session: StudioSession) => {
    const display = displayOf(session, blockers, now)
    const startsIn = Date.parse(session.starts_at) - now
    const active = session.status !== 'cancelada' && session.status !== 'rechazada'
    const conflict = display === 'horario ocupado' ? conflictOf(session, blockers) : undefined

    if (artist) {
      const upcoming = active && startsIn > 0
      const canCancel = upcoming && startsIn >= ARTIST_CANCEL_NOTICE_MS
      return {
        display,
        // Se responde hasta que la sesión empieza; el servidor aplica la misma regla.
        attendance: session.status === 'confirmada' && Date.parse(session.starts_at) > openedAt,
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
        attendance: false,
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
      attendance: false,
      notice: null,
      edit: active ? 'Editar' : null,
      cancel: active ? 'Cancelar sesión' : null,
      confirm: false,
      footer: false,
    }
  }

  const current = selected ? detail(selected) : null
  const confirmTexts = selected ? cancelTexts(selected, artist) : null
  // El productor no cancela solicitudes: las rechaza, con motivo opcional.
  const rejecting = !artist && selected?.status === 'solicitada'
  const closing = cancelMutation.isPending || rejectMutation.isPending

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <h1 className="text-base font-bold text-accent-foreground">Sesiones de estudio</h1>
          <div
            role="group"
            aria-label="Vista"
            className="flex rounded-[4px] border border-border bg-sidebar p-[5px]"
          >
            {VIEWS.map(({ value, label }) => (
              <Button
                key={value}
                variant="ghost"
                size="sm"
                aria-pressed={value === view}
                onClick={() => go(value, day)}
                className={cn(
                  'rounded-[6px] px-4 text-xs font-medium hover:bg-accent hover:text-accent-foreground',
                  value === view &&
                    'bg-accent-foreground font-bold text-[#32009a] hover:bg-accent-foreground hover:text-[#32009a]',
                )}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-10"
              aria-label={labels.prev}
              onClick={() => go(view, shift(view, day, -1))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <h2 className="min-w-[120px] text-center text-base font-bold first-letter:uppercase">
              {periodTitle(view, day, days)}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              className="size-10"
              aria-label={labels.next}
              onClick={() => go(view, shift(view, day, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          {/* En el teléfono, Mes y Semana no tienen huecos para crear: se parte del día elegido. */}
          <Button
            onClick={() =>
              setOpen({
                kind: 'nueva',
                initial: phone && view !== 'dia' ? formValuesAt(day) : undefined,
              })
            }
          >
            <Plus aria-hidden="true" />
            {createLabel}
          </Button>
        </div>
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
            today={today}
            createLabel={createLabel}
            onOpen={(session) => {
              setOpenedAt(Date.now())
              setOpen({ kind: 'detalle', session })
            }}
            onCreate={(d, hour) => setOpen({ kind: 'nueva', initial: formValuesAt(d, hour) })}
            phone={phone}
            onSelectDay={(d) => go(view, d)}
            loaded={query.isSuccess}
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
            {/* Con el scroll bloqueado se reserva el hueco de la barra; el panel lo cubre. */}
            <DialogContent className="top-0 right-[calc(100%-100vw)] left-auto flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 border-l border-[#2e2e2e] bg-popover p-0 data-open:zoom-in-100 data-open:slide-in-from-right data-closed:zoom-out-100 data-closed:slide-out-to-right sm:max-w-[24rem]">
              <div className="flex items-center justify-between gap-4 px-6 pt-6 pb-8">
                <DialogTitle className="text-base font-bold text-accent-foreground">
                  Detalle de la sesión
                </DialogTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Cerrar"
                  className="-mr-2 size-10"
                  onClick={() => setOpen(null)}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              <div className="flex-1 space-y-6 overflow-y-auto px-6">
                <dl className="grid grid-cols-2 gap-4">
                  {detailBlocks(selected, current.display, artist).map((block) => (
                    <div key={block.label} className={cn('space-y-2', block.wide && 'col-span-2')}>
                      <dt className={LABEL_CLASS}>{block.label}</dt>
                      <dd
                        className={cn(
                          'rounded-lg border border-input bg-input/30 px-2.5 py-2 text-sm break-words',
                          block.prose && 'whitespace-pre-wrap italic',
                        )}
                      >
                        {block.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {current.attendance && (
                  <div role="group" aria-labelledby="attendance-label" className="space-y-2">
                    <p id="attendance-label" className={LABEL_CLASS}>
                      ¿Podrás asistir?
                    </p>
                    <div className="grid grid-cols-2 gap-4">
                      {ATTENDANCE_OPTIONS.map(({ value, label }) => {
                        const pressed = selected.artist_attendance === value
                        return (
                          <Button
                            key={value}
                            variant={pressed ? 'default' : 'outline'}
                            className="h-10"
                            aria-pressed={pressed}
                            disabled={attendanceMutation.isPending}
                            // Repetir la respuesta que ya está guardada no hace nada.
                            onClick={() =>
                              !pressed &&
                              attendanceMutation.mutate({ session: selected, answer: value })
                            }
                          >
                            {label}
                          </Button>
                        )
                      })}
                    </div>
                  </div>
                )}
                {current.notice && <p className="text-sm">{current.notice}</p>}
              </div>
              {(current.cancel || current.edit || current.confirm || current.footer) && (
                <div className="space-y-6 p-6">
                  {(current.cancel || current.edit || current.confirm) && (
                    <div className="grid grid-cols-2 gap-4 [&>:only-child]:col-span-2">
                      {current.edit && (
                        <Button
                          variant="outline"
                          className="h-10"
                          onClick={() => setOpen({ kind: 'editar', session: selected })}
                        >
                          <Pencil aria-hidden="true" />
                          {current.edit}
                        </Button>
                      )}
                      {current.cancel && (
                        <Button
                          variant="outline"
                          className="h-10 border-destructive [&_svg]:text-destructive"
                          onClick={() => {
                            setReason('')
                            setOpen({ kind: 'cancelar', session: selected })
                          }}
                        >
                          <CircleX aria-hidden="true" />
                          {current.cancel}
                        </Button>
                      )}
                      {current.confirm && (
                        <Button
                          className="h-10"
                          disabled={confirmMutation.isPending}
                          onClick={() => confirmMutation.mutate(selected)}
                        >
                          <Check aria-hidden="true" />
                          Confirmar solicitud
                        </Button>
                      )}
                    </div>
                  )}
                  {current.footer && (
                    <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                      Puedes cancelar hasta 36 horas antes de la sesión. Si necesitas cancelar con
                      menos tiempo, escribe directamente al productor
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
                </div>
              )}

              <AlertDialog
                open={open.kind === 'cancelar'}
                onOpenChange={(isOpen) => {
                  if (!isOpen && !closing) {
                    setOpen({ kind: 'detalle', session: selected })
                  }
                }}
              >
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{confirmTexts.title}</AlertDialogTitle>
                    <AlertDialogDescription>{confirmTexts.description}</AlertDialogDescription>
                  </AlertDialogHeader>
                  {rejecting && (
                    <div className="space-y-2">
                      <Label htmlFor="rejection-reason">Motivo (opcional)</Label>
                      <Textarea
                        id="rejection-reason"
                        className="bg-muted"
                        maxLength={500}
                        disabled={closing}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </div>
                  )}
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={closing}>Volver</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      disabled={closing}
                      onClick={() =>
                        rejecting
                          ? rejectMutation.mutate(selected)
                          : cancelMutation.mutate(selected)
                      }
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
