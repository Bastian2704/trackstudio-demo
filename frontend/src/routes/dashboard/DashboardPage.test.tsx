import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatDateTime } from '@/lib/dates'
import type { DashboardKpis } from '@/routes/dashboard/dashboardApi'
import DashboardPage from '@/routes/dashboard/DashboardPage'
import { problema, restaurarApi, type RespuestaSimulada } from '@/test/api'
import { URL_CALIDAD } from '@/test/calidad'
import { entregas, URL_ENTREGAS } from '@/test/entregas'
import { estudio, formatos, URL_ESTUDIO, URL_FORMATOS } from '@/test/estudio'
import { hoy, muchos, sesionesHoy, SOLICITUD_HOY, URL_HOY, URL_SESIONES } from '@/test/hoy'
import {
  conTexto,
  kpis,
  NOVIEMBRE,
  peticionesA,
  periodoDe,
  PIE_MES,
  PIE_SEMANA,
  retener,
  semana,
  simularDashboard,
  simularResizeObserver,
  URL_KPIS,
  type OpcionesDashboard,
} from '@/test/kpis'

/*
 * TS-95 — ts-amp-dash.06, spec frontend TS-95 §4 tests 1 a 9: bloque `process`
 * de GET /api/v1/dashboard (spec backend TS-95 §3.3).
 *
 * TS-105 — ts-dash1.07, spec frontend TS-105 §4 tests 1 a 8: cabecera con el
 * selector de periodo, estados de cada bloque por su cuenta y pie. La API
 * simulada responde por URL (`simularDashboard`).
 *
 * TS-106 — ts-dash2.07, spec frontend TS-106 §4 tests 14 y 15: dónde va
 * «Entregas» y que cada sección falla por su cuenta.
 *
 * TS-107 — ts-dash3.07, spec frontend TS-107 §4 tests 13 a 17: orden, periodo,
 * caché y fallos de «Para hoy» y «Sesiones». El pie cuenta también las sesiones.
 *
 * TS-108 — ts-dash4.07, spec frontend TS-108 §4 tests 12 a 15: orden, periodo y
 * fallos de «Revisiones y calidad del audio», y los comentarios en el pie.
 *
 * TS-109 — ts-dash5.07, spec frontend TS-109 §4 tests 13 a 18: sin tarjetas de
 * TS-85 ni actividad reciente; la tabla de TS-95 pasa a «Todas las
 * producciones», plegada, y pide sus datos al abrirse.
 */
const URL_DASHBOARD = '/api/v1/dashboard'

function fila(cambios: Record<string, unknown> = {}) {
  return {
    id: 'prod-x',
    name: 'Producción',
    artist: { id: 'art-1', name: 'Luna Rivera' },
    due_date: null,
    is_overdue: false,
    songs_total: 0,
    songs_approved: 0,
    versions_verified: 0,
    versions_with_warnings: 0,
    avg_response_ms: null,
    songs_review_overdue: 0,
    songs: [],
    ...cambios,
  }
}

function cancion(cambios: Record<string, unknown> = {}) {
  return {
    id: 'song-x',
    name: 'Canción',
    rounds: 0,
    is_approved: false,
    waiting_since: null,
    is_review_overdue: false,
    ...cambios,
  }
}

const FARO_DESDE = '2026-11-28T14:00:00+00:00'
const BRUMA_DESDE = '2026-12-01T21:30:00+00:00'

/*
 * Orden del servidor: ni alfabético ni por fecha, para que cualquier
 * ordenación en el cliente lo cambie. «Stellar Drift» tiene la fecha vencida
 * pero no está atrasada (todo aprobado): el atraso lo decide el servidor.
 */
const PROCESO = {
  review_overdue_after_hours: 72,
  avg_response_ms: 93600000,
  productions: [
    fila({
      id: 'prod-h',
      name: 'Horizonte Azul',
      due_date: '2026-11-28',
      is_overdue: true,
      songs_total: 4,
      songs_approved: 2,
      versions_verified: 9,
      versions_with_warnings: 3,
      avg_response_ms: 100800000,
      songs: [
        cancion({ id: 'song-h1', name: 'Alba', is_approved: true }),
        cancion({ id: 'song-h2', name: 'Cénit', is_approved: true }),
        cancion({ id: 'song-h3', name: 'Ocaso' }),
        cancion({ id: 'song-h4', name: 'Noche' }),
      ],
    }),
    fila({
      id: 'prod-e',
      name: 'Ecos del Puerto',
      artist: { id: 'art-2', name: 'Mateo Salas' },
      due_date: '2026-12-20',
      songs_total: 4,
      songs_approved: 1,
      versions_verified: 7,
      versions_with_warnings: 2,
      avg_response_ms: 86400000,
      songs_review_overdue: 1,
      songs: [
        cancion({ id: 'song-e1', name: 'Marea alta', rounds: 1, is_approved: true }),
        cancion({
          id: 'song-e2',
          name: 'Faro',
          rounds: 2,
          waiting_since: FARO_DESDE,
          is_review_overdue: true,
        }),
        cancion({ id: 'song-e3', name: 'Bruma', waiting_since: BRUMA_DESDE }),
        cancion({ id: 'song-e4', name: 'Mar de fondo', rounds: 1 }),
      ],
    }),
    fila({
      id: 'prod-s',
      name: 'Stellar Drift',
      due_date: '2026-11-20',
      songs_total: 1,
      songs_approved: 1,
      versions_verified: 1,
      avg_response_ms: 64800000,
      songs: [cancion({ id: 'song-s1', name: 'Órbita', is_approved: true })],
    }),
    fila({
      id: 'prod-r',
      name: 'Raíces',
      artist: { id: 'art-3', name: 'Ana Torres' },
      due_date: '2027-01-15',
      songs_total: 2,
      versions_verified: 2,
      versions_with_warnings: 1,
      songs_review_overdue: 2,
      songs: [
        cancion({
          id: 'song-r1',
          name: 'Tierra',
          waiting_since: FARO_DESDE,
          is_review_overdue: true,
        }),
        cancion({
          id: 'song-r2',
          name: 'Agua',
          waiting_since: FARO_DESDE,
          is_review_overdue: true,
        }),
      ],
    }),
    fila({ id: 'prod-d', name: 'Demo acústica', artist: { id: 'art-2', name: 'Mateo Salas' } }),
  ],
}

