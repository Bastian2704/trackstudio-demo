import { describe, expect, it } from 'vitest'

import {
  DIFF_THRESHOLD_DB,
  diffZones,
  globalDiffs,
  resolvePair,
  zonesSummary,
} from '@/routes/versions/compareSchema'
import type { Version } from '@/routes/versions/versionSchema'
import { analisisGuardado } from '@/test/analisis'
import { idDeVersion, versionVerificada } from '@/test/versiones'

/*
 * TS-93 — ts-amp-ab.06, spec frontend TS-93 §4.1 tests 1 a 10 (§3.2).
 *
 * Lógica pura de la comparación: el par por defecto, las zonas que superan el
 * umbral y las diferencias globales. Los textos y los casos del umbral se
 * construyen con DIFF_THRESHOLD_DB, nunca con el literal (§3.2).
 */

/** Historial de v5 a v1: de la más nueva a la más antigua, como lo devuelve HU-14. */
const HISTORIAL = [5, 4, 3, 2, 1].map((n) => versionVerificada(n))
const numeros = (par: { a: Version; b: Version } | null) =>
  par && { a: par.a.version_number, b: par.b.version_number }

const plana = (segundos: number, valor = -20) =>
  Array.from({ length: segundos }, (): number | null => valor)

describe('resolvePair', () => {
  it('sin parámetros compara la más reciente con la anterior', () => {
    expect(numeros(resolvePair(HISTORIAL, null, null))).toEqual({ a: 4, b: 5 })
  })

  it('con b, A es la anterior; si B es la más antigua, la siguiente', () => {
    expect(numeros(resolvePair(HISTORIAL, null, idDeVersion(3)))).toEqual({ a: 2, b: 3 })
    expect(numeros(resolvePair(HISTORIAL, null, idDeVersion(1)))).toEqual({ a: 2, b: 1 })
  })

  it('ignora un id ajeno o igual a B', () => {
    const ajeno = idDeVersion(99)

    // Un a válido y distinto de B se respeta, aunque no sea la anterior.
    expect(numeros(resolvePair(HISTORIAL, idDeVersion(1), idDeVersion(4)))).toEqual({ a: 1, b: 4 })
    expect(numeros(resolvePair(HISTORIAL, ajeno, idDeVersion(3)))).toEqual({ a: 2, b: 3 })
    expect(numeros(resolvePair(HISTORIAL, idDeVersion(3), idDeVersion(3)))).toEqual({ a: 2, b: 3 })
    expect(numeros(resolvePair(HISTORIAL, null, ajeno))).toEqual({ a: 4, b: 5 })
  })

  it('con menos de dos versiones devuelve null', () => {
    expect(resolvePair([], null, null)).toBeNull()
    expect(resolvePair([versionVerificada(1)], null, idDeVersion(1))).toBeNull()
  })
})

describe('diffZones', () => {
  const ENCIMA = DIFF_THRESHOLD_DB + 1
  const arriba = -20 + ENCIMA
  const abajo = -20 - ENCIMA

  it('marca rachas de más de 3 dB del mismo signo', () => {
    const a = plana(30)
    const tramo = (delta: number) => a.map((v, i) => (i >= 10 && i < 15 ? -20 + delta : v))

    expect(diffZones(a, tramo(ENCIMA))).toEqual([{ startMs: 10000, endMs: 15000, deltaDb: ENCIMA }])
    expect(diffZones(a, tramo(-ENCIMA))).toEqual([
      { startMs: 10000, endMs: 15000, deltaDb: -ENCIMA },
    ])
    expect(diffZones(a, tramo(DIFF_THRESHOLD_DB))).toEqual([])
  })

  it('un null, un cambio de signo o una racha de 1 s cortan el tramo', () => {
    const a = plana(6)
    const dosTramos = [
      { startMs: 0, endMs: 2000, deltaDb: ENCIMA },
      { startMs: 3000, endMs: 5000, deltaDb: ENCIMA },
    ]

    expect(diffZones(a, [arriba, arriba, null, arriba, arriba, -20])).toEqual(dosTramos)
    // El null en A corta igual que en B.
    expect(
      diffZones([-20, -20, null, -20, -20, -20], [arriba, arriba, arriba, arriba, arriba, -20]),
    ).toEqual(dosTramos)
    expect(diffZones(a, [arriba, arriba, abajo, abajo, -20, -20])).toEqual([
      { startMs: 0, endMs: 2000, deltaDb: ENCIMA },
      { startMs: 2000, endMs: 4000, deltaDb: -ENCIMA },
    ])
    expect(diffZones(a, [-20, arriba, -20, -20, -20, -20])).toEqual([])
  })

  it('la media se redondea a 0,1 y compara hasta la serie más corta', () => {
    // Δ = 4, 4, 4, 5 → media 4,25 → 4,3.
    expect(diffZones(plana(4), [-16, -16, -16, -15])).toEqual([
      { startMs: 0, endMs: 4000, deltaDb: 4.3 },
    ])

    // B tiene dos segundos más y muy distintos: A no tiene con qué compararlos.
    expect(diffZones(plana(10), [...plana(10), -5, -5])).toEqual([])
  })
})

