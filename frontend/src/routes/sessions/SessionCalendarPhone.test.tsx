import { useAuth0 } from '@auth0/auth0-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StudioSession } from '@/routes/sessions/sessionApi'
import { pagina, restaurarApi, simularApi, type PeticionRegistrada } from '@/test/api'
import { contextoAuth0 } from '@/test/auth0'
import { quitarPantalla, simularPantalla } from '@/test/pantalla'
import { ocupado, RAICES, respuestaDeCalendario, sesion, type Ocupado } from '@/test/sesiones'

/*
 * TS-103 — spec frontend TS-103 §4, tests 4 a 11 (§3.5 a §3.7): Semana y Mes
 * en el teléfono. `simularPantalla(true)` hace que `useIsPhone()` devuelva
 * `true`; sin ella, jsdom ve la versión de escritorio.
 *
 * Mismo patrón que SessionCalendarArtist.test.tsx: el claim se lee de
 * import.meta.env, por eso la página se importa después de fijarlo. El reloj
 * queda fijo el miércoles 2 de diciembre (solo `Date`), así las sesiones del
 * 8 y del 10 son futuras.
 */
vi.mock('@auth0/auth0-react', () => ({ useAuth0: vi.fn() }))

const ROLE_CLAIM = 'https://trackstudio.test/roles'
const URL_SESIONES = '/api/v1/studio-sessions'
const URL_PRODUCCIONES = '/api/v1/productions'
const AHORA = '2026-12-02T15:00:00Z'

const DIA_8 = 'martes, 8 de diciembre de 2026'
const DIA_10 = 'jueves, 10 de diciembre de 2026'
const DIA_11 = 'viernes, 11 de diciembre de 2026'

/** Nombre accesible de un día en la tira o en el mes (§3.5). */
const BOTON_DE_DIA = /^\S+, \d+ de diciembre de 2026 · /

/** El martes 8, de 11:00 a 13:00 en UTC-5. */
const RECHAZADA_8 = sesion(4, {
  starts_at: '2026-12-08T16:00:00+00:00',
  ends_at: '2026-12-08T18:00:00+00:00',
  status: 'rechazada',
  rejected_at: '2026-12-03T15:00:00+00:00',
})
/** El jueves 10: 14:00–16:00 (`sesion()`), 10:00–11:00 y una solicitud de 17:00 a 18:00. */
const CONFIRMADA_10_14 = sesion(1)
const CONFIRMADA_10_10 = sesion(2, {
  starts_at: '2026-12-10T15:00:00+00:00',
  ends_at: '2026-12-10T16:00:00+00:00',
})
const SOLICITADA_10_17 = sesion(3, {
  starts_at: '2026-12-10T22:00:00+00:00',
  ends_at: '2026-12-10T23:00:00+00:00',
  status: 'solicitada',
  creator: { role: 'artista', name: 'Luna Rivera' },
})
const SEMANA = [RECHAZADA_8, CONFIRMADA_10_14, CONFIRMADA_10_10, SOLICITADA_10_17]

const TARJETA_8 = /^11:00–13:00 Álbum Raíces/
const TARJETAS_10 = [
  /^14:00–16:00 Álbum Raíces/,
  /^10:00–11:00 Álbum Raíces/,
  /^17:00–18:00 Álbum Raíces/,
]

let SessionCalendarPage: ComponentType

beforeAll(async () => {
  vi.stubEnv('VITE_AUTH0_ROLE_CLAIM', ROLE_CLAIM)
  ;({ default: SessionCalendarPage } = await import('@/routes/sessions/SessionCalendarPage'))
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(AHORA))
  simularPantalla(true)
})

afterEach(() => {
  cleanup()
  restaurarApi()
  quitarPantalla()
  vi.useRealTimers()
})

afterAll(() => {
  vi.unstubAllEnvs()
})

function simularSesiones(sesiones: StudioSession[] = SEMANA, busy: Ocupado[] = []) {
  return simularApi((p) => {
    if (p.method === 'GET' && p.url === URL_SESIONES) return respuestaDeCalendario(sesiones, busy)
    if (p.method === 'GET' && p.url === URL_PRODUCCIONES) return pagina([RAICES])
    return { status: 404, data: {} }
  })
}

function Ubicacion() {
  const { search } = useLocation()
  return <span data-testid="ubicacion">{search}</span>
}

function renderCalendario(ruta: string, rol: 'productor' | 'artista' = 'productor'): UserEvent {
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: [rol] } }))
  const user = userEvent.setup()

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route
            path="/sesiones"
            element={
              <>
                <SessionCalendarPage />
                <Ubicacion />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return user
}

function parametrosDeLaUrl() {
  const busqueda = new URLSearchParams(screen.getByTestId('ubicacion').textContent ?? '')
  return { vista: busqueda.get('vista'), fecha: busqueda.get('fecha') }
}

function lecturas(peticiones: PeticionRegistrada[]) {
  return peticiones.filter((p) => p.method === 'GET' && p.url === URL_SESIONES)
}

function periodo(nombre: string) {
  return screen.findByRole('heading', { level: 2, name: nombre })
}

function botonesDeDia() {
  return screen.queryAllByRole('button', { name: BOTON_DE_DIA })
}

function botonDelDia(fecha: string) {
  return screen.getByRole('button', { name: new RegExp(`^${fecha} · `) })
}

function pulsados() {
  return botonesDeDia().filter((b) => b.getAttribute('aria-pressed') === 'true')
}

async function tarjeta(nombre: RegExp) {
  return screen.findByRole('button', { name: nombre })
}

