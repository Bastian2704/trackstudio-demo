const FORMATO = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
})

export const formatDateTime = (iso: string): string => {
  return FORMATO.format(new Date(iso))
}

// Una fecha sin hora ('AAAA-MM-DD')
const FECHA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'UTC' })

export const formatDate = (ymd: string): string => {
  return FECHA.format(new Date(`${ymd}T00:00:00Z`))
}

// Día (AAAA-MM-DD) y hora (HH:mm) de un instante en Ecuador.
const DIA_ECUADOR = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const HORA_ECUADOR = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export const ecuadorDay = (iso: string): string => DIA_ECUADOR.format(new Date(iso))

export const ecuadorTime = (iso: string): string => HORA_ECUADOR.format(new Date(iso))
