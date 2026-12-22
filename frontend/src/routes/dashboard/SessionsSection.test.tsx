import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardSessions, PeriodType, TodaySession } from '@/routes/dashboard/dashboardApi'
import SessionsSection from '@/routes/dashboard/SessionsSection'
import { problema, restaurarApi } from '@/test/api'
import { AGENDA, SESION, sesionesHoy, URL_SESIONES } from '@/test/hoy'
import { retener, simularDashboard, type Responder } from '@/test/kpis'

/*
 * TS-107 — ts-dash3.07, spec frontend TS-107 §4 tests 8 a 12: agenda de hoy,
 * cifras, asistencia y estados de la sección «Sesiones».
 *
 * Contrato de GET /api/v1/dashboard/sessions: spec backend TS-107 §3.6.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

function con(datos: DashboardSessions) {
  return { status: 200, data: { data: datos } }
}

function renderSesiones(respuesta: Responder = con(sesionesHoy()), periodo: PeriodType = 'month') {
  const peticiones = simularDashboard({ sesiones: respuesta })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <SessionsSection period={periodo} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

function seccion() {
  return screen.getByRole('region', { name: 'Sesiones' })
}

async function titulo(texto: string) {
  return screen.findByRole('heading', { level: 3, name: texto })
}

/** Texto y destino de cada fila de la agenda. */
function agenda() {
  return within(within(seccion()).getByRole('list'))
    .getAllByRole('listitem')
    .map((fila) => {
      const enlace = within(fila).getByRole('link')
      return [normalizar(enlace.textContent), enlace.getAttribute('href')]
    })
}

/** Etiqueta y valor de cada dato: primero las cuatro cifras, luego la asistencia. */
function datos() {
  return Array.from(seccion().querySelectorAll('dt'), (dt) => [
    normalizar(dt.textContent),
    normalizar(dt.nextElementSibling?.textContent ?? ''),
  ])
}

const cifras = () => datos().slice(0, 4)
const asistencia = () => datos().slice(4)

function tramos() {
  const barra = within(seccion()).queryByTestId('barra-asistencia')
  return barra && Array.from(barra.children, (tramo) => (tramo as HTMLElement).style.flexGrow)
}

