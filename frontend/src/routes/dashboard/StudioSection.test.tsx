import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardStudio } from '@/routes/dashboard/dashboardApi'
import StudioSection from '@/routes/dashboard/StudioSection'
import { formatBytes } from '@/routes/dashboard/studioTexts'
import { problema, restaurarApi } from '@/test/api'
import { filasDe } from '@/test/calidad'
import { estudio, GB, gb, MB, SIN_ARTISTAS, SIN_AUDIO, URL_ESTUDIO } from '@/test/estudio'
import { conTexto, retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-109 — ts-dash5.07, spec frontend TS-109 §4 tests 5 a 12: espacio, qué
 * ocupa más, artistas y estados de «Estudio».
 *
 * Contrato de GET /api/v1/dashboard/studio: spec backend TS-109 §3.6.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

const SUBTITULO = 'Cuánto espacio ocupa tu audio y cómo están tus artistas.'
const NOTA =
  'Es una aproximación con los datos de la aplicación. Las subidas que fallaron no se suman: pocas llegan a guardarse.'
const POR_PRODUCCION = 'Qué ocupa más por producción'
const POR_ARTISTA = 'Qué ocupa más por artista'

const con = (datos: DashboardStudio) => ({ status: 200, data: { data: datos } })

function renderEstudio(respuesta: Responder = con(estudio())) {
  const peticiones = simularDashboard({ estudio: respuesta })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <StudioSection />
    </QueryClientProvider>,
  )
  return peticiones
}

const seccion = () => screen.getByRole('region', { name: 'Estudio' })
const titulo = (texto: string) => within(seccion()).findByRole('heading', { level: 3, name: texto })
const tabla = (nombre: string) => within(seccion()).getByRole('table', { name: nombre })
const opcion = (nombre: string) =>
  within(within(seccion()).getByRole('group', { name: 'Qué ocupa más' })).getByRole('button', {
    name: nombre,
  })
const normalizar = (texto: string | null | undefined) => (texto ?? '').replace(/\s+/g, ' ').trim()

/** Etiqueta y cifra de cada `<dt>`: primero el espacio, después los artistas. */
const datos = () =>
  Array.from(seccion().querySelectorAll('dt'), (dt) => [
    normalizar(dt.textContent),
    normalizar(dt.nextElementSibling?.textContent),
  ])

const ancho = (elemento: Element) =>
  Math.round(parseFloat((elemento as HTMLElement).style.width) * 10) / 10
const tramos = () => within(seccion()).queryAllByTestId('tramo-espacio').map(ancho)
const barras = () =>
  within(seccion())
    .queryAllByTestId('barra-ocupa')
    .map((barra) => Math.round(ancho(barra.firstElementChild!)))

describe('TS-109 · formatBytes', () => {
  it.each([
    [0, '0 MB'],
    [1, '1 MB'],
    [700 * MB, '700 MB'],
    [GB - 1, '1,0 GB'],
    [5 * GB, '5,0 GB'],
    [gb(12.3), '12,3 GB'],
  ])('%d bytes son «%s»', (bytes, texto) => {
    expect(formatBytes(bytes)).toBe(texto)
  })
})

