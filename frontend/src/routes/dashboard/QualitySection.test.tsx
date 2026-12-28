import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardQuality, PeriodType } from '@/routes/dashboard/dashboardApi'
import QualitySection from '@/routes/dashboard/QualitySection'
import { problema, restaurarApi } from '@/test/api'
import {
  calidad,
  centroDe,
  filasDe,
  NINGUNA_REVISADA,
  SIN_VERSIONES,
  TODO_BIEN,
  URL_CALIDAD,
} from '@/test/calidad'
import { periodoDe, retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-108 — ts-dash4.07, spec frontend TS-108 §4 tests 5 a 11: donas, problemas
 * y estados de la sección «Revisiones y calidad del audio».
 *
 * Contrato de GET /api/v1/dashboard/quality: spec backend TS-108 §3.3.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

const SECCION = 'Revisiones y calidad del audio'
const SUBTITULO = 'Cómo responden a tus versiones y qué se repite en el audio.'
const NOTA =
  'Una versión puede tener varios. Volumen y pico solo se miran en los masters (−14 LUFS ± 1, pico hasta −1 dBTP).'
const SIN_REVISAR = '«Sin revisar»: el análisis no terminó o la canción es muy larga.'

const con = (datos: DashboardQuality) => ({ status: 200, data: { data: datos } })

function montar(queryClient: QueryClient, periodo: PeriodType) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <QualitySection period={periodo} />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const cliente = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

function renderCalidad(respuesta: Responder = con(calidad()), periodo: PeriodType = 'month') {
  const peticiones = simularDashboard({ calidad: respuesta })
  render(montar(cliente(), periodo))
  return peticiones
}

const seccion = () => screen.getByRole('region', { name: SECCION })
const titulo = (texto: string) => screen.findByRole('heading', { level: 3, name: texto })
const dona = (nombre: string) =>
  within(seccion()).getByRole('img', { name: new RegExp(`^${nombre}`) })
const tabla = (nombre: string) => within(seccion()).getByRole('table', { name: nombre })
const normalizar = (texto: string | null | undefined) => (texto ?? '').replace(/\s+/g, ' ').trim()

/** «Nadie comentó»: la única cifra suelta de la sección. */
const datos = () =>
  Array.from(seccion().querySelectorAll('dt'), (dt) => [
    normalizar(dt.textContent),
    normalizar(dt.nextElementSibling?.textContent),
  ])

const anchos = () =>
  within(seccion())
    .queryAllByTestId('barra-problema')
    .map((barra) => Math.round(parseFloat((barra.firstElementChild as HTMLElement).style.width)))

describe('TS-108 · QualitySection', () => {
  it('reparte las versiones enviadas (marco 56)', async () => {
    const peticiones = renderCalidad()
    await titulo('Versiones que enviaste · este mes')

    expect(centroDe(dona('Versiones que enviaste'))).toBe('48 versiones')
    expect(filasDe(tabla('Versiones que enviaste · este mes'))).toEqual([
      ['Aprobadas', '18 · 38 %'],
      ['Con cambios', '22 · 46 %'],
      ['Sin respuesta', '8 · 17 %'],
    ])
    for (const nombre of ['Versiones que enviaste', 'Revisión técnica del audio']) {
      const encabezados = within(tabla(`${nombre} · este mes`)).getAllByRole('columnheader')
      expect(encabezados.at(-1)?.textContent).toBe('Versiones')
    }
    expect(datos()).toEqual([['Nadie comentó', '15 de 48 · 31 %']])
    expect(within(seccion()).getByRole('heading', { level: 2, name: SECCION })).toBeTruthy()
    expect(within(seccion()).getByText(SUBTITULO)).toBeTruthy()
    expect(peticiones).toEqual([
      { method: 'GET', url: URL_CALIDAD, body: undefined, params: { period: 'month' } },
    ])
  })

  it('reparte las versiones enviadas (una sola)', async () => {
    renderCalidad(
      con(
        calidad({
          versions: {
            total: 1,
            approved: 1,
            changes_requested: 0,
            unanswered: 0,
            without_comments: 0,
          },
          technical_check: { clean: 1, with_problems: 0, not_reviewed: 0 },
          problems: TODO_BIEN.problems,
        }),
      ),
    )
    const user = userEvent.setup()
    await titulo('Versiones que enviaste · este mes')

    expect(centroDe(dona('Versiones que enviaste'))).toBe('1 versión')
    expect(datos()).toEqual([['Nadie comentó', '0 de 1 · 0 %']])

    await user.hover(within(dona('Versiones que enviaste')).getByTestId('parte-approved'))

    expect(centroDe(dona('Versiones que enviaste'))).toBe('1 aprobada')
  })

  it('reparte la revisión técnica (marco 56)', async () => {
    renderCalidad()
    const user = userEvent.setup()
    await titulo('Revisión técnica del audio · este mes')
    const grafico = dona('Revisión técnica del audio')

    expect(centroDe(grafico)).toBe('60 % sin problemas')
    expect(filasDe(tabla('Revisión técnica del audio · este mes'))).toEqual([
      ['Sin problemas', '29 · 60 %'],
      ['Con problemas', '12 · 25 %'],
      ['Sin revisar', '7 · 15 %'],
    ])
    expect(within(seccion()).getByText(SIN_REVISAR)).toBeTruthy()

    await user.hover(within(grafico).getByTestId('parte-with_problems'))

    expect(centroDe(grafico)).toBe('25 % con problemas')
    // Cada dona reacciona por su cuenta.
    expect(centroDe(dona('Versiones que enviaste'))).toBe('48 versiones')
  })

  it('reparte la revisión técnica (ninguna revisada)', async () => {
    renderCalidad(con(calidad(NINGUNA_REVISADA)))
    await titulo('Revisión técnica del audio · este mes')

    expect(within(seccion()).getByText('Ninguna versión revisada todavía.')).toBeTruthy()
    expect(within(seccion()).getAllByRole('img')).toHaveLength(1)
    expect(within(seccion()).getAllByRole('table')).toHaveLength(1)
    expect(within(seccion()).queryByText(SIN_REVISAR)).toBeNull()
    expect(centroDe(dona('Versiones que enviaste'))).toBe('48 versiones')
  })

  it('lista los problemas en el orden del servidor', async () => {
    renderCalidad(
      con(
        calidad({
          problems: [
            { type: 'silence', versions: 2 },
            { type: 'volume_high', versions: 0 },
            { type: 'volume_low', versions: 8 },
            { type: 'true_peak', versions: 4 },
            { type: 'clipping', versions: 6 },
          ],
        }),
      ),
    )
    await titulo('Problemas más comunes · este mes')

    expect(within(seccion()).getByText('De 41 versiones revisadas')).toBeTruthy()
    const problemas = tabla('Problemas más comunes · este mes')
    expect(
      within(problemas)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Problema', 'Versiones'])
    expect(filasDe(problemas)).toEqual([
      ['Silencio en medio', '2'],
      ['Volumen muy alto', '0'],
      ['Volumen muy bajo', '8'],
      ['Pico muy alto', '4'],
      ['Satura', '6'],
    ])
    expect(anchos()).toEqual([25, 0, 100, 50, 75])
  })

  it.each([
    { caso: 'los de hoy', cambios: {}, nota: NOTA },
    {
      caso: 'otros',
      cambios: {
        thresholds: {
          integrated_lufs_target: -16,
          integrated_lufs_tolerance: 1.5,
          true_peak_max_dbtp: -2,
          clip_events_min: 1,
          silence_min_ms: 2000,
        },
      },
      nota: 'Una versión puede tener varios. Volumen y pico solo se miran en los masters (−16 LUFS ± 1,5, pico hasta −2 dBTP).',
    },
  ])('la nota usa los umbrales de la respuesta ($caso)', async ({ cambios, nota }) => {
    renderCalidad(con(calidad(cambios)))

    expect(await screen.findByText(nota)).toBeTruthy()
  })

  it.each<[PeriodType, string]>([
    ['month', 'este mes'],
    ['week', 'esta semana'],
  ])('sin problemas o sin revisadas, lo dice (%s)', async (periodo, texto) => {
    renderCalidad(con(calidad(TODO_BIEN, periodo)), periodo)
    await titulo(`Problemas más comunes · ${texto}`)

    expect(within(seccion()).getByText('Ninguna versión revisada tiene problemas.')).toBeTruthy()
    expect(within(seccion()).getByText('De 41 versiones revisadas')).toBeTruthy()
    expect(within(seccion()).getByText(NOTA)).toBeTruthy()
    expect(anchos()).toEqual([])
    expect(within(seccion()).getAllByRole('table')).toHaveLength(2)

    cleanup()
    restaurarApi()
    renderCalidad(con(calidad(NINGUNA_REVISADA, periodo)), periodo)
    await titulo(`Problemas más comunes · ${texto}`)

    expect(within(seccion()).getByText(`Todavía no hay versiones revisadas ${texto}.`)).toBeTruthy()
    expect(within(seccion()).queryByText(/^De \d/)).toBeNull()
    expect(within(seccion()).queryByText('Ninguna versión revisada tiene problemas.')).toBeNull()
    expect(within(seccion()).queryByText(NOTA)).toBeNull()
    expect(anchos()).toEqual([])
  })

  it('con una sola revisada, lo dice en singular', async () => {
    renderCalidad(
      con(calidad({ technical_check: { clean: 0, with_problems: 1, not_reviewed: 47 } })),
    )

    expect(await screen.findByText('De 1 versión revisada')).toBeTruthy()
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderCalidad(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: SECCION })).toBeTruthy()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()

    retenida.soltar(con(calidad()))

    await titulo('Versiones que enviaste · este mes')
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderCalidad(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(calidad()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar tus revisiones.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: SECCION })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await titulo('Versiones que enviaste · este mes')
    expect(peticiones).toHaveLength(2)
  })

  it.each<[PeriodType, string]>([
    ['month', 'este mes'],
    ['week', 'esta semana'],
  ])('vacía dice qué hacer (%s)', async (periodo, texto) => {
    renderCalidad(con(calidad(SIN_VERSIONES, periodo)), periodo)

    expect(await screen.findByText(`No hay versiones verificadas ${texto}.`)).toBeTruthy()
    expect(
      screen.getByText(
        'Cuando subas una versión, aquí verás qué responde el artista y cómo está el audio.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: SECCION })).toBeTruthy()
    expect(within(seccion()).queryByText(SUBTITULO)).toBeNull()
    expect(within(seccion()).queryByRole('img')).toBeNull()
    expect(within(seccion()).queryByRole('table')).toBeNull()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()
  })

  it('cambiar el periodo no borra las cifras', async () => {
    const retenida = retener()
    simularDashboard({
      calidad: (peticion) =>
        periodoDe(peticion) === 'week' ? retenida.responder() : con(calidad()),
    })
    const queryClient = cliente()
    const { rerender } = render(montar(queryClient, 'month'))
    await titulo('Versiones que enviaste · este mes')

    rerender(montar(queryClient, 'week'))

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(centroDe(dona('Versiones que enviaste · este mes'))).toBe('48 versiones')

    retenida.soltar(con(calidad({}, 'week')))

    await titulo('Versiones que enviaste · esta semana')
    expect(centroDe(dona('Versiones que enviaste · esta semana'))).toBe('9 versiones')
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla la actualización, los datos siguen', async () => {
    let falla = false
    const peticiones = simularDashboard({
      calidad: () => (falla ? problema(500, 'INTERNAL_ERROR') : con(calidad())),
    })
    const queryClient = cliente()
    const visita = render(montar(queryClient, 'month'))
    await titulo('Versiones que enviaste · este mes')

    visita.unmount()
    falla = true
    render(montar(queryClient, 'month'))
    await waitFor(() => expect(peticiones).toHaveLength(2))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))

    expect(within(seccion()).queryByText(/No pudimos cargar/)).toBeNull()
    expect(centroDe(dona('Versiones que enviaste'))).toBe('48 versiones')
  })
})