describe('Semana en el teléfono (TS-103 §3.5)', () => {
  it('semana: tira de siete días con el elegido pulsado', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-10')
    await periodo('7–13 de diciembre de 2026')
    await tarjeta(TARJETAS_10[0])

    const dias = botonesDeDia()
    expect(dias).toHaveLength(7)
    expect(dias.every((b) => b.hasAttribute('aria-pressed'))).toBe(true)
    expect(pulsados()).toHaveLength(1)
    expect(botonDelDia(DIA_10).getAttribute('aria-pressed')).toBe('true')
    expect(botonDelDia(DIA_10).getAttribute('aria-label')).toBe(`${DIA_10} · 3 sesiones`)
    expect(botonDelDia(DIA_8).getAttribute('aria-label')).toBe(`${DIA_8} · 1 sesión`)
    expect(botonDelDia(DIA_11).getAttribute('aria-label')).toBe(`${DIA_11} · 0 sesiones`)
  })

  it('semana: solo se ven las sesiones del día elegido', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-10')

    for (const nombre of TARJETAS_10) expect(await tarjeta(nombre)).toBeTruthy()
    expect(screen.queryByRole('button', { name: TARJETA_8 })).toBeNull()
  })

  it('semana: pulsar un día lo elige sin cambiar de semana', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-10')
    await tarjeta(TARJETAS_10[0])
    await waitFor(() => expect(lecturas(peticiones)).toHaveLength(1))

    await user.click(botonDelDia(DIA_8))

    expect(await tarjeta(TARJETA_8)).toBeTruthy()
    expect(botonDelDia(DIA_8).getAttribute('aria-pressed')).toBe('true')
    expect(botonDelDia(DIA_10).getAttribute('aria-pressed')).toBe('false')
    for (const nombre of TARJETAS_10) {
      expect(screen.queryByRole('button', { name: nombre })).toBeNull()
    }
    expect(await periodo('7–13 de diciembre de 2026')).toBeTruthy()
    expect(parametrosDeLaUrl()).toEqual({ vista: 'semana', fecha: '2026-12-08' })
    expect(lecturas(peticiones)).toHaveLength(1)
  })
})

describe('Mes en el teléfono (TS-103 §3.6)', () => {
  it('mes: los días del mes son botones y el elegido está pulsado', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-10')
    await periodo('diciembre de 2026')
    await waitFor(() => expect(botonesDeDia()).toHaveLength(31))

    expect(botonesDeDia().every((b) => b.hasAttribute('aria-pressed'))).toBe(true)
    expect(pulsados()).toEqual([botonDelDia(DIA_10)])
    expect(screen.queryAllByRole('button', { name: /30 de noviembre de 2026/ })).toEqual([])
    expect(screen.queryAllByRole('button', { name: /1 de enero de 2027/ })).toEqual([])
  })

  it('mes: debajo, la lista del día elegido', async () => {
    simularSesiones()
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-10')

    expect(
      await screen.findByRole('heading', { level: 3, name: new RegExp(`^${DIA_10}`) }),
    ).toBeTruthy()
    for (const nombre of TARJETAS_10) {
      expect(screen.getAllByRole('button', { name: nombre })).toHaveLength(1)
    }

    await user.click(screen.getByRole('button', { name: TARJETAS_10[0] }))
    expect(await screen.findByRole('dialog', { name: 'Detalle de la sesión' })).toBeTruthy()
  })

  it('mes: sin sesiones, la lista lo dice', async () => {
    simularSesiones()
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-10')
    await tarjeta(TARJETAS_10[0])

    await user.click(botonDelDia(DIA_11))

    expect(
      await screen.findByRole('heading', { level: 3, name: new RegExp(`^${DIA_11}`) }),
    ).toBeTruthy()
    expect(screen.getByText('Sin sesiones este día.')).toBeTruthy()
    expect(parametrosDeLaUrl()).toEqual({ vista: 'mes', fecha: '2026-12-11' })
  })

  it('mes: el artista ve sus bloques ocupados en la lista', async () => {
    simularSesiones([], [ocupado('2026-12-10T19:00:00+00:00', '2026-12-10T21:00:00+00:00')])
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-10', 'artista')

    expect(await screen.findByRole('note', { name: 'Ocupado 14:00–16:00' })).toBeTruthy()
    expect(botonDelDia(DIA_10).getAttribute('aria-label')).toBe(
      `${DIA_10} · 0 sesiones · 1 horario ocupado`,
    )
  })
})

describe('Nueva sesión en el teléfono (TS-103 §3.7)', () => {
  it.each([{ vista: 'mes' }, { vista: 'semana' }])(
    'nueva sesión parte del día elegido: $vista',
    async ({ vista }) => {
      simularSesiones()
      const user = renderCalendario(`/sesiones?vista=${vista}&fecha=2026-12-10`)
      await tarjeta(TARJETAS_10[0])

      await user.click(screen.getByRole('button', { name: 'Nueva sesión' }))

      await screen.findByRole('dialog', { name: 'Nueva sesión' })
      expect(screen.getByLabelText<HTMLInputElement>('Fecha de inicio').value).toBe('2026-12-10')
    },
  )
})

describe('Escritorio (guarda)', () => {
  it('en escritorio no hay tira de días', async () => {
    simularPantalla(false)
    simularSesiones()
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-10')

    expect(await tarjeta(TARJETA_8)).toBeTruthy()
    expect(await tarjeta(TARJETAS_10[0])).toBeTruthy()
    expect(botonesDeDia()).toEqual([])
  })
})
