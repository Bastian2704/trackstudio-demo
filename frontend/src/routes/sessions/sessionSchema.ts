import { z } from 'zod'

import { ecuadorDay, ecuadorTime } from '@/lib/dates'
import { addDays } from './calendar'
import type { SessionInput, StudioSession } from './sessionApi'

// Solo adelanta lo obvio: el solape y el máximo de las notas los decide el servidor.
export const sessionFormSchema = z
  .object({
    production_id: z.string().min(1, 'Selecciona una producción.'),
    startDate: z.string().min(1, 'Indica la fecha de inicio.'),
    startTime: z.string().min(1, 'Indica la hora de inicio.'),
    endDate: z.string().min(1, 'Indica la fecha de fin.'),
    endTime: z.string().min(1, 'Indica la hora de fin.'),
    notes: z.string(),
  })
  .refine(
    // `AAAA-MM-DDTHH:mm` ordena como texto igual que en el tiempo.
    (v) =>
      !v.startDate ||
      !v.startTime ||
      !v.endDate ||
      !v.endTime ||
      `${v.endDate}T${v.endTime}` > `${v.startDate}T${v.startTime}`,
    { path: ['endTime'], message: 'El fin debe ser posterior al inicio.' },
  )

export type SessionFormValues = z.infer<typeof sessionFormSchema>

export const EMPTY_FORM: SessionFormValues = {
  production_id: '',
  startDate: '',
  startTime: '',
  endDate: '',
  endTime: '',
  notes: '',
}

export function formValuesOf(session: StudioSession): SessionFormValues {
  return {
    production_id: session.production_id,
    startDate: ecuadorDay(session.starts_at),
    startTime: ecuadorTime(session.starts_at),
    endDate: ecuadorDay(session.ends_at),
    endTime: ecuadorTime(session.ends_at),
    notes: session.notes ?? '',
  }
}

const hourText = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`

/** Alta desde el calendario: el día, o una franja de una hora desde `hour`. */
export function formValuesAt(day: string, hour?: number): SessionFormValues {
  if (hour === undefined) return { ...EMPTY_FORM, startDate: day, endDate: day }
  return {
    ...EMPTY_FORM,
    startDate: day,
    startTime: hourText(hour),
    endDate: hour === 23 ? addDays(day, 1) : day,
    endTime: hourText(hour + 1),
  }
}

// Se arma como texto, sin pasar por Date: toISOString() daría `Z` y dependería
// de la zona del navegador.
export function toSessionInput(values: SessionFormValues): SessionInput {
  return {
    production_id: values.production_id,
    starts_at: `${values.startDate}T${values.startTime}:00-05:00`,
    ends_at: `${values.endDate}T${values.endTime}:00-05:00`,
    notes: values.notes.trim() || null,
  }
}