describe('zonesSummary', () => {
  it('usa singular, plural y ninguno', () => {
    expect(zonesSummary(0)).toBe(`Ningún tramo difiere en más de ${DIFF_THRESHOLD_DB} dB.`)
    expect(zonesSummary(1)).toBe(`1 tramo difiere en más de ${DIFF_THRESHOLD_DB} dB:`)
    expect(zonesSummary(3)).toBe(`3 tramos difieren en más de ${DIFF_THRESHOLD_DB} dB:`)
  })
})

describe('globalDiffs', () => {
  const conAnalisis = (
    n: number,
    lufs: number | null,
    pico: number | null,
    duracion: number | null,
  ) =>
    versionVerificada(n, {
      duration_ms: duracion,
      analysis: analisisGuardado({ integrated_lufs: lufs, true_peak_dbtp: pico }),
    })

  it('da las tres filas con su sentido', () => {
    const a = conAnalisis(1, -14.6, -0.3, 221000)
    const b = conAnalisis(2, -13.4, -1.2, 222000)

    expect(globalDiffs(a, b)).toEqual([
      { label: 'Volumen integrado', value: '−14,6 → −13,4 LUFS', delta: 'B sube 1,2 LU' },
      { label: 'Pico real', value: '−0,3 → −1,2 dBTP', delta: 'B baja 0,9 dB' },
      { label: 'Duración', value: '3:41 → 3:42', delta: 'B dura 1 s más' },
    ])

    // La diferencia se redondea antes de decidir «Igual»: 0,04 LU y 0,4 s son «Igual».
    const casiIgual = globalDiffs(
      conAnalisis(1, -14.04, -1.2, 221000),
      conAnalisis(2, -14.0, -1.2, 221400),
    )
    expect(casiIgual.map((fila) => fila.delta)).toEqual(['Igual', 'Igual', 'Igual'])

    expect(globalDiffs(b, conAnalisis(3, -14, -1.2, 221000))[2]).toEqual({
      label: 'Duración',
      value: '3:42 → 3:41',
      delta: 'B dura 1 s menos',
    })
  })

  it('muestra «—» si falta el análisis o el valor', () => {
    const sinAnalisis = versionVerificada(1, { duration_ms: 221000, analysis: null })
    const b = conAnalisis(2, -13.4, -1.2, 222000)

    expect(globalDiffs(sinAnalisis, b)).toEqual([
      { label: 'Volumen integrado', value: '—', delta: '' },
      { label: 'Pico real', value: '—', delta: '' },
      { label: 'Duración', value: '3:41 → 3:42', delta: 'B dura 1 s más' },
    ])

    // Una pista en silencio no tiene LUFS; sin duration_ms no hay duración que comparar.
    expect(globalDiffs(b, conAnalisis(3, null, -1.2, null))).toEqual([
      { label: 'Volumen integrado', value: '—', delta: '' },
      { label: 'Pico real', value: '−1,2 → −1,2 dBTP', delta: 'Igual' },
      { label: 'Duración', value: '—', delta: '' },
    ])
  })
})
