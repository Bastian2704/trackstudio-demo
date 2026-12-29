import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardDeliveries, Delivery } from '@/routes/dashboard/dashboardApi'
import DeliveriesSection from '@/routes/dashboard/DeliveriesSection'
import { problema, restaurarApi } from '@/test/api'
import { entrega, entregas, PRODUCCIONES, SIN_PROYECCION, URL_ENTREGAS } from '@/test/entregas'
import { retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-106 — ts-dash2.07, spec frontend TS-106 §4 tests 1 a 9: contadores,
 * filtro, lista y estados de la sección «Entregas».
 *
 * Contrato de GET /api/v1/dashboard/deliveries: spec backend TS-106 §3.4.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

function con(datos: DashboardDeliveries) {
  return { status: 200, data: { data: datos } }
}

function Ubicacion() {
  return <p data-testid="ubicacion">{useLocation().pathname}</p>
}

function renderEntregas(respuesta: Responder = con(entregas())) {
  const peticiones = simularDashboard({ entregas: respuesta })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <DeliveriesSection />
        <Ubicacion />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

function seccion() {
  return screen.getByRole('region', { name: 'Entregas' })
}

async function contadores() {
  const grupo = await screen.findByRole('group', { name: 'Filtrar por plazo' })
  return within(grupo).getAllByRole('button')
}

function contador(nombre: string) {
  return within(screen.getByRole('group', { name: 'Filtrar por plazo' })).getByRole('button', {
    name: nombre,
  })
}

async function pulsados() {
  return (await contadores())
    .filter((boton) => boton.getAttribute('aria-pressed') === 'true')
    .map((boton) => normalizar(boton.textContent))
}

function filas() {
  return within(within(seccion()).getByRole('list')).getAllByRole('listitem')
}

/** Los nombres de las filas, en su orden, leídos de sus enlaces. */
function nombres() {
  return filas().map((fila) => within(fila).getByRole('link').getAttribute('aria-label'))
}

function titulo() {
  return normalizar(within(seccion()).getByRole('status').textContent)
}

const abrir = (nombre: string) => `Abrir «${nombre}»`

describe('TS-106 · DeliveriesSection', () => {
  it('muestra los contadores y la lista en el orden del servidor', async () => {
    const peticiones = renderEntregas()

    expect((await contadores()).map((boton) => normalizar(boton.textContent))).toEqual([
      '1 Vencidas',
      '2 Vencen en 2 días',
      '1 Vencen en 3 a 7 días',
      '2 Más adelante',
    ])
    // El nombre accesible también separa la cifra del texto.
    expect(contador('2 Vencen en 2 días')).toBeTruthy()
    expect(await pulsados()).toEqual([])

    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Entregas' })).toBeTruthy()
    expect(
      within(seccion()).getByText(
        'Qué vence y si llegas, al ritmo al que se aprueban las canciones.',
      ),
    ).toBeTruthy()
    expect(titulo()).toBe('Todas · 6')
    expect(nombres()).toEqual(['Raíces', 'Neón', 'Marea alta', 'Ecos del Puerto', 'Luz'].map(abrir))
    expect(peticiones).toEqual([{ method: 'GET', url: URL_ENTREGAS, body: undefined }])
  })

  it('los contadores salen del servidor, no de contar la lista', async () => {
    renderEntregas(con(entregas({ counts: { overdue: 9, two_days: 2, this_week: 1, later: 2 } })))

    expect(normalizar((await contadores())[0].textContent)).toBe('9 Vencidas')
  })

  it.each([
    [
      'Raíces',
      'Ana Vega',
      '7 de 9 aprobadas',
      'Venció el 12 dic',
      'A este ritmo, 28 dic',
      'Vencida',
    ],
    [
      'Neón',
      'Los Pumas',
      '3 de 5 aprobadas',
      'Vence el 16 dic',
      'A este ritmo, 28 dic',
      'No llega',
    ],
    [
      'Marea alta',
      'Luna Rivera',
      '6 de 7 aprobadas',
      'Vence el 21 dic',
      'A este ritmo, 21 dic',
      'Justo',
    ],
    [
      'Ecos del Puerto',
      'Mateo Salas',
      '4 de 6 aprobadas',
      'Vence el 15 ene',
      'A este ritmo, 28 dic',
      'A tiempo',
    ],
    [
      'Luz',
      'Dúo Sal',
      '0 de 1 aprobada',
      'Vence el 15 dic',
      'Aún no se puede calcular',
      'Sin datos',
    ],
  ])(
    'pinta cada fila con su avance, sus fechas y su estado (%s)',
    async (nombre, artista, avance, vence, ritmo, estado) => {
      renderEntregas()
      await contadores()

      const fila = within(filas()[PRODUCCIONES.findIndex((p) => p.name === nombre)])
      for (const texto of [`«${nombre}»`, artista, avance, vence, ritmo, estado]) {
        expect(fila.getByText(texto)).toBeTruthy()
      }
    },
  )

  it.each<{ caso: string; produccion: Delivery; textos: string[]; generado?: string }>([
    {
      caso: 'sin canciones',
      produccion: entrega({
        state: 'insufficient_data',
        songs_total: 0,
        songs_approved: 0,
        songs_pending: 0,
        forecast: { days_elapsed: null, ...SIN_PROYECCION },
      }),
      textos: ['Sin canciones', 'Aún no se puede calcular'],
    },
    {
      caso: 'vence a 183 días',
      produccion: entrega({ due_date: '2027-06-15', bucket: 'later' }),
      textos: ['Vence el 15 jun'],
    },
    {
      caso: 'vence a 184 días',
      produccion: entrega({ due_date: '2027-06-16', bucket: 'later' }),
      textos: ['Vence el 16 jun 2027'],
    },
    {
      caso: 'venció hace 183 días',
      produccion: entrega({ due_date: '2026-06-14', bucket: 'overdue', state: 'overdue' }),
      textos: ['Venció el 14 jun'],
    },
    {
      caso: 'venció hace un año',
      produccion: entrega({ due_date: '2025-12-12', bucket: 'overdue', state: 'overdue' }),
      textos: ['Venció el 12 dic 2025'],
    },
    {
      caso: 'el fin estimado queda lejos',
      produccion: entrega({ forecast: { estimated_finish: '2027-08-02' } }),
      textos: ['A este ritmo, 2 ago 2027'],
    },
    {
      // Ya es día 15 en UTC, pero 14 en Guayaquil.
      caso: 'hoy es el día de Guayaquil',
      produccion: entrega({ due_date: '2026-06-14', bucket: 'overdue', state: 'overdue' }),
      textos: ['Venció el 14 jun'],
      generado: '2026-12-15T03:00:00+00:00',
    },
  ])('resuelve los casos sueltos de la fila ($caso)', async ({ produccion, textos, generado }) => {
    const datos = entregas({ productions: [produccion] })
    renderEntregas(con({ ...datos, generated_at: generado ?? datos.generated_at }))
    await contadores()

    for (const texto of textos) expect(within(filas()[0]).getByText(texto)).toBeTruthy()
  })

  it('un contador filtra la lista y se quita al pulsarlo otra vez', async () => {
    const peticiones = renderEntregas()
    const user = userEvent.setup()
    await contadores()

    await user.click(contador('2 Vencen en 2 días'))

    expect(await pulsados()).toEqual(['2 Vencen en 2 días'])
    expect(titulo()).toBe('Vencen en 2 días · 2')
    expect(nombres()).toEqual([abrir('Neón'), abrir('Luz')])

    await user.click(contador('1 Vencidas'))

    expect(await pulsados()).toEqual(['1 Vencidas'])
    expect(titulo()).toBe('Vencidas · 1')
    expect(nombres()).toEqual([abrir('Raíces')])

    await user.click(contador('1 Vencidas'))

    expect(await pulsados()).toEqual([])
    expect(titulo()).toBe('Todas · 6')
    expect(peticiones).toHaveLength(1)
  })

  it('«Quitar filtro» vuelve a la lista y deja el foco en el contador', async () => {
    renderEntregas()
    const user = userEvent.setup()
    await contadores()
    expect(screen.queryByRole('button', { name: 'Quitar filtro' })).toBeNull()

    await user.click(contador('2 Más adelante'))
    await user.click(screen.getByRole('button', { name: 'Quitar filtro' }))

    expect(titulo()).toBe('Todas · 6')
    expect(await pulsados()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Quitar filtro' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(contador('2 Más adelante')))
  })

  it('un plazo sin producciones lo dice', async () => {
    renderEntregas(
      con(
        entregas({
          counts: { overdue: 1, two_days: 2, this_week: 1, later: 0 },
          productions: PRODUCCIONES.filter((p) => p.bucket !== 'later'),
        }),
      ),
    )
    const user = userEvent.setup()
    await contadores()

    await user.click(contador('0 Más adelante'))

    expect(titulo()).toBe('Más adelante · 0')
    expect(within(seccion()).getByText('Ninguna producción en este plazo.')).toBeTruthy()
    expect(within(seccion()).queryByText('No tienes entregas pendientes.')).toBeNull()
    expect(within(seccion()).queryByRole('listitem')).toBeNull()
  })

  it('muestra 5 y «Ver todas»', async () => {
    renderEntregas()
    const user = userEvent.setup()
    await contadores()

    const boton = screen.getByRole('button', { name: 'Ver todas' })
    expect(filas()).toHaveLength(5)
    expect(within(seccion()).getByText('y 1 más')).toBeTruthy()
    expect(boton.getAttribute('aria-expanded')).toBe('false')

    await user.click(boton)

    expect(nombres()).toHaveLength(6)
    expect(nombres()[5]).toBe(abrir('Cartas al mar'))
    const menos = screen.getByRole('button', { name: 'Ver menos' })
    expect(menos.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(menos)
    expect(within(seccion()).queryByText('y 1 más')).toBeNull()

    // El límite va después del filtro, y cambiar de filtro pliega la lista.
    await user.click(contador('2 Más adelante'))
    expect(nombres()).toEqual([abrir('Ecos del Puerto'), abrir('Cartas al mar')])
    expect(screen.queryByRole('button', { name: /^Ver (todas|menos)$/ })).toBeNull()

    await user.click(contador('2 Más adelante'))
    expect(filas()).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Ver todas' })).toBeTruthy()
  })

  it('con 5 justas no ofrece «Ver todas»', async () => {
    renderEntregas(con(entregas({ productions: PRODUCCIONES.slice(0, 5) })))
    await contadores()

    expect(filas()).toHaveLength(5)
    expect(screen.queryByRole('button', { name: 'Ver todas' })).toBeNull()
    expect(within(seccion()).queryByText(/^y \d+ más$/)).toBeNull()
  })

  it('cada fila abre su producción y el ⓘ no está dentro del enlace', async () => {
    renderEntregas()
    const user = userEvent.setup()
    await contadores()

    const info = screen.getByRole('button', { name: 'Cómo sale la fecha de «Neón»' })
    expect(info.closest('a')).toBeNull()
    await user.click(info)
    await screen.findByRole('dialog', { name: '«Neón»' })
    expect(screen.getByTestId('ubicacion').textContent).toBe('/dashboard')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('link', { name: abrir('Neón') }))
    expect(screen.getByTestId('ubicacion').textContent).toBe('/producciones/prod-n/editar')
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderEntregas(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Entregas' })).toBeTruthy()
    expect(within(seccion()).queryByRole('button')).toBeNull()

    retenida.soltar(con(entregas()))

    expect(await contadores()).toHaveLength(4)
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderEntregas(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(entregas()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar tus entregas.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Entregas' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await contadores()).toHaveLength(4)
    expect(peticiones).toHaveLength(2)
  })

  it('sin entregas dice qué hacer y sigue nombrando las que no tienen fecha', async () => {
    renderEntregas(
      con(
        entregas({
          counts: { overdue: 0, two_days: 0, this_week: 0, later: 0 },
          productions: [],
        }),
      ),
    )

    expect(await screen.findByText('No tienes entregas pendientes.')).toBeTruthy()
    expect(
      screen.getByText('Ponle fecha de entrega a una producción y aquí verás si llegas a tiempo.'),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a Producciones' }).getAttribute('href')).toBe(
      '/producciones',
    )
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Entregas' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Filtrar por plazo' })).toBeNull()
    expect(screen.getByText('1 producción sin fecha de entrega: «Demo acústica».')).toBeTruthy()
  })

  it('nombra todas las que no tienen fecha, también con filtro', async () => {
    const undated = ['Demo acústica', 'Brisa', 'Cantos'].map((name) => ({ id: name, name }))
    renderEntregas(con(entregas({ undated })))
    const user = userEvent.setup()
    await contadores()
    const linea = '3 producciones sin fecha de entrega: «Demo acústica», «Brisa» y «Cantos».'

    expect(screen.getByText(linea)).toBeTruthy()
    await user.click(contador('1 Vencidas'))
    expect(screen.getByText(linea)).toBeTruthy()
  })

  it('si todas tienen fecha no pinta esa línea', async () => {
    renderEntregas(con(entregas({ undated: [] })))
    await contadores()

    expect(screen.queryByText(/sin fecha de entrega/)).toBeNull()
  })
})
