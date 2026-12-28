import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardProductionMix } from '@/routes/dashboard/dashboardApi'
import ProductionMixSection from '@/routes/dashboard/ProductionMixSection'
import { problema, restaurarApi } from '@/test/api'
import { centroDe, filasDe } from '@/test/calidad'
import { formatos, SIN_TERMINADAS, URL_FORMATOS } from '@/test/estudio'
import { retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-109 — ts-dash5.07, spec frontend TS-109 §4 tests 1 a 4: la dona, la tabla
 * de esfuerzo y los estados de «Qué produces».
 *
 * Contrato de GET /api/v1/dashboard/production-mix: spec backend TS-109 §3.2.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

const TITULO = 'Qué produces · últimos 6 meses'
const SUBTITULO =
  'Qué terminas y cuánto trabajo te lleva cada formato. No cambia con «Este mes» o «Esta semana».'
const DONA = 'Terminadas por formato'
const TABLA = 'Cuánto trabajo lleva cada formato'
const NOTA =
  'Medias de lo que terminaste. Los días cuentan desde que creaste la producción hasta que se aprobó su última canción.'

const con = (datos: DashboardProductionMix) => ({ status: 200, data: { data: datos } })

function renderFormatos(respuesta: Responder = con(formatos())) {
  const peticiones = simularDashboard({ formatos: respuesta })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ProductionMixSection />
    </QueryClientProvider>,
  )
  return peticiones
}

const seccion = () => screen.getByRole('region', { name: 'Qué produces' })
const dona = () => within(seccion()).findByRole('img', { name: new RegExp(`^${DONA}: `) })
const tabla = (nombre: string) => within(seccion()).findByRole('table', { name: nombre })

/** Textos de cada fila de datos de la tabla de esfuerzo. */
async function esfuerzo() {
  return within(await tabla(TABLA))
    .getAllByRole('rowheader')
    .map((nombre) => [
      nombre.textContent,
      ...Array.from(nombre.closest('tr')!.querySelectorAll('td'), (td) => td.textContent),
    ])
}

describe('TS-109 · ProductionMixSection', () => {
  it('reparte lo terminado por formato (marco 63)', async () => {
    const peticiones = renderFormatos()
    const user = userEvent.setup()
    const grafico = await dona()

    expect(centroDe(grafico)).toBe('9 producciones')
    expect(filasDe(await tabla(DONA))).toEqual([
      ['Sencillo', '5 · 56 %'],
      ['EP', '3 · 33 %'],
      ['Álbum', '1 · 11 %'],
    ])
    expect(
      within(await tabla(DONA))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Formato', 'Producciones'])
    expect(within(seccion()).getByRole('heading', { level: 2, name: TITULO })).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 3, name: DONA })).toBeTruthy()
    expect(within(seccion()).getByText(SUBTITULO)).toBeTruthy()

    for (const [parte, centro] of [
      ['sencillo', '5 sencillos'],
      ['ep', '3 EP'],
      ['album', '1 álbum'],
    ]) {
      await user.hover(within(grafico).getByTestId(`parte-${parte}`))
      expect(centroDe(grafico)).toBe(centro)
    }
    expect(peticiones).toEqual([{ method: 'GET', url: URL_FORMATOS, body: undefined }])
  })

  it.each([
    { sencillos: 1, albumes: 0, total: '1 producción', parte: 'sencillo', centro: '1 sencillo' },
    { sencillos: 0, albumes: 2, total: '2 producciones', parte: 'album', centro: '2 álbumes' },
  ])(
    'reparte lo terminado por formato ($centro)',
    async ({ sencillos, albumes, total, parte, centro }) => {
      renderFormatos(
        con(
          formatos({
            formats: [
              {
                format: 'sencillo',
                finished: sencillos,
                avg_changes_per_song: sencillos ? 1 : null,
                avg_days: sencillos ? 4 : null,
              },
              { format: 'ep', finished: 0, avg_changes_per_song: null, avg_days: null },
              {
                format: 'album',
                finished: albumes,
                avg_changes_per_song: albumes ? 1 : null,
                avg_days: albumes ? 4 : null,
              },
            ],
          }),
        ),
      )
      const user = userEvent.setup()
      const grafico = await dona()

      expect(centroDe(grafico)).toBe(total)
      await user.hover(within(grafico).getByTestId(`parte-${parte}`))
      expect(centroDe(grafico)).toBe(centro)
    },
  )

  it('dice cuánto trabajo lleva cada formato', async () => {
    renderFormatos()

    expect(await esfuerzo()).toEqual([
      ['Sencillo', '5', '0,8', '12 días'],
      ['EP', '3', '1,4', '38 días'],
      ['Álbum', '1', '1,9', '96 días'],
    ])
    expect(
      within(await tabla(TABLA))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Formato', 'Terminadas', 'Cambios por canción', 'Días hasta terminar'])
    expect(within(seccion()).getByRole('heading', { level: 3, name: TABLA })).toBeTruthy()
    expect(within(seccion()).getByText(NOTA)).toBeTruthy()
  })

  it('respeta el orden del servidor y los valores de borde', async () => {
    renderFormatos(
      con(
        formatos({
          formats: [
            { format: 'album', finished: 2, avg_changes_per_song: 1, avg_days: 1 },
            { format: 'sencillo', finished: 7, avg_changes_per_song: 0, avg_days: 0 },
            { format: 'ep', finished: 4, avg_changes_per_song: 2.5, avg_days: 30 },
          ],
        }),
      ),
    )

    expect(await esfuerzo()).toEqual([
      ['Álbum', '2', '1,0', '1 día'],
      ['Sencillo', '7', '0,0', 'menos de 1 día'],
      ['EP', '4', '2,5', '30 días'],
    ])
    expect(filasDe(await tabla(DONA)).map(([nombre]) => nombre)).toEqual([
      'Álbum',
      'Sencillo',
      'EP',
    ])
  })

  it('un formato sin terminadas sigue en la tabla', async () => {
    const [sencillo, ep] = formatos().formats
    renderFormatos(
      con(
        formatos({
          formats: [
            sencillo,
            ep,
            { format: 'album', finished: 0, avg_changes_per_song: null, avg_days: null },
          ],
        }),
      ),
    )

    const fila = within(await tabla(TABLA))
      .getByRole('rowheader', { name: 'Álbum' })
      .closest('tr')!
    const [terminadas, ...medias] = Array.from(fila.querySelectorAll('td'))
    expect(terminadas.textContent).toBe('0')
    expect(medias).toHaveLength(2)
    for (const media of medias) {
      expect(within(media).getByText('—').getAttribute('aria-hidden')).toBe('true')
      expect(within(media).getByText('Sin datos').className).toContain('sr-only')
    }
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderFormatos(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: TITULO })).toBeTruthy()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()

    retenida.soltar(con(formatos()))

    await dona()
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderFormatos(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(formatos()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar lo que produces.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: TITULO })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await dona()
    expect(peticiones).toHaveLength(2)
  })

  it('vacía dice qué hacer', async () => {
    renderFormatos(con(formatos(SIN_TERMINADAS)))

    expect(
      await screen.findByText('No terminaste ninguna producción en estos 6 meses.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Cuando se aprueben todas las canciones de una, aquí verás cuánto trabajo te llevó.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: TITULO })).toBeTruthy()
    expect(within(seccion()).queryByText(SUBTITULO)).toBeNull()
    expect(within(seccion()).queryByRole('img')).toBeNull()
    expect(within(seccion()).queryByRole('table')).toBeNull()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()
  })
})