const RESUMEN = { process: PROCESO }

const VACIO = {
  process: { review_overdue_after_hours: 72, avg_response_ms: null, productions: [] },
}

beforeEach(() => {
  simularResizeObserver()
})

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.unstubAllGlobals()
})

/** Muestra la búsqueda de la URL, para comprobar qué escribe el selector. */
function Ubicacion() {
  return <p data-testid="ubicacion">{useLocation().search}</p>
}

/**
 * `respuesta` es la de GET /api/v1/dashboard; los KPIs y el detalle responden
 * por defecto con los dobles de `@/test/kpis`.
 */
function renderDashboard(
  respuesta: RespuestaSimulada,
  { ruta = '/dashboard', ...opciones }: Omit<OpcionesDashboard, 'resumen'> & { ruta?: string } = {},
) {
  const peticiones = simularDashboard({ resumen: respuesta, ...opciones })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <DashboardPage />
        <Ubicacion />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

const TODAS = 'Todas las producciones'

async function region(nombre: string): Promise<HTMLElement> {
  return screen.findByRole('region', { name: nombre })
}

/** El botón de plegar. Su nombre es solo el título (spec TS-109 §3.5). */
const botonTodas = () => screen.getByRole('button', { name: TODAS })

async function abrirTodas(): Promise<HTMLElement> {
  const seccion = await region(TODAS)
  await userEvent.setup().click(botonTodas())
  return seccion
}

/** Celdas propias de una fila, sin las de una tabla anidada. */
function celdas(fila: HTMLElement): HTMLElement[] {
  return within(fila)
    .queryAllByRole('cell')
    .filter((celda) => celda.parentElement === fila)
}

/** Filas de datos de una tabla: ni la cabecera ni la fila de detalle (una celda). */
function filas(tabla: HTMLElement, columnas: number): HTMLElement[] {
  return within(tabla)
    .getAllByRole('row')
    .filter((fila) => fila.closest('table') === tabla && celdas(fila).length === columnas)
}

async function tablaProducciones(proceso: unknown = PROCESO) {
  renderDashboard({ status: 200, data: { data: { process: proceso } } })
  const seccion = await abrirTodas()
  return { seccion, tabla: await within(seccion).findByRole('table', { name: 'Producciones' }) }
}

function filaDe(tabla: HTMLElement, nombre: string): HTMLElement {
  const encontrada = filas(tabla, 6).find(
    (fila) => within(celdas(fila)[0]).queryByRole('link', { name: nombre }) !== null,
  )
  if (!encontrada) throw new Error(`Sin fila para ${nombre}`)
  return encontrada
}

/** Texto de la celda `columna` (0: Producción … 4: Respuesta media) de una producción. */
function celda(tabla: HTMLElement, nombre: string, columna: number): HTMLElement {
  return celdas(filaDe(tabla, nombre))[columna]
}

function respuestaMediaDelEstudio(seccion: HTMLElement): string | null {
  const dt = within(seccion).getByText('Respuesta media del artista, desde el inicio', {
    selector: 'dt',
  })
  return dt.nextElementSibling?.textContent ?? null
}

describe('TS-95 · Todas las producciones', () => {
  it('muestra una fila por producción en el orden del servidor', async () => {
    const { tabla } = await tablaProducciones()

    expect(
      filas(tabla, 6).map((fila) => within(celdas(fila)[0]).getByRole('link').textContent),
    ).toEqual(['Horizonte Azul', 'Ecos del Puerto', 'Stellar Drift', 'Raíces', 'Demo acústica'])

    const ecos = within(celda(tabla, 'Ecos del Puerto', 0))
    expect(ecos.getByRole('link', { name: 'Ecos del Puerto' }).getAttribute('href')).toBe(
      '/producciones/prod-e/editar',
    )
    expect(ecos.getByText('Mateo Salas')).toBeTruthy()
    expect(celda(tabla, 'Ecos del Puerto', 1).textContent?.trim()).toBe('20 dic 2026')
    expect(celda(tabla, 'Ecos del Puerto', 2).textContent?.trim()).toBe('1 de 4 aprobadas')
    expect(within(celda(tabla, 'Ecos del Puerto', 3)).getByText('7 verificadas')).toBeTruthy()
    expect(within(celda(tabla, 'Ecos del Puerto', 3)).getByText('2 con advertencias')).toBeTruthy()

    expect(celda(tabla, 'Stellar Drift', 2).textContent?.trim()).toBe('1 de 1 aprobadas')
    expect(within(celda(tabla, 'Stellar Drift', 3)).getByText('1 verificada')).toBeTruthy()
    expect(within(celda(tabla, 'Stellar Drift', 3)).getByText('Sin advertencias')).toBeTruthy()

    expect(celda(tabla, 'Demo acústica', 1).textContent?.trim()).toBe('Sin fecha')
    expect(celda(tabla, 'Demo acústica', 2).textContent?.trim()).toBe('Sin canciones')
    expect(within(celda(tabla, 'Demo acústica', 3)).getByText('0 verificadas')).toBeTruthy()
  })

  it('no desplaza la fecha de entrega por la zona horaria', async () => {
    const { tabla } = await tablaProducciones({
      ...PROCESO,
      productions: [fila({ name: 'Fin de año', due_date: '2026-12-01' })],
    })

    expect(celda(tabla, 'Fin de año', 1).textContent?.trim()).toBe('1 dic 2026')
  })

  it.each([
    { ms: 100800000, texto: '1 d 4 h' },
    { ms: 86400000, texto: '1 d' },
    { ms: 96600000, texto: '1 d 2 h' },
    { ms: 64800000, texto: '18 h' },
    { ms: 5399999, texto: '1 h 29 min' },
    { ms: 2700000, texto: '45 min' },
    { ms: 20000, texto: 'menos de 1 min' },
  ])('formatea el tiempo de respuesta $ms ms como «$texto»', async ({ ms, texto }) => {
    const { tabla } = await tablaProducciones({
      ...PROCESO,
      productions: [fila({ name: 'Medida', avg_response_ms: ms })],
    })

    expect(celda(tabla, 'Medida', 4).textContent?.trim()).toBe(texto)
  })

  it('sin decisiones muestra «—» y lo anuncia como «Sin decisiones»', async () => {
    const { tabla } = await tablaProducciones()
    const media = within(celda(tabla, 'Demo acústica', 4))

    expect(media.getByText('—').getAttribute('aria-hidden')).toBe('true')
    expect(media.getByText('Sin decisiones').className).toContain('sr-only')
  })

  it('marca el atraso y las revisiones vencidas con texto', async () => {
    const { tabla } = await tablaProducciones()

    expect(within(celda(tabla, 'Horizonte Azul', 0)).getByText('Vencida')).toBeTruthy()
    expect(within(celda(tabla, 'Ecos del Puerto', 0)).getByText('1 revisión vencida')).toBeTruthy()
    expect(within(celda(tabla, 'Raíces', 0)).getByText('2 revisiones vencidas')).toBeTruthy()

    for (const nombre of ['Ecos del Puerto', 'Stellar Drift', 'Raíces', 'Demo acústica']) {
      expect(celda(tabla, nombre, 0).textContent).not.toContain('Vencida')
    }
    for (const nombre of ['Horizonte Azul', 'Stellar Drift', 'Demo acústica']) {
      expect(celda(tabla, nombre, 0).textContent).not.toMatch(/vencida/)
    }
    expect(tabla.textContent).not.toContain('Atrasada')
  })

  it('muestra la respuesta media del estudio y el umbral del servidor', async () => {
    const { seccion } = await tablaProducciones({ ...PROCESO, review_overdue_after_hours: 48 })

    expect(
      within(seccion).getByText(/Revisión vencida: más de 48 h sin decisión del artista\./),
    ).toBeTruthy()
    expect(respuestaMediaDelEstudio(seccion)).toBe('1 d 2 h')
  })

  it('despliega las canciones de una producción', async () => {
    const { tabla } = await tablaProducciones()
    const user = userEvent.setup()
    const boton = within(tabla).getByRole('button', { name: 'Ver canciones de Ecos del Puerto' })

    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('table', { name: 'Canciones de Ecos del Puerto' })).toBeNull()

    await user.click(boton)

    expect(boton.getAttribute('aria-expanded')).toBe('true')
    const detalle = document.getElementById(boton.getAttribute('aria-controls') ?? '')
    expect(detalle).not.toBeNull()
    expect(filaDe(tabla, 'Ecos del Puerto').nextElementSibling).toBe(detalle)

    const canciones = within(detalle as HTMLElement).getByRole('table', {
      name: 'Canciones de Ecos del Puerto',
    })
    expect(
      within(canciones)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Canción', 'Cambios', 'Estado'])
    const filasCanciones = filas(canciones, 3)
    // En el teléfono la etiqueta de la celda sale de `data-label`.
    expect(celdas(filasCanciones[0]).map((td) => td.dataset.label)).toEqual([
      'Canción',
      'Cambios',
      'Estado',
    ])
    expect(filasCanciones.map((f) => within(celdas(f)[0]).getByRole('link').textContent)).toEqual([
      'Marea alta',
      'Faro',
      'Bruma',
      'Mar de fondo',
    ])
    expect(within(celdas(filasCanciones[1])[0]).getByRole('link').getAttribute('href')).toBe(
      '/canciones/song-e2/editar',
    )
    expect(filasCanciones.map((f) => celdas(f)[1].textContent)).toEqual(['1', '2', '0', '1'])

    await user.click(boton)

    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('table', { name: 'Canciones de Ecos del Puerto' })).toBeNull()
  })

  it('pinta el estado de cada canción', async () => {
    const { tabla } = await tablaProducciones()
    const user = userEvent.setup()

    await user.click(
      within(tabla).getByRole('button', { name: 'Ver canciones de Ecos del Puerto' }),
    )

    const canciones = screen.getByRole('table', { name: 'Canciones de Ecos del Puerto' })
    const [aprobada, vencida, esperando, pendiente] = filas(canciones, 3).map((f) => celdas(f)[2])

    expect(aprobada.textContent?.trim()).toBe('Aprobada')
    expect(pendiente.textContent?.trim()).toBe('Pendiente del productor')

    expect(within(vencida).getByText('Revisión vencida')).toBeTruthy()
    expect(within(vencida).getByText(`Desde el ${formatDateTime(FARO_DESDE)}`)).toBeTruthy()
    expect(vencida.textContent).not.toContain('Esperando al artista')

    expect(within(esperando).getByText('Esperando al artista')).toBeTruthy()
    expect(within(esperando).getByText(`Desde el ${formatDateTime(BRUMA_DESDE)}`)).toBeTruthy()
    expect(esperando.textContent).not.toContain('Revisión vencida')
  })

  it('abre varias producciones a la vez y no ofrece despliegue sin canciones', async () => {
    const { tabla } = await tablaProducciones()
    const user = userEvent.setup()

    await user.click(
      within(tabla).getByRole('button', { name: 'Ver canciones de Ecos del Puerto' }),
    )
    await user.click(within(tabla).getByRole('button', { name: 'Ver canciones de Raíces' }))

    expect(screen.getByRole('table', { name: 'Canciones de Ecos del Puerto' })).toBeTruthy()
    expect(screen.getByRole('table', { name: 'Canciones de Raíces' })).toBeTruthy()
    expect(
      within(tabla).queryByRole('button', { name: 'Ver canciones de Demo acústica' }),
    ).toBeNull()
  })

  it('sin producciones muestra el estado vacío', async () => {
    renderDashboard({ status: 200, data: { data: VACIO } })
    const seccion = await abrirTodas()

    expect(await within(seccion).findByText('Aún no hay producciones.')).toBeTruthy()
    expect(within(seccion).queryByRole('table')).toBeNull()
    expect(respuestaMediaDelEstudio(seccion)).toContain('Sin decisiones')
  })
})

