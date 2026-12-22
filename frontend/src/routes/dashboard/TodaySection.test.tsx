import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardToday, PendingTask, PeriodType } from '@/routes/dashboard/dashboardApi'
import TodaySection from '@/routes/dashboard/TodaySection'
import { problema, restaurarApi } from '@/test/api'
import {
  CAMBIOS,
  hoy,
  INVITACION,
  muchos,
  NO_LLEGA,
  SIN_RESPUESTA,
  SOLICITUD_HOY,
  SOLICITUD_JUEVES,
  URL_HOY,
  VENCIDA,
} from '@/test/hoy'
import { retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-107 — ts-dash3.07, spec frontend TS-107 §4 tests 1 a 7: pendientes,
 * esperas y estados de la sección «Para hoy».
 *
 * Contrato de GET /api/v1/dashboard/today: spec backend TS-107 §3.5.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

function con(datos: DashboardToday) {
  return { status: 200, data: { data: datos } }
}

function renderHoy(respuesta: Responder = con(hoy()), periodo: PeriodType = 'month') {
  const peticiones = simularDashboard({ hoy: respuesta })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <TodaySection period={periodo} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

function seccion() {
  return screen.getByRole('region', { name: 'Para hoy' })
}

async function titulo(texto: string) {
  return screen.findByRole('heading', { level: 3, name: texto })
}

function filas() {
  return within(within(seccion()).getByRole('list')).getAllByRole('listitem')
}

function textos() {
  return filas().map((fila) => normalizar(within(fila).getByRole('link').textContent))
}

/** Cada espera con su etiqueta: «Al artista: 31,4 h de media · 62 %». */
function esperas() {
  return Array.from(
    seccion().querySelectorAll('dt'),
    (dt) =>
      `${normalizar(dt.textContent)}: ${normalizar(dt.nextElementSibling?.textContent ?? '')}`,
  )
}

function anchos() {
  return within(seccion())
    .queryAllByTestId('barra-espera')
    .map((barra) => (barra.firstElementChild as HTMLElement).style.width)
}

describe('TS-107 · TodaySection', () => {
  it.each<{ caso: string; pendiente: PendingTask; texto: string; destino: string }>([
    {
      caso: 'vencida',
      pendiente: VENCIDA,
      texto: 'Producción «Raíces» venció el 12 dic Ana Vega · le faltan 2 canciones Abrir',
      destino: '/producciones/prod-r/editar',
    },
    {
      caso: 'no llega',
      pendiente: NO_LLEGA,
      texto:
        'Producción «Neón» no llega a su fecha Los Pumas · vence el 16 dic; a este ritmo, 28 dic Abrir',
      destino: '/producciones/prod-n/editar',
    },
    {
      caso: 'sin respuesta',
      pendiente: SIN_RESPUESTA,
      texto:
        'Canción «Mar adentro» v2 lleva 4 días sin respuesta Luna Rivera · Producción «Marea alta» Abrir',
      destino: '/canciones/song-m/editar',
    },
    {
      caso: 'cambios pedidos',
      pendiente: CAMBIOS,
      texto:
        'Cambios pedidos en la canción «Faro» v3 Los Pumas · Producción «Neón» · hace 2 días Subir',
      destino: '/canciones/song-f/editar',
    },
    {
      caso: 'solicitud',
      pendiente: SOLICITUD_JUEVES,
      texto: 'Solicitud de sesión: jue 17 dic, 15:00–18:00 Los Pumas · Producción «Neón» Responder',
      destino: '/sesiones?vista=dia&fecha=2026-12-17',
    },
    {
      caso: 'invitación',
      pendiente: INVITACION,
      texto: 'Venció la invitación de Marco Ríos Producción «Primera toma» · hace 3 días Abrir',
      destino: '/producciones/prod-t/editar',
    },
  ])(
    'pinta cada pendiente con su texto, su acción y su destino ($caso)',
    async ({ pendiente, texto, destino }) => {
      renderHoy(con(hoy({ pending: [pendiente] })))
      await titulo('Por hacer · 1')

      expect(textos()).toEqual([texto])
      expect(within(filas()[0]).getByRole('link', { name: texto }).getAttribute('href')).toBe(
        destino,
      )
    },
  )

  it.each<{ caso: string; pendiente: PendingTask; texto: string; destino?: string }>([
    {
      caso: 'falta una',
      pendiente: { ...VENCIDA, songs_pending: 1 },
      texto: 'Producción «Raíces» venció el 12 dic Ana Vega · le falta 1 canción Abrir',
    },
    {
      caso: 'sin canciones',
      pendiente: { ...VENCIDA, estimated_finish: null, songs_total: 0, songs_pending: 0 },
      texto: 'Producción «Raíces» venció el 12 dic Ana Vega · aún no tiene canciones Abrir',
    },
    {
      caso: 'fecha a 184 días',
      pendiente: { ...NO_LLEGA, due_date: '2027-06-16', estimated_finish: '2027-06-28' },
      texto:
        'Producción «Neón» no llega a su fecha Los Pumas · vence el 16 jun 2027; a este ritmo, 28 jun 2027 Abrir',
    },
    {
      caso: 'hace un día',
      pendiente: { ...CAMBIOS, decided_at: '2026-12-13T15:00:00+00:00' },
      texto:
        'Cambios pedidos en la canción «Faro» v3 Los Pumas · Producción «Neón» · hace 1 día Subir',
    },
    {
      // Las 23:30 del domingo 13 en Ecuador; hace 11 horas y ya lunes en UTC.
      caso: 'ayer por la noche',
      pendiente: { ...CAMBIOS, decided_at: '2026-12-14T04:30:00+00:00' },
      texto:
        'Cambios pedidos en la canción «Faro» v3 Los Pumas · Producción «Neón» · hace 1 día Subir',
    },
    {
      caso: 'cambios de hoy',
      pendiente: { ...CAMBIOS, decided_at: '2026-12-14T14:00:00+00:00' },
      texto: 'Cambios pedidos en la canción «Faro» v3 Los Pumas · Producción «Neón» · hoy Subir',
    },
    {
      caso: 'invitación vencida hoy',
      pendiente: { ...INVITACION, expired_at: '2026-12-14T14:00:00+00:00' },
      texto: 'Venció la invitación de Marco Ríos Producción «Primera toma» · hoy Abrir',
    },
    {
      caso: 'solicitud para esta noche',
      pendiente: {
        ...SOLICITUD_HOY,
        session: {
          id: 'ses-x',
          starts_at: '2026-12-15T04:30:00+00:00',
          ends_at: '2026-12-15T06:30:00+00:00',
        },
      },
      texto: 'Solicitud de sesión: hoy, 23:30–01:30 Dúo Sal · Producción «Luz» Responder',
      destino: '/sesiones?vista=dia&fecha=2026-12-14',
    },
  ])(
    'resuelve los casos sueltos de un pendiente ($caso)',
    async ({ pendiente, texto, destino }) => {
      renderHoy(con(hoy({ pending: [pendiente] })))
      await titulo('Por hacer · 1')

      expect(textos()).toEqual([texto])
      if (destino) {
        expect(within(filas()[0]).getByRole('link').getAttribute('href')).toBe(destino)
      }
    },
  )

  it('respeta el orden del servidor y cuenta todos', async () => {
    const pending = [
      INVITACION,
      SOLICITUD_JUEVES,
      SOLICITUD_HOY,
      CAMBIOS,
      SIN_RESPUESTA,
      NO_LLEGA,
      VENCIDA,
    ]
    const peticiones = renderHoy(con(hoy({ pending })))
    await titulo('Por hacer · 7')

    expect(textos().map((texto) => texto.split(' ').slice(0, 5).join(' '))).toEqual([
      'Venció la invitación de Marco',
      'Solicitud de sesión: jue 17',
      'Solicitud de sesión: hoy, 19:00–21:00',
      'Cambios pedidos en la canción',
      'Canción «Mar adentro» v2 lleva',
      'Producción «Neón» no llega a',
      'Producción «Raíces» venció el 12',
    ])
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Para hoy' })).toBeTruthy()
    expect(within(seccion()).getByText('Lo que tienes pendiente y a quién se espera.')).toBeTruthy()
    expect(peticiones).toEqual([
      { method: 'GET', url: URL_HOY, body: undefined, params: { period: 'month' } },
    ])
  })

  it('muestra 8 y «Ver todos (N)»', async () => {
    renderHoy(con(hoy({ pending: muchos(10) })))
    const user = userEvent.setup()
    await titulo('Por hacer · 10')

    expect(filas()).toHaveLength(8)
    expect(within(seccion()).getByText('y 2 más')).toBeTruthy()
    const boton = screen.getByRole('button', { name: 'Ver todos (10)' })
    expect(boton.getAttribute('aria-expanded')).toBe('false')

    await user.click(boton)

    expect(filas()).toHaveLength(10)
    const menos = screen.getByRole('button', { name: 'Ver menos' })
    expect(menos.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(menos)
    expect(within(seccion()).queryByText('y 2 más')).toBeNull()

    await user.click(menos)
    expect(filas()).toHaveLength(8)
  })

  it('con 8 justos no ofrece «Ver todos»', async () => {
    renderHoy(con(hoy({ pending: muchos(8) })))
    await titulo('Por hacer · 8')

    expect(filas()).toHaveLength(8)
    expect(within(seccion()).queryByRole('button')).toBeNull()
    expect(within(seccion()).queryByText(/^y \d+ más$/)).toBeNull()
  })

  it.each<{
    caso: string
    periodo: PeriodType
    artista: [number | null, number | null]
    productor: [number | null, number | null]
    lineas: string[]
    barras: string[]
  }>([
    {
      caso: 'los dos',
      periodo: 'month',
      artista: [31.4, 62],
      productor: [19.2, 38],
      lineas: ['Al artista: 31,4 h de media · 62 %', 'A ti: 19,2 h de media · 38 %'],
      barras: ['62%', '38%'],
    },
    {
      caso: 'horas enteras',
      periodo: 'week',
      artista: [31, 50],
      productor: [31, 50],
      lineas: ['Al artista: 31 h de media · 50 %', 'A ti: 31 h de media · 50 %'],
      barras: ['50%', '50%'],
    },
    {
      caso: 'solo el artista',
      periodo: 'month',
      artista: [31.4, null],
      productor: [null, null],
      lineas: ['Al artista: 31,4 h de media', 'A ti: Sin esperas'],
      barras: [],
    },
    {
      caso: 'solo el productor',
      periodo: 'week',
      artista: [null, null],
      productor: [19.2, null],
      lineas: ['Al artista: Sin esperas', 'A ti: 19,2 h de media'],
      barras: [],
    },
    {
      // Medias de 0 h: hay dato, pero no hay con qué comparar.
      caso: 'los dos a cero',
      periodo: 'month',
      artista: [0, null],
      productor: [0, null],
      lineas: ['Al artista: 0 h de media', 'A ti: 0 h de media'],
      barras: [],
    },
  ])(
    'dice cuánto se espera a cada uno ($caso)',
    async ({ periodo, artista, productor, lineas, barras }) => {
      const waiting = {
        artist: { hours: artista[0], share: artista[1], inputs: artista[0] === null ? 0 : 3 },
        producer: {
          hours: productor[0],
          share: productor[1],
          inputs: productor[0] === null ? 0 : 3,
        },
      }
      renderHoy(con(hoy({ waiting }, periodo)), periodo)
      await titulo(`¿A quién se espera? · ${periodo === 'week' ? 'esta semana' : 'este mes'}`)

      expect(esperas()).toEqual(lineas)
      expect(anchos()).toEqual(barras)
      expect(
        within(seccion()).getByText('Tiempo medio que una canción pasa esperando a cada uno.'),
      ).toBeTruthy()
    },
  )

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderHoy(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Para hoy' })).toBeTruthy()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()

    retenida.soltar(con(hoy()))

    await titulo('Por hacer · 7')
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderHoy(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(hoy()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar tus pendientes.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Para hoy' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await titulo('Por hacer · 7')
    expect(peticiones).toHaveLength(2)
  })

  it.each<[PeriodType, string]>([
    ['month', 'este mes'],
    ['week', 'esta semana'],
  ])('vacía, cada bloque dice lo suyo (%s)', async (periodo, texto) => {
    const nada = { hours: null, inputs: 0, share: null }
    renderHoy(
      con(hoy({ pending: [], waiting: { artist: nada, producer: nada } }, periodo)),
      periodo,
    )
    await titulo('Por hacer · 0')

    expect(screen.getByText('No tienes nada pendiente.')).toBeTruthy()
    expect(screen.getByText('Cuando algo necesite tu atención, aparecerá aquí.')).toBeTruthy()
    expect(await titulo(`¿A quién se espera? · ${texto}`)).toBeTruthy()
    expect(screen.getByText(`Todavía no hay esperas que medir ${texto}.`)).toBeTruthy()
    expect(esperas()).toEqual([])
    expect(screen.queryByText('Lo que tienes pendiente y a quién se espera.')).toBeNull()
    expect(within(seccion()).queryByRole('list')).toBeNull()
  })

  it('sin pendientes, las esperas siguen a la vista', async () => {
    renderHoy(con(hoy({ pending: [] })))
    await titulo('Por hacer · 0')

    expect(screen.getByText('No tienes nada pendiente.')).toBeTruthy()
    expect(esperas()).toEqual([
      'Al artista: 31,4 h de media · 62 %',
      'A ti: 19,2 h de media · 38 %',
    ])
  })
})
