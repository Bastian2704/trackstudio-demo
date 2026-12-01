import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useId, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'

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
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ApiErrorBody } from '@/lib/api'

import { LABEL_CLASS } from '../artists/artistStyles'
import { reviewVersion } from './versionApi'
import {
  reviewChangesSchema,
  versionTitle,
  type ReviewChangesInput,
  type ReviewChangesValues,
  type ReviewDecision,
  type Version,
} from './versionSchema'

export interface ReviewNotice {
  kind: 'status' | 'alert'
  text: string
}

interface ReviewActionsProps {
  version: Version
  /** Éxito o ronda cerrada: el aviso vive en VersionHistory (spec TS-92 §3.3). null lo borra. */
  onNotice: (notice: ReviewNotice | null) => void
}

const GENERIC_ERROR = 'No se pudo guardar tu decisión. Inténtalo de nuevo.'

/**
 * Qué hacer con un error del POST, por `code` y luego por la clave de `errors`
 * (D3.1, spec TS-92 §3.5). null = genérico, con reintento.
 */
function classify(error: unknown): { field: 'body' | 'round'; text: string } | null {
  const data = isAxiosError<ApiErrorBody>(error) ? error.response?.data : undefined

  if (data?.code === 'VALIDATION_ERROR') {
    const body = data.errors?.body?.[0]
    if (body) return { field: 'body', text: body }
    const version = data.errors?.version?.[0]
    if (version) return { field: 'round', text: version }
  }

  if (data?.code === 'RESOURCE_NOT_FOUND') {
    return { field: 'round', text: 'Esta versión ya no está disponible.' }
  }

  return null
}

export default function ReviewActions({ version, onNotice }: ReviewActionsProps) {
  const title = versionTitle(version)
  const bodyId = useId()
  const counterId = useId()
  const errorId = useId()
  const queryClient = useQueryClient()
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const openFormRef = useRef<HTMLButtonElement>(null)
  // Al cancelar el formulario, el foco vuelve a «Pedir cambios»; al montar, no se roba.
  const returnFocus = useRef(false)
  // Tras decidir, el foco lo mueve VersionHistory: el diálogo no lo devuelve al botón.
  const decided = useRef(false)

  const [confirming, setConfirming] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [generalError, setGeneralError] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors },
  } = useForm<ReviewChangesValues, unknown, ReviewChangesInput>({
    resolver: zodResolver(reviewChangesSchema),
    defaultValues: { body: '' },
  })
  const body = useWatch({ control, name: 'body' })

  const mutation = useMutation({
    mutationFn: (input: { decision: ReviewDecision; body?: string }) =>
      reviewVersion(version.id, input),
  })

  useEffect(() => {
    if (formOpen) {
      textareaRef.current?.focus()
    } else if (returnFocus.current) {
      returnFocus.current = false
      openFormRef.current?.focus()
    }
  }, [formOpen])

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['versions', 'list', version.song_id] })
  }

  async function decide(input: { decision: ReviewDecision; body?: string }) {
    setGeneralError(false)
    onNotice(null)

    try {
      await mutation.mutateAsync(input)
    } catch (error) {
      const outcome = classify(error)

      if (outcome?.field === 'body') {
        setError('body', { message: outcome.text })
      } else if (outcome?.field === 'round') {
        decided.current = true
        setConfirming(false)
        onNotice({ kind: 'alert', text: outcome.text })
        refresh()
      } else {
        setConfirming(false)
        setGeneralError(true)
      }
      return
    }

    decided.current = true
    setConfirming(false)
    onNotice({
      kind: 'status',
      text:
        input.decision === 'aprobada'
          ? `Decisión guardada: aprobaste ${title}.`
          : `Decisión guardada: pediste cambios en ${title}.`,
    })
    refresh()
  }

  function closeForm() {
    returnFocus.current = true
    reset()
    setGeneralError(false)
    setFormOpen(false)
  }

  const pending = mutation.isPending
  const errorAlert = generalError && <ErrorAlert>{GENERIC_ERROR}</ErrorAlert>

  if (formOpen) {
    const bodyField = register('body')

    return (
      <form
        aria-label="Pedir cambios"
        noValidate
        onSubmit={(event) =>
          void handleSubmit(({ body }) => decide({ decision: 'cambios_pedidos', body }))(event)
        }
        className="space-y-2"
      >
        {errorAlert}
        <Label htmlFor={bodyId} className={LABEL_CLASS}>
          ¿Qué hay que cambiar?
        </Label>
        <Textarea
          id={bodyId}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={errors.body ? `${errorId} ${counterId}` : counterId}
          {...bodyField}
          ref={(element) => {
            bodyField.ref(element)
            textareaRef.current = element
          }}
        />
        {errors.body && (
          <p id={errorId} className="text-sm text-destructive">
            {errors.body.message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id={counterId} className="text-xs text-muted-foreground">
            {[...body].length} / 2000
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={closeForm}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              Enviar cambios
            </Button>
          </div>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-2">
      {errorAlert}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">¿Lista o necesita cambios?</p>
        <Button
          className="w-full sm:w-auto"
          aria-label={`Aprobar ${title}`}
          onClick={() => {
            decided.current = false
            setConfirming(true)
          }}
        >
          Aprobar
        </Button>
        <Button
          ref={openFormRef}
          variant="outline"
          className="w-full sm:w-auto"
          aria-label={`Pedir cambios en ${title}`}
          onClick={() => {
            setGeneralError(false)
            setFormOpen(true)
          }}
        >
          Pedir cambios
        </Button>
      </div>

      <AlertDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !pending) setConfirming(false)
        }}
      >
        <AlertDialogContent finalFocus={() => !decided.current}>
          <AlertDialogHeader>
            <AlertDialogTitle>{`¿Aprobar ${title}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              La decisión es definitiva. Si después hace falta otro ajuste, el productor subirá una
              versión nueva y empezará otra ronda.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => void decide({ decision: 'aprobada' })}
            >
              Aprobar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
