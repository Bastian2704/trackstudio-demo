import { useAuth0 } from '@auth0/auth0-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { restaurarApi, simularApi, type PeticionRegistrada } from '@/test/api'
import { contextoAuth0 } from '@/test/auth0'
import { listaDeAvisos } from '@/test/notificaciones'

/*
 * TS-68 (épica TS-67) — ts-39.03, spec frontend TS-68 §4 tests 1 a 9.
 *
 * Solo navegación y roles: el estilo (tokens, fuente) no lleva test (C2).
 * El claim se lee al importar useRole, por eso AppShell se importa después
 * de fijar la variable de entorno (patrón de RequireRole.test.tsx).
 */
vi.mock('@auth0/auth0-react', () => ({ useAuth0: vi.fn() }))

const ROLE_CLAIM = 'https://trackstudio.test/roles'
let AppShell: ComponentType

beforeAll(async () => {
  vi.stubEnv('VITE_AUTH0_ROLE_CLAIM', ROLE_CLAIM)
  ;({ default: AppShell } = await import('@/components/AppShell'))
})

afterEach(() => {
  cleanup()
  restaurarApi()
})

afterAll(() => {
  vi.unstubAllEnvs()
})

function renderShell(user: Record<string, unknown>, ruta = '/artistas'): PeticionRegistrada[] {
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user, logout: vi.fn() }))
  // La campana consulta GET /notifications al montarse; aquí siempre sin avisos.
  const peticiones = simularApi(() => listaDeAvisos([]))
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<p>contenido de la página</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

const productor = { [ROLE_CLAIM]: ['productor'], name: 'Alex' }
const artista = { [ROLE_CLAIM]: ['artista'], name: 'Vera' }
const sinRol = { name: 'Nadie' }

const campana = () =>
  within(screen.getByRole('banner')).queryByRole('button', { name: /^Notificaciones/ })

describe('AppShell', () => {
  it('el productor ve el enlace a Artistas', () => {
    renderShell(productor)

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getByRole('link', { name: 'Artistas' }).getAttribute('href')).toBe(
      '/artistas',
    )
  })

  /*
   * TS-85 — ts-85.06, spec frontend TS-85 §4 test 6.
   * TS-33 (HU-22) — spec frontend HU-22 §4 test 27: «Sesiones» al final.
   */
  it('el productor ve Dashboard, Artistas, Producciones y Sesiones, en ese orden', () => {
    renderShell(productor)

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    const enlaces = within(nav).getAllByRole('link')
    expect(enlaces.map((enlace) => enlace.textContent)).toEqual([
      'Dashboard',
      'Artistas',
      'Producciones',
      'Sesiones',
    ])
    expect(enlaces[3].getAttribute('href')).toBe('/sesiones')
    expect(enlaces[2].getAttribute('href')).toBe('/producciones')
    expect(enlaces[0].getAttribute('href')).toBe('/dashboard')
  })

  /*
   * TS-32 (HU-21) — spec frontend HU-21 §3.8 y §4 test 17.
   * TS-34 (HU-23) — spec frontend HU-23 §4 test 17: «Sesiones» después.
   */
  it('el artista ve Producciones y Sesiones, en ese orden', () => {
    renderShell(artista, '/me')

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    const enlaces = within(nav).getAllByRole('link')
    expect(enlaces.map((enlace) => enlace.textContent)).toEqual(['Producciones', 'Sesiones'])
    expect(enlaces[0].getAttribute('href')).toBe('/producciones')
    expect(enlaces[1].getAttribute('href')).toBe('/sesiones')
    expect(screen.queryByRole('link', { name: 'Artistas' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeTruthy()
  })

  it('Artistas queda activo en sus subrutas', () => {
    renderShell(productor, '/artistas/nuevo')

    expect(screen.getByRole('link', { name: 'Artistas' }).getAttribute('aria-current')).toBe('page')
  })

  it.each([
    { rol: 'productor', user: productor, subtitulo: 'Pro Audio Suite', otro: 'Studio Mode' },
    { rol: 'artista', user: artista, subtitulo: 'Studio Mode', otro: 'Pro Audio Suite' },
  ])('el subtítulo depende del rol: $rol', ({ user, subtitulo, otro }) => {
    renderShell(user, '/me')

    expect(screen.getByText(subtitulo)).toBeTruthy()
    expect(screen.queryByText(otro)).toBeNull()
  })

  it('saluda con el nombre y cae al correo', () => {
    renderShell(productor)
    expect(within(screen.getByRole('banner')).getByText('Bienvenido, Alex')).toBeTruthy()
    cleanup()

    renderShell({ [ROLE_CLAIM]: ['productor'], email: 'alex@example.com' })
    expect(
      within(screen.getByRole('banner')).getByText('Bienvenido, alex@example.com'),
    ).toBeTruthy()
  })

  it('la barra ofrece cerrar sesión', () => {
    renderShell(productor)

    expect(
      within(screen.getByRole('banner')).getByRole('button', { name: 'Cerrar sesión' }),
    ).toBeTruthy()
  })

  it('el botón de menú abre y cierra la navegación', async () => {
    const user = userEvent.setup()
    renderShell(productor)
    const boton = screen.getByRole('button', { name: 'Abrir menú' })

    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(boton.getAttribute('aria-controls')).toBe(
      screen.getByRole('navigation', { name: 'Principal' }).id,
    )

    await user.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')

    await user.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('false')
  })

  it('navegar cierra el menú móvil', async () => {
    const user = userEvent.setup()
    renderShell(productor, '/me')
    const boton = screen.getByRole('button', { name: 'Abrir menú' })

    await user.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')

    await user.click(screen.getByRole('link', { name: 'Artistas' }))
    expect(boton.getAttribute('aria-expanded')).toBe('false')
  })

  it('pinta la ruta hija', () => {
    renderShell(productor)

    expect(screen.getByText('contenido de la página')).toBeTruthy()
  })

  /*
   * TS-82 — ts-82.11, spec frontend TS-82 §3.8 y §4.2 tests 22 a 24.
   */
  describe('campana de notificaciones', () => {
    it.each([
      { rol: 'productor', user: productor },
      { rol: 'artista', user: artista },
    ])('el productor y el artista ven la campana: $rol', ({ user }) => {
      renderShell(user, '/me')

      expect(campana()).toBeTruthy()
    })

    it('sin rol conocido no hay campana', async () => {
      const peticiones = renderShell(sinRol, '/me')
      // Deja correr la consulta que haría la campana al montarse.
      await act(async () => {})

      expect(campana()).toBeNull()
      expect(peticiones.filter((p) => p.url === '/api/v1/notifications')).toEqual([])
    })

    it.each([
      { orden: 'el menú y luego la campana', primero: 'menú', ultimo: 'campana' },
      { orden: 'la campana y luego el menú', primero: 'campana', ultimo: 'menú' },
    ] as const)(
      'la campana y el menú no se abren a la vez: $orden',
      async ({ primero, ultimo }) => {
        const user = userEvent.setup()
        renderShell(productor, '/me')
        const botones = {
          menú: screen.getByRole('button', { name: 'Abrir menú' }),
          campana: campana()!,
        }

        await user.click(botones[primero])
        expect(botones[primero].getAttribute('aria-expanded')).toBe('true')

        await user.click(botones[ultimo])
        expect(botones[ultimo].getAttribute('aria-expanded')).toBe('true')
        expect(botones[primero].getAttribute('aria-expanded')).toBe('false')
      },
    )
  })
})