describe('TS-107 · SessionsSection', () => {
  it('muestra la agenda de hoy con quién viene', async () => {
    const [neon, raices, luz] = AGENDA
    // En otro orden que el de la hora: lo decide el servidor.
    const peticiones = renderSesiones(con(sesionesHoy({ today: [luz, neon, raices] })))
    await titulo('Hoy · lunes 14')

    const destino = '/sesiones?vista=dia&fecha=2026-12-14'
    expect(agenda()).toEqual([
      ['19:00–21:00 «Luz» Dúo Sal Por responder', destino],
      ['10:00–13:00 «Neón» Los Pumas Viene', destino],
      ['16:00–18:00 «Raíces» Ana Vega No confirma', destino],
    ])
    expect(screen.getByRole('link', { name: 'Ver calendario' }).getAttribute('href')).toBe(
      '/sesiones',
    )
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Sesiones' })).toBeTruthy()
    expect(within(seccion()).getByText('Quién viene hoy y cuánto se usa el estudio.')).toBeTruthy()
    expect(peticiones).toEqual([
      { method: 'GET', url: URL_SESIONES, body: undefined, params: { period: 'month' } },
    ])
  })

  it('por la noche sigue siendo el mismo día', async () => {
    // Las 20:00 del lunes en Ecuador ya son las 01:00 del martes en UTC.
    renderSesiones(con(sesionesHoy({ generated_at: '2026-12-15T01:00:00+00:00' })))

    expect(await titulo('Hoy · lunes 14')).toBeTruthy()
  })

  it.each<[TodaySession['status'], TodaySession['artist_attendance'], string]>([
    ['confirmada', 'asistira', 'Viene'],
    ['confirmada', 'no_asistira', 'No viene'],
    ['confirmada', 'sin_responder', 'No confirma'],
    ['solicitada', 'sin_responder', 'Por responder'],
    ['solicitada', 'asistira', 'Por responder'],
  ])('cada sesión lleva su etiqueta (%s, %s)', async (status, artist_attendance, etiqueta) => {
    renderSesiones(con(sesionesHoy({ today: [{ ...SESION, status, artist_attendance }] })))
    await titulo('Hoy · lunes 14')

    expect(agenda()[0][0]).toBe(`10:00–13:00 «Neón» Los Pumas ${etiqueta}`)
  })

  it.each<{
    caso: string
    periodo: PeriodType
    cambios: Partial<DashboardSessions>
    esperadas: string[][]
  }>([
    {
      caso: 'marco 51',
      periodo: 'month',
      cambios: {},
      esperadas: [
        ['Esta semana', '7 confirmadas'],
        ['Por responder', '2 solicitudes'],
        ['Por semana', '5,5 media de 4 semanas'],
        ['Este mes', '64 h de estudio'],
      ],
    },
    {
      caso: 'semana',
      periodo: 'week',
      cambios: {},
      esperadas: [
        ['Esta semana', '7 confirmadas'],
        ['Por responder', '2 solicitudes'],
        ['Por semana', '5,5 media de 4 semanas'],
        ['Esta semana', '21,5 h de estudio'],
      ],
    },
    {
      caso: 'singulares',
      periodo: 'month',
      cambios: { this_week: 1, pending_requests: 1, weekly_average: 1, studio_hours: 1 },
      esperadas: [
        ['Esta semana', '1 confirmada'],
        ['Por responder', '1 solicitud'],
        ['Por semana', '1 media de 4 semanas'],
        ['Este mes', '1 h de estudio'],
      ],
    },
  ])('pinta las cuatro cifras ($caso)', async ({ periodo, cambios, esperadas }) => {
    renderSesiones(con(sesionesHoy(cambios, periodo)), periodo)
    await titulo('Hoy · lunes 14')

    expect(cifras()).toEqual(esperadas)
  })

  it.each<{
    caso: string
    attendance: DashboardSessions['attendance']
    esperada: string[][]
    barra: string[]
  }>([
    {
      caso: 'marco 51',
      attendance: { sin_responder: 4, asistira: 14, no_asistira: 2 },
      esperada: [
        ['Vienen', '14 · 70 %'],
        ['No vienen', '2 · 10 %'],
        ['No confirman', '4 · 20 %'],
      ],
      barra: ['14', '2', '4'],
    },
    {
      caso: 'nadie falta',
      attendance: { sin_responder: 1, asistira: 2, no_asistira: 0 },
      esperada: [
        ['Vienen', '2 · 67 %'],
        ['No vienen', '0 · 0 %'],
        ['No confirman', '1 · 33 %'],
      ],
      barra: ['2', '1'],
    },
  ])('reparte la asistencia ($caso)', async ({ attendance, esperada, barra }) => {
    renderSesiones(con(sesionesHoy({ attendance })))
    await titulo('¿Confirman que vienen? · este mes')

    expect(asistencia()).toEqual(esperada)
    expect(tramos()).toEqual(barra)
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderSesiones(retenida.responder)

    await waitFor(() => expect(seccion().getAttribute('aria-busy')).toBe('true'))
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Sesiones' })).toBeTruthy()
    expect(within(seccion()).queryByRole('heading', { level: 3 })).toBeNull()

    retenida.soltar(con(sesionesHoy()))

    await titulo('Hoy · lunes 14')
    expect(seccion().getAttribute('aria-busy')).toBeNull()
  })

  it('si falla lo dice y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderSesiones(() =>
      fallos-- > 0 ? problema(500, 'INTERNAL_ERROR') : con(sesionesHoy()),
    )
    const user = userEvent.setup()

    expect(await screen.findByText('No pudimos cargar tus sesiones.')).toBeTruthy()
    expect(
      screen.getByText(
        'El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.',
      ),
    ).toBeTruthy()
    expect(within(seccion()).getByRole('heading', { level: 2, name: 'Sesiones' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    await titulo('Hoy · lunes 14')
    expect(peticiones).toHaveLength(2)
  })

  it.each<[PeriodType, string, string]>([
    ['month', 'este mes', 'Este mes'],
    ['week', 'esta semana', 'Esta semana'],
  ])('vacía, cada bloque dice lo suyo (%s)', async (periodo, texto, etiqueta) => {
    renderSesiones(
      con(
        sesionesHoy(
          {
            today: [],
            this_week: 0,
            pending_requests: 0,
            weekly_average: 0,
            studio_hours: 0,
            attendance: { sin_responder: 0, asistira: 0, no_asistira: 0 },
          },
          periodo,
        ),
      ),
      periodo,
    )
    await titulo('Hoy · lunes 14')

    expect(screen.getByText('No tienes sesiones hoy.')).toBeTruthy()
    expect(within(seccion()).queryByRole('list')).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver calendario' })).toBeTruthy()
    expect(cifras()).toEqual([
      ['Esta semana', '0 confirmadas'],
      ['Por responder', '0 solicitudes'],
      ['Por semana', '0 media de 4 semanas'],
      [etiqueta, '0 h de estudio'],
    ])
    expect(await titulo(`¿Confirman que vienen? · ${texto}`)).toBeTruthy()
    expect(screen.getByText(`No hay sesiones confirmadas ${texto}.`)).toBeTruthy()
    expect(asistencia()).toEqual([])
    expect(tramos()).toBeNull()
    expect(within(seccion()).getByText('Quién viene hoy y cuánto se usa el estudio.')).toBeTruthy()
  })
})