const RESUMEN_OK: RespuestaSimulada = { status: 200, data: { data: RESUMEN } }

function conKpis(datos: DashboardKpis): RespuestaSimulada {
  return { status: 200, data: { data: datos } }
}

function periodo() {
  return screen.getByRole('group', { name: 'Periodo' })
}

function opcion(nombre: 'Este mes' | 'Esta semana') {
  return within(periodo()).getByRole('button', { name: nombre })
}

function indicadores() {
  return screen.getByRole('region', { name: 'Indicadores' })
}

async function tarjetasKpi() {
  const seccion = await screen.findByRole('region', { name: 'Indicadores' })
  return within(seccion).findAllByRole('heading', { level: 3 })
}

describe('TS-105 · página', () => {
  it('pide los KPIs del mes por defecto', async () => {
    const peticiones = renderDashboard(RESUMEN_OK)

    expect(
      await screen.findByText('Diciembre, del 1 al 14 · comparado con noviembre completo'),
    ).toBeTruthy()

    // La cabecera, la sección y el pie comparten una sola petición.
    expect(peticionesA(peticiones, URL_KPIS)).toEqual([
      { method: 'GET', url: URL_KPIS, body: undefined, params: { period: 'month' } },
    ])

    expect(opcion('Este mes').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Esta semana').getAttribute('aria-pressed')).toBe('false')
  })

  it.each([
    {
      caso: 'dentro del mes',
      datos: semana(),
      linea: 'Semana del 14 al 16 dic · comparada con la semana anterior completa',
    },
    {
      caso: 'que cruza el mes',
      datos: semana({
        period: { type: 'week', start: '2026-12-28', end: '2027-01-03' },
        previous_period: { type: 'week', start: '2026-12-21', end: '2026-12-27' },
        footer: { ...PIE_SEMANA, generated_at: '2027-01-02T17:00:00+00:00' },
      }),
      linea: 'Semana del 28 dic al 2 ene · comparada con la semana anterior completa',
    },
  ])('lee la semana de la URL ($caso)', async ({ datos, linea }) => {
    const peticiones = renderDashboard(RESUMEN_OK, {
      ruta: '/dashboard?period=week',
      kpis: conKpis(datos),
    })

    expect(await screen.findByText(linea)).toBeTruthy()
    expect(peticionesA(peticiones, URL_KPIS).map((p) => p.params)).toEqual([{ period: 'week' }])
    expect(opcion('Esta semana').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Este mes').getAttribute('aria-pressed')).toBe('false')
  })

  it('trata un periodo inválido como el mes', async () => {
    const peticiones = renderDashboard(RESUMEN_OK, { ruta: '/dashboard?period=year' })

    await tarjetasKpi()
    expect(peticionesA(peticiones, URL_KPIS).map((p) => p.params)).toEqual([{ period: 'month' }])
    expect(opcion('Este mes').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Esta semana').getAttribute('aria-pressed')).toBe('false')
  })

  it('el selector guarda el periodo en la URL y vuelve a pedir', async () => {
    const peticiones = renderDashboard(RESUMEN_OK)
    const user = userEvent.setup()
    await tarjetasKpi()

    await user.click(opcion('Esta semana'))

    await waitFor(() => expect(screen.getByTestId('ubicacion').textContent).toBe('?period=week'))
    await waitFor(() =>
      expect(peticionesA(peticiones, URL_KPIS).map((p) => p.params)).toEqual([
        { period: 'month' },
        { period: 'week' },
      ]),
    )
    expect(opcion('Esta semana').getAttribute('aria-pressed')).toBe('true')
    expect(opcion('Este mes').getAttribute('aria-pressed')).toBe('false')
    expect(
      await screen.findByText(
        'Semana del 14 al 16 dic · comparada con la semana anterior completa',
      ),
    ).toBeTruthy()

    await user.click(opcion('Este mes'))

    await waitFor(() => expect(screen.getByTestId('ubicacion').textContent).toBe('?period=month'))
    expect(opcion('Este mes').getAttribute('aria-pressed')).toBe('true')
  })

  it.each([
    {
      caso: 'el día 1 del mes',
      ruta: '/dashboard',
      datos: kpis({ footer: { ...PIE_MES, generated_at: '2026-12-01T17:00:00+00:00' } }),
      linea: 'Diciembre, día 1 · comparado con noviembre completo',
    },
    {
      // A las 21:00 del 30 de noviembre en Guayaquil ya es 1 de diciembre en UTC.
      caso: 'la última noche del mes',
      ruta: '/dashboard',
      datos: kpis({
        period: NOVIEMBRE,
        previous_period: { type: 'month', start: '2026-10-01', end: '2026-10-31' },
        footer: { ...PIE_MES, generated_at: '2026-12-01T02:00:00+00:00' },
      }),
      linea: 'Noviembre, del 1 al 30 · comparado con octubre completo',
    },
    {
      caso: 'el lunes',
      ruta: '/dashboard?period=week',
      datos: semana({ footer: { ...PIE_SEMANA, generated_at: '2026-12-14T17:00:00+00:00' } }),
      linea: 'Semana del lunes 14 dic · comparada con la semana anterior completa',
    },
  ])('el día 1 del periodo dice «día 1» ($caso)', async ({ ruta, datos, linea }) => {
    renderDashboard(RESUMEN_OK, { ruta, kpis: conKpis(datos) })

    expect(await screen.findByText(linea)).toBeTruthy()
  })

  it('si fallan los KPIs, el resto del dashboard sigue', async () => {
    let fallos = 1
    const peticiones = renderDashboard(RESUMEN_OK, {
      kpis: () => (fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : conKpis(kpis())),
    })
    const user = userEvent.setup()

    expect(
      await within(indicadores()).findByText('No pudimos cargar tus indicadores.'),
    ).toBeTruthy()
    expect(
      within(indicadores()).getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })).toBeTruthy()
    expect(screen.queryByText(/comparad[oa] con/)).toBeNull()
    expect(screen.queryByText(/^Datos de /)).toBeNull()

    await user.click(within(indicadores()).getByRole('button', { name: 'Reintentar' }))

    expect(await tarjetasKpi()).toHaveLength(4)
    expect(peticionesA(peticiones, URL_KPIS)).toHaveLength(2)
    expect(peticionesA(peticiones, URL_ESTUDIO)).toHaveLength(1)
  })

  it.each([
    {
      caso: 'mes',
      ruta: '/dashboard',
      datos: kpis(),
      texto:
        'Datos de este mes: 48 versiones verificadas, 30 respuestas de artistas, 64 comentarios y 20 sesiones. Actualizado a las 10:42.',
    },
    {
      caso: 'singular',
      ruta: '/dashboard',
      datos: kpis({
        footer: { ...PIE_MES, versions_verified: 1, responses: 1, comments: 1, sessions: 1 },
      }),
      texto:
        'Datos de este mes: 1 versión verificada, 1 respuesta de artista, 1 comentario y 1 sesión. Actualizado a las 10:42.',
    },
    {
      caso: 'cero',
      ruta: '/dashboard',
      datos: kpis({
        footer: { ...PIE_MES, versions_verified: 0, responses: 0, comments: 0, sessions: 0 },
      }),
      texto:
        'Datos de este mes: 0 versiones verificadas, 0 respuestas de artistas, 0 comentarios y 0 sesiones. Actualizado a las 10:42.',
    },
    {
      caso: 'semana',
      ruta: '/dashboard?period=week',
      datos: semana(),
      texto:
        'Datos de esta semana: 48 versiones verificadas, 30 respuestas de artistas, 64 comentarios y 20 sesiones. Actualizado a las 10:00.',
    },
  ])('el pie cuenta los datos del periodo y la hora ($caso)', async ({ ruta, datos, texto }) => {
    renderDashboard(RESUMEN_OK, { ruta, kpis: conKpis(datos) })

    expect(await screen.findByText(conTexto(texto))).toBeTruthy()
  })
})

describe('TS-106 · página', () => {
  async function seccionEntregas() {
    return screen.findByRole('region', { name: 'Entregas' })
  }

  it('«Entregas» va entre «Para hoy» y el resto', async () => {
    const peticiones = renderDashboard(RESUMEN_OK)
    const user = userEvent.setup()
    const entregas = await seccionEntregas()
    const calidad = await region('Revisiones y calidad del audio')

    const sigue = Node.DOCUMENT_POSITION_FOLLOWING
    const paraHoy = await region('Para hoy')
    expect(indicadores().compareDocumentPosition(paraHoy) & sigue).toBeTruthy()
    expect(paraHoy.compareDocumentPosition(entregas) & sigue).toBeTruthy()
    expect(entregas.compareDocumentPosition(calidad) & sigue).toBeTruthy()

    // Las entregas no dependen del periodo: cambiarlo no las vuelve a pedir.
    await user.click(opcion('Esta semana'))
    await waitFor(() => expect(peticionesA(peticiones, URL_KPIS)).toHaveLength(2))
    expect(peticionesA(peticiones, URL_ENTREGAS)).toHaveLength(1)
  })

  it('si fallan las entregas, el resto sigue', async () => {
    renderDashboard(RESUMEN_OK, { entregas: problema(500, 'INTERNAL_ERROR') })

    expect(
      await within(await seccionEntregas()).findByText('No pudimos cargar tus entregas.'),
    ).toBeTruthy()
    expect(await tarjetasKpi()).toHaveLength(4)
    expect(await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })).toBeTruthy()
  })

  it('si fallan los KPIs, las entregas siguen', async () => {
    renderDashboard(RESUMEN_OK, { kpis: problema(500, 'INTERNAL_ERROR') })

    expect(
      await within(indicadores()).findByText('No pudimos cargar tus indicadores.'),
    ).toBeTruthy()
    expect(
      await within(await seccionEntregas()).findByRole('group', { name: 'Filtrar por plazo' }),
    ).toBeTruthy()
  })
})

