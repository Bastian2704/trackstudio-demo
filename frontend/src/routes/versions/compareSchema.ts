import { formatTimestamp } from '@/routes/comments/commentSchema'

import { formatDb, type Version } from './versionSchema'

export const DIFF_THRESHOLD_DB = 3
/** Un segundo suelto por encima del umbral suele ser un transitorio, no un cambio de mezcla. */
export const MIN_ZONE_SECONDS = 2

/**
 * Par a comparar a partir de los ids de la URL. `versions` va de la más nueva
 * a la más antigua, así que la anterior a B es la siguiente de la lista.
 */
export function resolvePair(
  versions: Version[],
  a: string | null,
  b: string | null,
): { a: Version; b: Version } | null {
  if (versions.length < 2) return null

  const bIndex = Math.max(
    versions.findIndex((v) => v.id === b),
    0,
  )
  const after = versions[bIndex]
  const chosen = a === after.id ? undefined : versions.find((v) => v.id === a)
  const before = chosen ?? versions[bIndex + 1] ?? versions[bIndex - 1]

  return { a: before, b: after }
}

export interface DiffZone {
  startMs: number
  endMs: number
  deltaDb: number
}

const round1 = (value: number) => Math.round(value * 10) / 10

/**
 * Rachas de segundos en los que B se separa de A más que el umbral, en el
 * mismo sentido. Se compara segundo a segundo, sin alinear las versiones.
 */
export function diffZones(a: (number | null)[], b: (number | null)[]): DiffZone[] {
  const zones: DiffZone[] = []
  let start = 0
  let deltas: number[] = []

  const close = () => {
    if (deltas.length >= MIN_ZONE_SECONDS) {
      const mean = deltas.reduce((sum, d) => sum + d, 0) / deltas.length
      zones.push({
        startMs: start * 1000,
        endMs: (start + deltas.length) * 1000,
        deltaDb: round1(mean),
      })
    }
    deltas = []
  }

  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const from = a[i]
    const to = b[i]
    // Un silencio en cualquiera de las dos no se compara y corta la racha.
    const delta = from === null || to === null ? 0 : to - from
    const differs = Math.abs(delta) > DIFF_THRESHOLD_DB

    if (deltas.length > 0 && (!differs || Math.sign(delta) !== Math.sign(deltas[0]))) close()
    if (differs) {
      if (deltas.length === 0) start = i
      deltas.push(delta)
    }
  }
  close()

  return zones
}

export function zonesSummary(count: number): string {
  if (count === 0) return `Ningún tramo difiere en más de ${DIFF_THRESHOLD_DB} dB.`
  if (count === 1) return `1 tramo difiere en más de ${DIFF_THRESHOLD_DB} dB:`
  return `${count} tramos difieren en más de ${DIFF_THRESHOLD_DB} dB:`
}

export interface GlobalDiff {
  label: string
  value: string
  delta: string
}

function levelDiff(
  label: string,
  from: number | null | undefined,
  to: number | null | undefined,
  unit: string,
  deltaUnit: string,
): GlobalDiff {
  if (typeof from !== 'number' || typeof to !== 'number') return { label, value: '—', delta: '' }

  // Se redondea antes de comparar: una diferencia que no llega a mostrarse es «Igual».
  const delta = round1(to - from)
  const amount = formatDb(Math.abs(delta)).replace('+', '')

  return {
    label,
    value: `${formatDb(from)} → ${formatDb(to)} ${unit}`,
    delta: delta === 0 ? 'Igual' : `B ${delta > 0 ? 'sube' : 'baja'} ${amount} ${deltaUnit}`,
  }
}

function durationDiff(from: number | null, to: number | null): GlobalDiff {
  const label = 'Duración'
  if (from === null || to === null) return { label, value: '—', delta: '' }

  const seconds = Math.round((to - from) / 1000)

  return {
    label,
    value: `${formatTimestamp(from)} → ${formatTimestamp(to)}`,
    delta:
      seconds === 0 ? 'Igual' : `B dura ${Math.abs(seconds)} s ${seconds > 0 ? 'más' : 'menos'}`,
  }
}

/** Métricas globales de B frente a A. */
export function globalDiffs(a: Version, b: Version): GlobalDiff[] {
  return [
    levelDiff(
      'Volumen integrado',
      a.analysis?.integrated_lufs,
      b.analysis?.integrated_lufs,
      'LUFS',
      'LU',
    ),
    levelDiff('Pico real', a.analysis?.true_peak_dbtp, b.analysis?.true_peak_dbtp, 'dBTP', 'dB'),
    durationDiff(a.duration_ms, b.duration_ms),
  ]
}
