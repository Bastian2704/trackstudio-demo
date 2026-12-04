import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useState, type ChangeEvent, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'

import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ApiErrorBody } from '@/lib/api'
import { INPUT_CLASS, LABEL_CLASS, SELECT_CLASS } from '../artists/artistStyles'
import { fetchProductions } from '../productions/productionApi'
import { createSession, updateSession, type StudioSession } from './sessionApi'
import {
  EMPTY_FORM,
  formValuesOf,
  sessionFormSchema,
  toSessionInput,
  type SessionFormValues,
} from './sessionSchema'

// Errores del servidor que tienen campo propio; el resto va al aviso del formulario.
const SERVER_FIELDS = {
  production_id: 'production_id',
  ends_at: 'endTime',
  notes: 'notes',
} as const

interface SessionFormDialogProps {
  /** Sin sesión es un alta; con sesión, su edición. */
  session?: StudioSession
  /** Valores con los que arranca el alta. */
  initial?: SessionFormValues
  /** El artista no registra sesiones: las solicita al productor. */
  request?: boolean
  onClose: () => void
  onSaved: (notice: string) => void
}

export default function SessionFormDialog({
  session,
  initial = EMPTY_FORM,
  request = false,
  onClose,
  onSaved,
}: SessionFormDialogProps) {
  const editing = session !== undefined
  const texts = request
    ? {
        title: editing ? 'Editar solicitud' : 'Solicitar sesión',
        submit: editing ? 'Guardar cambios' : 'Enviar solicitud',
        saved: editing ? 'Cambios guardados.' : 'Solicitud enviada.',
      }
    : {
        title: editing ? 'Editar sesión' : 'Nueva sesión',
        submit: editing ? 'Guardar cambios' : 'Registrar',
        saved: editing ? 'Cambios guardados.' : 'Sesión registrada.',
      }
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<string | null>(null)
  // En el alta, la fecha de fin copia la de inicio hasta que el usuario la toca.
  // Si ya arranca en otro día (franja de las 23:00), no se copia.
  const [endDateTouched, setEndDateTouched] = useState(
    editing || initial.endDate !== initial.startDate,
  )

  // Límite: una sola página de 100; con más producciones vigentes, cambiar por búsqueda.
  const productions = useQuery({
    queryKey: ['productions', 'list', 'selector'],
    queryFn: () => fetchProductions(1, 100),
  })

  const mutation = useMutation({
    mutationFn: (values: SessionFormValues) =>
      editing
        ? updateSession(session.id, toSessionInput(values))
        : createSession(toSessionInput(values)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['studio-sessions'] })
      onSaved(texts.saved)
    },
  })

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    defaultValues: session ? formValuesOf(session) : initial,
  })

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await mutation.mutateAsync(values)
    } catch (error) {
      const body = isAxiosError<ApiErrorBody>(error) ? error.response?.data : undefined
      if (body?.code !== 'VALIDATION_ERROR') {
        setFormError('No se pudo guardar la sesión. Inténtalo de nuevo.')
        return
      }
      let mapped = false
      for (const [key, field] of Object.entries(SERVER_FIELDS)) {
        const message = body.errors?.[key]?.[0]
        if (message) {
          setError(field, { message })
          mapped = true
        }
      }
      // starts_at: solape o falta de antelación; status: la sesión ya no se puede editar.
      const general = body.errors?.starts_at?.[0] ?? body.errors?.status?.[0]
      if (general) setFormError(general)
      else if (!mapped) setFormError('Revisa los datos de la sesión.')
    }
  })

  // Si la producción de la sesión ya no está en la lista (p. ej. se borró), se
  // ofrece igual para que el selector no quede vacío; al guardar, el servidor avisa.
  // Va en la misma lista y con la misma key para que React no desmonte la opción
  // elegida cuando llegan las producciones.
  const listed = productions.data?.data ?? []
  const options =
    session && !listed.some((p) => p.id === session.production_id)
      ? [session.production, ...listed]
      : listed

  const field = (id: keyof SessionFormValues, label: string, control: ReactNode) => (
    <div className="space-y-2">
      <Label htmlFor={`session-${id}`} className={LABEL_CLASS}>
        {label}
      </Label>
      {control}
      {errors[id] && <p className="text-sm text-destructive">{errors[id].message}</p>}
    </div>
  )
  const invalid = (id: keyof SessionFormValues) => (errors[id] ? true : undefined)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose()
      }}
    >
      <DialogContent>
        <DialogTitle>{texts.title}</DialogTitle>
        {request && (
          <p className="text-sm text-muted-foreground">
            Solicita con al menos 4 horas de antelación. El productor confirmará la sesión.
          </p>
        )}
        <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          {formError && <ErrorAlert>{formError}</ErrorAlert>}
          {productions.isError && <ErrorAlert>No se pudieron cargar las producciones.</ErrorAlert>}

          {field(
            'production_id',
            'Producción',
            <select
              id="session-production_id"
              className={SELECT_CLASS}
              aria-invalid={invalid('production_id')}
              {...register('production_id')}
            >
              <option value="">Selecciona una producción</option>
              {options.map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.name} · ${p.artist.name}`}
                </option>
              ))}
            </select>,
          )}

          <div className="grid grid-cols-2 gap-4">
            {field(
              'startDate',
              'Fecha de inicio',
              <Input
                id="session-startDate"
                type="date"
                className={INPUT_CLASS}
                aria-invalid={invalid('startDate')}
                {...register('startDate', {
                  onChange: (event: ChangeEvent<HTMLInputElement>) => {
                    if (!endDateTouched) setValue('endDate', event.target.value)
                  },
                })}
              />,
            )}
            {field(
              'startTime',
              'Hora de inicio',
              <Input
                id="session-startTime"
                type="time"
                className={INPUT_CLASS}
                aria-invalid={invalid('startTime')}
                {...register('startTime')}
              />,
            )}
            {field(
              'endDate',
              'Fecha de fin',
              <Input
                id="session-endDate"
                type="date"
                className={INPUT_CLASS}
                aria-invalid={invalid('endDate')}
                {...register('endDate', {
                  onChange: () => setEndDateTouched(true),
                })}
              />,
            )}
            {field(
              'endTime',
              'Hora de fin',
              <Input
                id="session-endTime"
                type="time"
                className={INPUT_CLASS}
                aria-invalid={invalid('endTime')}
                {...register('endTime')}
              />,
            )}
          </div>

          {field(
            'notes',
            'Notas',
            <Textarea
              id="session-notes"
              className="bg-muted"
              aria-invalid={invalid('notes')}
              {...register('notes')}
            />,
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit" disabled={isSubmitting || productions.isError}>
              {texts.submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
