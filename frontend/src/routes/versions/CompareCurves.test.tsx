import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DIFF_THRESHOLD_DB, zonesSummary } from '@/routes/versions/compareSchema'
import CompareCurves from '@/routes/versions/CompareCurves'
import type { Version, VersionSeries } from '@/routes/versions/versionSchema'
import { problema, restaurarApi, simularApi, type RespuestaSimulada } from '@/test/api'
import { conTramo, respuestaDeSeries, seriesPlanas, versionVerificada } from '@/test/versiones'

/*
 * TS-93 — ts-amp-ab.06, spec frontend TS-93 §4.5 tests 28 a 33 (§3.6).
 *
 * Contrato de GET /api/v1/versions/{version}/series: spec backend TS-93 §3.3.
 * Las series de prueba son planas (−20 dB) y difieren solo donde el caso lo
 * dice, para que cada zona salga de un tramo conocido.
 */
const A = versionVerificada(1, { duration_ms: 30000 })
const B = versionVerificada(2, { duration_ms: 30000 })
const ENCIMA = DIFF_THRESHOLD_DB + 1

const urlDeSeries = (v: Version) => `/api/v1/versions/${v.id}/series`

afterEach(() => {
  cleanup()
  restaurarApi()
})

/** B con el volumen ENCIMA dB más alto entre los segundos 10 y 15. */
function seriesConTramo() {
  const series = seriesPlanas(30)
  return { ...series, loudness: conTramo(series.loudness, 10, 15, -20 + ENCIMA) }
}

/** Responde la serie de cada versión; una función permite cambiar la respuesta por petición. */
function simularSeries(
  porVersion: Record<string, VersionSeries['series'] | ((n: number) => RespuestaSimulada)>,
) {
  const cuenta: Record<string, number> = {}

  return simularApi(({ url }) => {
    const version = [A, B].find((v) => urlDeSeries(v) === url) as Version
    cuenta[version.id] = (cuenta[version.id] ?? 0) + 1
    const respuesta = porVersion[version.id]

    return typeof respuesta === 'function'
      ? respuesta(cuenta[version.id])
      : respuestaDeSeries(version, respuesta)
  })
}

function renderCurvas(onSeek = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <CompareCurves a={A} b={B} active="b" positionMs={0} onSeek={onSeek} />
    </QueryClientProvider>,
  )

  return { user: userEvent.setup(), onSeek }
}

