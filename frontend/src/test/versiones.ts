import type { SeriesKey, Version, VersionSeries } from '@/routes/versions/versionSchema'

/*
 * TS-93 — dobles de versiones y series para la comparación A/B (spec frontend
 * TS-93 §4). `versionVerificada(n)` es el `VersionResource` de una verificada
 * (backend HU-14 §3.8) con id derivado de `n`, así cada test puede reconstruir
 * el id sin guardar el objeto.
 */
export const SONG_ID = '9d3d7b63-2a3c-4d4e-9f5a-6b7c8d9e0f1a'

export function idDeVersion(n: number) {
  return `9d3e0000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

export function versionVerificada(n: number, cambios: Partial<Version> = {}): Version {
  return {
    id: idDeVersion(n),
    song_id: SONG_ID,
    version_number: n,
    label: null,
    description: null,
    change_category: null,
    content_type: 'audio/wav',
    size_bytes: 48211200,
    duration_ms: 213450,
    upload_status: 'verificada',
    verified_at: '2026-11-03T14:05:02+00:00',
    created_at: '2026-11-03T14:03:11+00:00',
    updated_at: '2026-11-03T14:05:02+00:00',
    analysis: null,
    technical_check: null,
    review_status: 'superada',
    review: null,
    ...cambios,
  }
}

/** Las cuatro series con `segundos` valores iguales a `valor`. */
export function seriesPlanas(segundos: number, valor = -20): Record<SeriesKey, (number | null)[]> {
  const plana = () => Array.from({ length: segundos }, (): number | null => valor)
  return { loudness: plana(), low: plana(), mid: plana(), high: plana() }
}

/** Copia de `serie` con los segundos [desde, hasta) cambiados a `valor`. */
export function conTramo(
  serie: (number | null)[],
  desde: number,
  hasta: number,
  valor: number | null,
) {
  return serie.map((v, i) => (i >= desde && i < hasta ? valor : v))
}

/** 200 de GET /api/v1/versions/{version}/series (backend TS-93 §3.3). */
export function respuestaDeSeries(version: Version, series: VersionSeries['series']) {
  return {
    status: 200,
    data: { data: { version_id: version.id, duration_ms: version.duration_ms, series } },
  }
}
