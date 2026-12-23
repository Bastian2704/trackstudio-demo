import type { AudioProblem, DashboardQuality } from './dashboardApi'
import { NUMBER } from './kpiTexts'

export const PROBLEM_LABELS: Record<AudioProblem, string> = {
  volume_low: 'Volumen muy bajo',
  volume_high: 'Volumen muy alto',
  true_peak: 'Pico muy alto',
  clipping: 'Satura',
  silence: 'Silencio en medio',
}

// Intl escribe el negativo con guion; en pantalla va el signo menos.
const signed = (n: number) => NUMBER.format(n).replace('-', '−')

export function problemsNote(thresholds: DashboardQuality['thresholds']): string {
  const target = signed(thresholds.integrated_lufs_target)
  const tolerance = NUMBER.format(thresholds.integrated_lufs_tolerance)
  const peak = signed(thresholds.true_peak_max_dbtp)
  return `Una versión puede tener varios. Volumen y pico solo se miran en los masters (${target} LUFS ± ${tolerance}, pico hasta ${peak} dBTP).`
}