describe('TS-107 · página', () => {
  const FALLO = problema(500, 'INTERNAL_ERROR')

  it('las secciones van en su orden', async () => {
    renderDashboard(RESUMEN_OK)
    await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })

    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
    // Las tarjetas de los KPIs también son regiones, pero toman el nombre de su título.
    const secciones = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(secciones.filter((nombre) => nombre !== null)).toEqual([
      'Indicadores',
      'Resumen',
      'Para hoy',
      'Entregas',
      'Sesiones',
      'Revisiones y calidad del audio',
      'Qué produces',
      'Estudio',
      TODAS,
    ])
  })

  it('el periodo de la URL llega a las secciones', async () => {
    const peticiones = renderDashboard(RESUMEN_OK, { ruta: '/dashboard?period=week' })

    expect(
      await screen.findByRole('heading', { name: '¿A quién se espera? · esta semana' }),
    ).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: '¿Confirman que vienen? · esta semana' }),
    ).toBeTruthy()
    for (const nombre of [
      'Versiones que enviaste',
      'Revisión técnica del audio',
      'Problemas más comunes',
    ]) {
      expect(await screen.findByRole('heading', { name: `${nombre} · esta semana` })).toBeTruthy()
    }
    for (const url of [URL_HOY, URL_SESIONES, URL_CALIDAD]) {
      expect(peticionesA(peticiones, url).map((p) => p.params)).toEqual([{ period: 'week' }])
    }
  })

  it('cambiar el periodo no borra la lista', async () => {
    const retenida = retener()
    const pending = muchos(10)
    renderDashboard(RESUMEN_OK, {
      hoy: (peticion) =>
        periodoDe(peticion) === 'week'
          ? retenida.responder()
          : { status: 200, data: { data: hoy({ pending }) } },
    })
    const user = userEvent.setup()
    const seccion = await region('Para hoy')
    await user.click(await within(seccion).findByRole('button', { name: 'Ver todos (10)' }))

    await user.click(opcion('Esta semana'))

    await waitFor(() => expect(seccion.getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion).getAllByRole('listitem')).toHaveLength(10)
    // La cifra que se ve aún es la del mes, y la etiqueta lo dice.
    expect(
      within(seccion).getByRole('heading', { name: '¿A quién se espera? · este mes' }),
    ).toBeTruthy()

    retenida.soltar({ status: 200, data: { data: hoy({ pending }, 'week') } })

    expect(
      await within(seccion).findByRole('heading', { name: '¿A quién se espera? · esta semana' }),
    ).toBeTruthy()
    expect(within(seccion).getAllByRole('listitem')).toHaveLength(10)
    expect(seccion.getAttribute('aria-busy')).toBeNull()
  })

  it('cambiar el periodo no borra la agenda', async () => {
    const retenida = retener()
    renderDashboard(RESUMEN_OK, {
      sesiones: (peticion) =>
        periodoDe(peticion) === 'week'
          ? retenida.responder()
          : { status: 200, data: { data: sesionesHoy() } },
    })
    const user = userEvent.setup()
    const seccion = await region('Sesiones')
    await within(seccion).findByRole('heading', { name: 'Hoy · lunes 14' })

    await user.click(opcion('Esta semana'))

    await waitFor(() => expect(seccion.getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion).getAllByRole('listitem')).toHaveLength(3)
    expect(
      within(seccion).getByRole('heading', { name: '¿Confirman que vienen? · este mes' }),
    ).toBeTruthy()

    retenida.soltar({ status: 200, data: { data: sesionesHoy({}, 'week') } })

    expect(
      await within(seccion).findByRole('heading', { name: '¿Confirman que vienen? · esta semana' }),
    ).toBeTruthy()
  })

  it('al volver a la página se piden otra vez', async () => {
    let resuelto = false
    const peticiones = simularDashboard({
      resumen: RESUMEN_OK,
      kpis: () => conKpis(kpis({}, { artist_response_time: { value: resuelto ? 14 : 31.4 } })),
      entregas: () => ({
        status: 200,
        data: { data: entregas(resuelto ? { undated: [] } : {}) },
      }),
      hoy: () => ({
        status: 200,
        data: { data: hoy({ pending: resuelto ? [] : [SOLICITUD_HOY] }) },
      }),
    })
    // La caché del proyecto: 30 s (lib/queryClient.ts).
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    const pagina = (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )
    const visita = render(pagina)
    await screen.findByRole('heading', { name: 'Por hacer · 1' })
    await screen.findByRole('heading', { name: 'Hoy · lunes 14' })
    await screen.findByText(/sin fecha de entrega/)
    await screen.findByText('31,4 h')
    await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })

    visita.unmount()
    resuelto = true
    render(pagina)

    expect(await screen.findByRole('heading', { name: 'Por hacer · 0' })).toBeTruthy()
    await waitFor(() => expect(peticionesA(peticiones, URL_SESIONES)).toHaveLength(2))
    expect(peticionesA(peticiones, URL_HOY)).toHaveLength(2)
    expect(await screen.findByText('14 h')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(/sin fecha de entrega/)).toBeNull())
    // Cabecera, sección y pie siguen compartiendo una sola petición por visita.
    expect(peticionesA(peticiones, URL_KPIS)).toHaveLength(2)
    expect(peticionesA(peticiones, URL_ENTREGAS)).toHaveLength(2)
    expect(peticionesA(peticiones, URL_ESTUDIO)).toHaveLength(1)
  })

  it.each([
    { nombre: 'Para hoy', url: URL_HOY, titulo: 'Por hacer · 7' },
    { nombre: 'Sesiones', url: URL_SESIONES, titulo: 'Hoy · lunes 14' },
  ] as const)(
    'si falla la actualización, los datos siguen ($nombre)',
    async ({ nombre, url, titulo }) => {
      let falla = false
      const peticiones = simularDashboard({
        resumen: RESUMEN_OK,
        hoy: () => (falla ? FALLO : { status: 200, data: { data: hoy() } }),
        sesiones: () => (falla ? FALLO : { status: 200, data: { data: sesionesHoy() } }),
      })
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const pagina = (
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/dashboard']}>
            <DashboardPage />
          </MemoryRouter>
        </QueryClientProvider>
      )
      const visita = render(pagina)
      await screen.findByRole('heading', { name: titulo })

      visita.unmount()
      falla = true
      render(pagina)
      await waitFor(() => expect(peticionesA(peticiones, url)).toHaveLength(2))
      await waitFor(() => expect(queryClient.isFetching()).toBe(0))

      const seccion = await region(nombre)
      expect(within(seccion).queryByText(/No pudimos cargar/)).toBeNull()
      expect(within(seccion).getByRole('heading', { name: titulo })).toBeTruthy()
    },
  )

  it('si falla la actualización de los KPIs y de Entregas, los datos siguen', async () => {
    let falla = false
    const peticiones = simularDashboard({
      resumen: RESUMEN_OK,
      kpis: () => (falla ? FALLO : conKpis(kpis())),
      entregas: () => (falla ? FALLO : { status: 200, data: { data: entregas() } }),
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const pagina = (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )
    const visita = render(pagina)
    expect(await tarjetasKpi()).toHaveLength(4)
    await screen.findByRole('group', { name: 'Filtrar por plazo' })

    visita.unmount()
    falla = true
    render(pagina)
    await waitFor(() => expect(peticionesA(peticiones, URL_KPIS)).toHaveLength(2))
    await waitFor(() => expect(peticionesA(peticiones, URL_ENTREGAS)).toHaveLength(2))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    // TanStack Query avisa a los componentes en el siguiente turno.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(screen.queryByText(/No pudimos cargar/)).toBeNull()
    expect(within(indicadores()).getAllByRole('heading', { level: 3 })).toHaveLength(4)
    expect(screen.getByRole('region', { name: 'Resumen' })).toBeTruthy()
    expect(
      screen.getByText('Diciembre, del 1 al 14 · comparado con noviembre completo'),
    ).toBeTruthy()
    expect(screen.getByText(/^Datos de /)).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Filtrar por plazo' })).toBeTruthy()
    expect(screen.getByText('Todas · 6')).toBeTruthy()
  })

  it('si falla «Para hoy», las demás siguen', async () => {
    renderDashboard(RESUMEN_OK, { hoy: FALLO })

    expect(
      await within(await region('Para hoy')).findByText('No pudimos cargar tus pendientes.'),
    ).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Hoy · lunes 14' })).toBeTruthy()
    expect(
      await within(await region('Entregas')).findByRole('group', { name: 'Filtrar por plazo' }),
    ).toBeTruthy()
  })

  it('si falla «Sesiones», las demás siguen', async () => {
    renderDashboard(RESUMEN_OK, { sesiones: FALLO })

    expect(
      await within(await region('Sesiones')).findByText('No pudimos cargar tus sesiones.'),
    ).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: 'Versiones que enviaste · este mes' }),
    ).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Por hacer · 7' })).toBeTruthy()
    expect(
      await within(await region('Entregas')).findByRole('group', { name: 'Filtrar por plazo' }),
    ).toBeTruthy()
  })
  it('si falla «Revisiones y calidad del audio», las demás siguen', async () => {
    renderDashboard(RESUMEN_OK, { calidad: FALLO })

    expect(
      await within(await region('Revisiones y calidad del audio')).findByText(
        'No pudimos cargar tus revisiones.',
      ),
    ).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Hoy · lunes 14' })).toBeTruthy()
  })
})

