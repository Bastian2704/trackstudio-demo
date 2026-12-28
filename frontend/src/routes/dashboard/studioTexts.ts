import type { DashboardStudio } from './dashboardApi'
import { NUMBER, ONE_DECIMAL } from './kpiTexts'

const MB = 1024 ** 2
const GB = 1024 ** 3

// Lo que ocupa algo nunca dice «0 MB». La unidad se elige con los MB ya
// redondeados, para que justo por debajo de 1 GB no salga «1024 MB».
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 MB'
  const megabytes = Math.max(1, Math.round(bytes / MB))
  return megabytes < 1024 ? `${megabytes} MB` : `${ONE_DECIMAL.format(bytes / GB)} GB`
}

// La cuota es un número redondo: sin decimal de más.
export const quotaText = (bytes: number) => `de ${NUMBER.format(bytes / GB)} GB`

export type UsageView = keyof DashboardStudio['top']

export function othersText(view: UsageView, count: number): string {
  if (view === 'by_production') {
    return count === 1 ? 'Otra producción' : `Otras ${count} producciones`
  }
  return count === 1 ? 'Otro artista' : `Otros ${count} artistas`
}