describe('CompareCurves', () => {
  it('superpone las dos curvas y marca las zonas', async () => {
    simularSeries({ [A.id]: seriesPlanas(30), [B.id]: seriesConTramo() })
    renderCurvas()

    expect(await screen.findAllByTestId('curve-a')).toHaveLength(1)
    expect(screen.getAllByTestId('curve-b')).toHaveLength(1)
    expect(screen.getAllByTestId('diff-zone')).toHaveLength(1)
    expect(screen.getByText(zonesSummary(1))).toBeTruthy()

    const resumen = zonesSummary(1).replace(/:$/, '')
    expect(
      screen.getByRole('img', { name: `Curva de Volumen de A · v1 y B · v2. ${resumen}` }),
    ).toBeTruthy()
    expect(screen.getByText(`Diferencia > ${DIFF_THRESHOLD_DB} dB`)).toBeTruthy()
  })

  it('un silencio corta la línea', async () => {
    const conHueco = seriesPlanas(30)
    simularSeries({
      [A.id]: { ...conHueco, loudness: conTramo(conHueco.loudness, 12, 14, null) },
      [B.id]: seriesPlanas(30),
    })
    renderCurvas()

    expect(await screen.findAllByTestId('curve-a')).toHaveLength(2)
    expect(screen.getAllByTestId('curve-b')).toHaveLength(1)
  })

  it('cambiar de curva recalcula los tramos', async () => {
    const graves = seriesPlanas(30)
    simularSeries({
      [A.id]: seriesPlanas(30),
      [B.id]: { ...graves, low: conTramo(graves.low, 5, 10, -20 + ENCIMA) },
    })
    const { user } = renderCurvas()

    expect(await screen.findByText(zonesSummary(0))).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: /^Escuchar desde/ })).toHaveLength(0)
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Volumen' }).checked).toBe(true)

    await user.click(screen.getByRole('radio', { name: 'Graves' }))

    expect(
      await screen.findByRole('button', { name: `Escuchar desde 0:05, B +${ENCIMA},0 dB` }),
    ).toBeTruthy()
    expect(screen.getByText(zonesSummary(1))).toBeTruthy()
  })

  it('pulsar un tramo salta a su inicio', async () => {
    simularSeries({ [A.id]: seriesPlanas(30), [B.id]: seriesConTramo() })
    const { user, onSeek } = renderCurvas()

    const tramo = await screen.findByRole('button', {
      name: `Escuchar desde 0:10, B +${ENCIMA},0 dB`,
    })
    expect(tramo.textContent).toContain('0:10–0:15')

    await user.click(tramo)

    expect(onSeek).toHaveBeenCalledExactlyOnceWith(10000)
  })

  it('sin análisis en una versión lo dice y no dibuja', async () => {
    simularSeries({ [A.id]: null, [B.id]: seriesPlanas(30) })
    renderCurvas()

    expect(await screen.findByText('v1 no tiene análisis: no hay curvas que comparar')).toBeTruthy()
    expect(screen.getByText(/La escucha A\/B funciona igual\./)).toBeTruthy()
    expect(screen.queryByTestId('curve-a')).toBeNull()
    expect(screen.queryByTestId('curve-b')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()

    cleanup()
    simularSeries({ [A.id]: null, [B.id]: null })
    renderCurvas()

    expect(
      await screen.findByText(
        'Ninguna de las dos versiones tiene análisis: no hay curvas que comparar',
      ),
    ).toBeTruthy()
  })

  // TS-93 — spec frontend TS-93 §4.5 test 36 (§3.6).
  it('la leyenda muestra el trazo de cada línea', async () => {
    simularSeries({ [A.id]: seriesPlanas(30), [B.id]: seriesConTramo() })
    renderCurvas()

    const entrada = async (texto: string) =>
      (await screen.findByText(texto)).closest('li') as HTMLLIElement

    const lineaA = (await entrada('A · v1 (discontinua)')).querySelector('svg line')
    const lineaB = (await entrada('B · v2')).querySelector('svg line')
    expect(lineaA?.getAttribute('stroke-dasharray')).toBe('4 3')
    expect(lineaB).not.toBeNull()
    expect(lineaB?.getAttribute('stroke-dasharray')).toBeNull()
    expect(
      (await entrada(`Diferencia > ${DIFF_THRESHOLD_DB} dB`)).querySelector('svg rect'),
    ).not.toBeNull()
  })

  // TS-93 — spec frontend TS-93 §4.5 test 35 (§3.6).
  it('avisa cuando las dos curvas coinciden', async () => {
    simularSeries({ [A.id]: seriesPlanas(30), [B.id]: seriesPlanas(30) })
    renderCurvas()

    expect(await screen.findByText('Las dos curvas coinciden.')).toBeTruthy()

    cleanup()
    const planas = seriesPlanas(30)
    simularSeries({
      [A.id]: planas,
      [B.id]: { ...planas, loudness: conTramo(planas.loudness, 10, 14, -19) },
    })
    renderCurvas()

    expect(await screen.findByText(zonesSummary(0))).toBeTruthy()
    expect(screen.queryByText('Las dos curvas coinciden.')).toBeNull()
  })

  it('un error de las series permite reintentar', async () => {
    const peticiones = simularSeries({
      [A.id]: seriesPlanas(30),
      [B.id]: (n) =>
        n === 1 ? problema(500, 'INTERNAL_ERROR') : respuestaDeSeries(B, seriesPlanas(30)),
    })
    const { user } = renderCurvas()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'No se pudieron cargar las curvas.',
    )
    expect(
      screen.getByText('La escucha A/B, el motivo y las diferencias globales siguen funcionando.'),
    ).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findAllByTestId('curve-b')).toHaveLength(1)
    await waitFor(() => expect(peticiones.filter((p) => p.url === urlDeSeries(B))).toHaveLength(2))
    expect(peticiones.filter((p) => p.url === urlDeSeries(A))).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