describe('TS-109 · página', () => {
  const FALLO = problema(500, 'INTERNAL_ERROR')
  // La caché del proyecto: 30 s (lib/queryClient.ts).
  const clienteConCache = () =>
    new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })

  const pagina = (queryClient: QueryClient) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  )

  it('cambiar el periodo no vuelve a pedir lo que no depende de él', async () => {
    const peticiones = renderDashboard(RESUMEN_OK)
    const user = userEvent.setup()
    await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })

    await user.click(opcion('Esta semana'))
    await screen.findByRole('heading', { name: 'Versiones que enviaste · esta semana' })

    for (const url of [URL_FORMATOS, URL_ESTUDIO]) {
      expect(peticionesA(peticiones, url)).toEqual([{ method: 'GET', url, body: undefined }])
    }
  })

  it('«Todas las producciones» pide sus datos al abrirse', async () => {
    const peticiones = simularDashboard({ resumen: RESUMEN_OK })
    render(pagina(clienteConCache()))
    const user = userEvent.setup()
    const seccion = await region(TODAS)
    await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })

    expect(botonTodas().getAttribute('aria-expanded')).toBe('false')
    expect(seccion.getAttribute('aria-busy')).toBeNull()
    expect(within(seccion).getByRole('heading', { level: 2 }).contains(botonTodas())).toBe(true)
    expect(
      document.getElementById(botonTodas().getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('Entregas, avance y revisiones de cada una.')
    expect(within(seccion).queryByRole('table')).toBeNull()
    expect(peticionesA(peticiones, URL_DASHBOARD)).toHaveLength(0)

    await user.click(botonTodas())

    const tabla = await within(seccion).findByRole('table', { name: 'Producciones' })
    expect(botonTodas().getAttribute('aria-expanded')).toBe('true')
    const contenido = document.getElementById(botonTodas().getAttribute('aria-controls') ?? '')
    expect(contenido?.contains(tabla)).toBe(true)
    expect(peticionesA(peticiones, URL_DASHBOARD)).toEqual([
      { method: 'GET', url: URL_DASHBOARD, body: undefined },
    ])

    await user.click(botonTodas())

    expect(botonTodas().getAttribute('aria-expanded')).toBe('false')
    expect(within(seccion).queryByRole('table', { hidden: true })).toBeNull()

    await user.click(botonTodas())

    expect(await within(seccion).findByRole('table', { name: 'Producciones' })).toBeTruthy()
    expect(peticionesA(peticiones, URL_DASHBOARD)).toHaveLength(1)
  })

  it('al abrirla, carga y falla por su cuenta', async () => {
    const retenida = retener()
    let primera = true
    simularDashboard({
      resumen: () => {
        if (!primera) return RESUMEN_OK
        primera = false
        return retenida.responder()
      },
    })
    render(pagina(new QueryClient({ defaultOptions: { queries: { retry: false } } })))
    const user = userEvent.setup()
    const seccion = await abrirTodas()

    await waitFor(() => expect(seccion.getAttribute('aria-busy')).toBe('true'))

    retenida.soltar(FALLO)

    expect(await within(seccion).findByText('No pudimos cargar tus producciones.')).toBeTruthy()
    expect(seccion.getAttribute('aria-busy')).toBeNull()
    expect(await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })).toBeTruthy()
    expect(await tarjetasKpi()).toHaveLength(4)

    await user.click(within(seccion).getByRole('button', { name: 'Reintentar' }))

    expect(await within(seccion).findByRole('table', { name: 'Producciones' })).toBeTruthy()
  })

  it('si falla al actualizarse, la tabla abierta sigue a la vista', async () => {
    let falla = false
    const peticiones = simularDashboard({ resumen: () => (falla ? FALLO : RESUMEN_OK) })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(pagina(queryClient))
    const seccion = await abrirTodas()
    await within(seccion).findByRole('table', { name: 'Producciones' })

    falla = true
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['dashboard', 'process'] })
      // TanStack Query avisa a los componentes en el siguiente turno.
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(peticionesA(peticiones, URL_DASHBOARD)).toHaveLength(2)
    expect(queryClient.getQueryState(['dashboard', 'process'])?.status).toBe('error')
    expect(within(seccion).queryByText('No pudimos cargar tus producciones.')).toBeNull()
    expect(within(seccion).getByRole('table', { name: 'Producciones' })).toBeTruthy()
  })

  it.each([
    {
      falla: 'formatos',
      seccion: 'Qué produces',
      error: 'No pudimos cargar lo que produces.',
      sigue: 'Espacio usado',
    },
    {
      falla: 'estudio',
      seccion: 'Estudio',
      error: 'No pudimos cargar el estado de tu estudio.',
      sigue: 'Terminadas por formato',
    },
  ])('si falla «$seccion», las demás siguen', async ({ falla, seccion, error, sigue }) => {
    renderDashboard(RESUMEN_OK, { [falla]: FALLO })

    expect(await within(await region(seccion)).findByText(error)).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: sigue })).toBeTruthy()
  })

  it('si falla la actualización, los datos siguen en las dos', async () => {
    let falla = false
    const peticiones = simularDashboard({
      formatos: () => (falla ? FALLO : { status: 200, data: { data: formatos() } }),
      estudio: () => (falla ? FALLO : { status: 200, data: { data: estudio() } }),
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const visita = render(pagina(queryClient))
    await screen.findByRole('heading', { level: 3, name: 'Espacio usado' })
    await screen.findByRole('heading', { level: 3, name: 'Terminadas por formato' })

    visita.unmount()
    falla = true
    render(pagina(queryClient))
    await waitFor(() => expect(peticionesA(peticiones, URL_ESTUDIO)).toHaveLength(2))
    await waitFor(() => expect(peticionesA(peticiones, URL_FORMATOS)).toHaveLength(2))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))

    expect(screen.queryByText(/No pudimos cargar/)).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Espacio usado' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Terminadas por formato' })).toBeTruthy()
  })
})