describe('TS-109 · StudioSection', () => {
  it('suma lo que está en uso y lo borrado', async () => {
    const peticiones = renderEstudio()
    await titulo('Espacio usado')

    expect(within(seccion()).getByText(conTexto('44,7 GB de 100 GB'))).toBeTruthy()
    expect(datos().slice(0, 3)).toEqual([
      ['En uso', '38,4 GB'],
      ['Borrado, aún ocupa espacio', '6,3 GB'],
      ['Subidas que fallaron', 'hasta 1,2 GB'],
    ])
    expect(within(seccion()).getByText(NOTA)).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Estudio' })).toBeTruthy()
    expect(within(seccion()).getByText(SUBTITULO)).toBeTruthy()
    expect(peticiones).toEqual([{ method: 'GET', url: URL_ESTUDIO, body: undefined }])
  })

  it('sin subidas fallidas no dice «hasta», y la cuota sale de la respuesta', async () => {
    renderEstudio(
      con(estudio({ storage: { ...estudio().storage, quota_bytes: 250 * GB, failed_bytes: 0 } })),
    )
    await titulo('Espacio usado')

    expect(within(seccion()).getByText(conTexto('44,7 GB de 250 GB'))).toBeTruthy()
    expect(datos()[2]).toEqual(['Subidas que fallaron', '0 MB'])
  })

  it.each([
    { caso: 'marco 63', uso: 38.4, borrado: 6.3, total: '44,7 GB', anchos: [38.4, 6.3] },
    { caso: 'pasada', uso: 80, borrado: 40, total: '120,0 GB', anchos: [66.7, 33.3] },
    { caso: 'nada borrado', uso: 25, borrado: 0, total: '25,0 GB', anchos: [25] },
  ])('la barra se mide sobre la cuota ($caso)', async ({ uso, borrado, total, anchos }) => {
    renderEstudio(
      con(
        estudio({
          storage: { ...estudio().storage, in_use_bytes: gb(uso), deleted_bytes: gb(borrado) },
        }),
      ),
    )
    await titulo('Espacio usado')

    expect(within(seccion()).getByText(conTexto(`${total} de 100 GB`))).toBeTruthy()
    expect(tramos()).toEqual(anchos)
  })

  it('lista lo que más ocupa y cambia de vista', async () => {
    const peticiones = renderEstudio()
    const user = userEvent.setup()
    await titulo('Qué ocupa más')

    expect(opcion('Por producción').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Por artista').getAttribute('aria-pressed')).toBe('false')
    expect(filasDe(tabla(POR_PRODUCCION))).toEqual([
      ['Raíces', '12,3 GB'],
      ['Neón', '8,1 GB'],
      ['Marea alta', '6,4 GB'],
      ['Ecos del Puerto', '4,2 GB'],
      ['Costa norte', '2,4 GB'],
      ['Otras 9 producciones', '5,0 GB'],
    ])
    expect(
      within(tabla(POR_PRODUCCION))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Producción', 'Espacio'])
    expect(barras()).toEqual([100, 66, 52, 34, 20])

    await user.click(opcion('Por artista'))

    expect(opcion('Por artista').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Por producción').getAttribute('aria-pressed')).toBe('false')
    expect(within(seccion()).queryByRole('table', { name: POR_PRODUCCION })).toBeNull()
    expect(filasDe(tabla(POR_ARTISTA))).toEqual([
      ['Ana Vega', '14,7 GB'],
      ['Los Pumas', '9,6 GB'],
      ['Luna Rivera', '7,1 GB'],
      ['Mateo Salas', '5,2 GB'],
      ['Dúo Sal', '1,8 GB'],
    ])
    expect(
      within(tabla(POR_ARTISTA))
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Artista', 'Espacio'])
    expect(peticiones).toHaveLength(1)
  })

  it('no reordena los empates del servidor', async () => {
    const { top } = estudio()
    const [primera, segunda] = top.by_production.items
    renderEstudio(
      con(
        estudio({
          top: {
            ...top,
            by_production: {
              items: [
                { ...primera, name: 'Zafiro', bytes: gb(3) },
                { ...segunda, name: 'Alba', bytes: gb(3) },
              ],
              others: { count: 0, bytes: 0 },
            },
          },
        }),
      ),
    )
    await titulo('Qué ocupa más')

    expect(filasDe(tabla(POR_PRODUCCION)).map(([nombre]) => nombre)).toEqual(['Zafiro', 'Alba'])
  })

  it.each([
    { vista: 'Por producción', nombre: POR_PRODUCCION, count: 1, texto: 'Otra producción' },
    { vista: 'Por artista', nombre: POR_ARTISTA, count: 1, texto: 'Otro artista' },
    { vista: 'Por artista', nombre: POR_ARTISTA, count: 3, texto: 'Otros 3 artistas' },
  ])('nombra a los demás ($texto)', async ({ vista, nombre, count, texto }) => {
    const { top } = estudio()
    const others = { count, bytes: 700 * MB }
    renderEstudio(
      con(
        estudio({
          top: {
            by_production: { ...top.by_production, others },
            by_artist: { ...top.by_artist, others },
          },
        }),
      ),
    )
    const user = userEvent.setup()
    await titulo('Qué ocupa más')
    await user.click(opcion(vista))

    expect(filasDe(tabla(nombre)).at(-1)).toEqual([texto, '700 MB'])
  })

  it('cuenta a los artistas por estado (marco 63)', async () => {
    renderEstudio()
    await titulo('Artistas')

    expect(within(seccion()).getByText(conTexto('10 artistas'))).toBeTruthy()
  })

  it('cuenta a los artistas por estado (cifras distintas)', async () => {
    renderEstudio(
      con(
        estudio({
          artists: {
            active: 7,
            invited: 4,
            invitation_expired: 0,
            not_invited: 3,
            inactive: 2,
            not_accepted: [],
          },
        }),
      ),
    )
    await titulo('Artistas')

    expect(within(seccion()).getByText(conTexto('16 artistas'))).toBeTruthy()
    expect(datos().slice(3)).toEqual([
      ['Activos', '7'],
      ['Invitados', '4'],
      ['Invitación vencida', '0'],
      ['Sin invitar', '3'],
      ['Inactivos', '2'],
    ])
  })

  it('cuenta a los artistas por estado (uno)', async () => {
    renderEstudio(con(estudio({ artists: { ...SIN_ARTISTAS.artists, active: 1 } })))
    await titulo('Artistas')

    expect(within(seccion()).getByText(conTexto('1 artista'))).toBeTruthy()
  })

  it.each([
    { caso: 'uno', vencidas: 1, nombres: ['Marco Ríos'], filas: ['Marco Ríos'] },
    {
      caso: 'más de cinco',
      vencidas: 7,
      nombres: ['Zoe', 'Bruno', 'Marco', 'Alba', 'Iker'],
      filas: ['Zoe', 'Bruno', 'Marco', 'Alba', 'Iker', 'y 2 más'],
    },
  ])('nombra a quien no aceptó ($caso)', async ({ vencidas, nombres, filas }) => {
    renderEstudio(
      con(
        estudio({
          artists: {
            ...estudio().artists,
            invitation_expired: vencidas,
            not_accepted: nombres.map((name, i) => ({ id: `art-v${i}`, name })),
          },
        }),
      ),
    )
    await titulo('Artistas')

    expect(within(seccion()).getByText('No aceptaron la invitación')).toBeTruthy()
    expect(
      within(seccion())
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(filas)
  })

  it('nombra a quien no aceptó (ninguno)', async () => {
    renderEstudio(
      con(estudio({ artists: { ...estudio().artists, invitation_expired: 0, not_accepted: [] } })),
    )
    await titulo('Artistas')

    expect(within(seccion()).queryByText('No aceptaron la invitación')).toBeNull()
    expect(within(seccion()).queryByRole('list')).toBeNull()
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderEstudio(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Estudio' })).toBeTruthy()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()

    retenida.soltar(con(estudio()))

    await titulo('Espacio usado')
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderEstudio(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(estudio()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar el estado de tu estudio.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await titulo('Espacio usado')
    expect(peticiones).toHaveLength(2)
  })

  it('vacía dice qué hacer', async () => {
    renderEstudio(con(estudio({ ...SIN_AUDIO, ...SIN_ARTISTAS })))

    expect(await screen.findByText('Todavía no hay audio ni artistas.')).toBeTruthy()
    expect(
      screen.getByText(
        'Registra un artista y sube una versión para ver aquí cómo está tu estudio.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Estudio' })).toBeTruthy()
    expect(within(seccion()).queryByText(SUBTITULO)).toBeNull()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()
    expect(within(seccion()).queryByRole('table')).toBeNull()
  })

  it('con artistas y sin audio en uso, solo se vacía su bloque', async () => {
    renderEstudio(con(estudio(SIN_AUDIO)))
    await titulo('Qué ocupa más')

    expect(within(seccion()).getByText('Todavía no hay audio en uso.')).toBeTruthy()
    expect(within(seccion()).queryByRole('group')).toBeNull()
    expect(within(seccion()).queryByRole('table')).toBeNull()
    expect(within(seccion()).getByText(conTexto('0 MB de 100 GB'))).toBeTruthy()
    expect(tramos()).toEqual([])
    expect(within(seccion()).getByText(conTexto('10 artistas'))).toBeTruthy()
  })

  it('con audio y sin artistas, solo se vacía su bloque', async () => {
    renderEstudio(con(estudio(SIN_ARTISTAS)))
    await titulo('Artistas')

    expect(within(seccion()).getByText('Todavía no tienes artistas.')).toBeTruthy()
    expect(within(seccion()).queryByText('Activos')).toBeNull()
    expect(within(seccion()).getByText(conTexto('44,7 GB de 100 GB'))).toBeTruthy()
  })

  it.each(['deleted_bytes', 'failed_bytes'] as const)(
    'solo con %s no se da por vacía',
    async (grupo) => {
      renderEstudio(
        con(
          estudio({
            ...SIN_AUDIO,
            ...SIN_ARTISTAS,
            storage: { ...SIN_AUDIO.storage, [grupo]: gb(2) },
          }),
        ),
      )

      expect(await titulo('Espacio usado')).toBeTruthy()
      expect(screen.queryByText('Todavía no hay audio ni artistas.')).toBeNull()
    },
  )
})
