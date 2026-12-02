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
import type { ApiErrorBody } from '@/lib/api'
import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { TITLE_CLASS } from '../artists/artistStyles'
import {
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
import CalendarView from './CalendarViews'
import { cancelSession, fetchSessions, type SessionStatus, type StudioSession } from './sessionApi'
import SessionFormDialog from './SessionFormDialog'
import { formValuesAt, type SessionFormValues } from './sessionSchema'

const STATUS_LABELS: Record<SessionStatus, string> = {
  confirmada: 'Confirmada',
  solicitada: 'Solicitada',
  cancelada: 'Cancelada',
}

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

export default function SessionCalendarPage() {
  const queryClient = useQueryClient()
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

  const cancelMutation = useMutation({
    mutationFn: (session: StudioSession) => cancelSession(session.id),
    onSuccess: () => setNotice({ kind: 'status', text: 'Sesión cancelada.' }),
    onError: (error) => {
      const body = isAxiosError<ApiErrorBody>(error) ? error.response?.data : undefined
      const message = body?.code === 'VALIDATION_ERROR' ? body.errors?.status?.[0] : undefined
      setNotice({
        kind: 'error',
        text: message ?? 'No se pudo cancelar la sesión. Inténtalo de nuevo.',
      })
    },
    onSettled: () => {
      setOpen(null)
      void queryClient.invalidateQueries({ queryKey: ['studio-sessions'] })
    },
  })

  const go = (nextView: View, nextDay: string) => setParams({ vista: nextView, fecha: nextDay })
  const labels = NAV_LABELS[view]
  const sessions = query.data ?? []
  const selected = open && open.kind !== 'nueva' ? open.session : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={TITLE_CLASS}>Sesiones de estudio</h1>
        <Button onClick={() => setOpen({ kind: 'nueva' })}>
          <Plus aria-hidden="true" />
          Nueva sesión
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
          <CalendarView
            view={view}
            day={day}
            days={days}
            sessions={sessions}
            onOpen={(session) => setOpen({ kind: 'detalle', session })}
            onCreate={(d, hour) => setOpen({ kind: 'nueva', initial: formValuesAt(d, hour) })}
          />
          {query.isSuccess && sessions.length === 0 && (
            <p className="text-sm text-muted-foreground">No hay sesiones en este periodo.</p>
          )}
        </>
      )}

      {selected && (open?.kind === 'detalle' || open?.kind === 'cancelar') && (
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
                ['Estado', STATUS_LABELS[selected.status]],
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
            {selected.status !== 'cancelada' && (
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setOpen({ kind: 'cancelar', session: selected })}
                >
                  Cancelar sesión
                </Button>
                <Button onClick={() => setOpen({ kind: 'editar', session: selected })}>
                  Editar
                </Button>
              </div>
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
                  <AlertDialogTitle>¿Cancelar esta sesión?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Quedará en el historial como cancelada y el horario quedará libre.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={cancelMutation.isPending}>Volver</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(selected)}
                  >
                    Sí, cancelar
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
