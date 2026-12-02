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
