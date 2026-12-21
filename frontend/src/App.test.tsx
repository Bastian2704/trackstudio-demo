import { Auth0Context, useAuth0 } from '@auth0/auth0-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from '@/App'
import { attachAuthInterceptor, attachErrorInterceptor } from '@/lib/api'
import { restaurarApi, simularApi } from '@/test/api'
import { contextoAuth0 } from '@/test/auth0'

/*
 * TS-15 (HU-04) — ts-04.06, spec frontend §4 tests 7 y 8.
 *
 * El interceptor se aísla aquí porque api.test.ts ya prueba su despacho. Este
 * caso comprueba el cableado que pertenece a App: FORBIDDEN debe cambiar la
 * pantalla visible, no limitarse a escribir en consola.
 */
vi.mock('@auth0/auth0-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@auth0/auth0-react')>()),
  useAuth0: vi.fn(),
}))

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...original,
    attachAuthInterceptor: vi.fn(() => 101),
    attachErrorInterceptor: vi.fn(() => 102),
  }
})

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

function renderApp(contexto: ReturnType<typeof contextoAuth0>, initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.mocked(useAuth0).mockReturnValue(contexto)

  render(
    <Auth0Context.Provider value={contexto}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    </Auth0Context.Provider>,
  )
}

/** Página paginada vacía de Laravel, para los GET que el caso no mira. */
function paginaVacia() {
  return {
    status: 200,
    data: {
      data: [],
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, from: null, last_page: 1, per_page: 15, to: null, total: 0 },
    },
  }
}

const PRODUCCION = {
  id: '9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f',
  artist_id: '9d3b1a40-2e3f-4a5b-8c6d-7e8f9a0b1c2d',
  name: 'Sesiones del álbum',
  format: 'album',
  created_at: '2026-10-08T14:03:11+00:00',
  updated_at: '2026-10-08T14:03:11+00:00',
}

const CANCION = {
  id: '9d3d7b63-2a3c-4d4e-9f5a-6b7c8d9e0f1a',
  production_id: PRODUCCION.id,
  name: 'Intro',
  position: 1,
  status: 'por_hacer',
  created_at: '2026-10-13T14:03:11+00:00',
  updated_at: '2026-10-13T14:03:11+00:00',
}

describe('App', () => {
  it('la ruta /productor está protegida para artista', async () => {
    const roleClaim = import.meta.env.VITE_AUTH0_ROLE_CLAIM
    const contexto = contextoAuth0({
      isLoading: false,
      isAuthenticated: true,
      error: undefined,
      user: { [roleClaim]: ['artista'] },
      getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
      loginWithRedirect: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    })

    renderApp(contexto, '/productor')

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
  })

  it('FORBIDDEN navega a la pantalla 403', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const contexto = contextoAuth0({
      isLoading: false,
      isAuthenticated: false,
      error: undefined,
      getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
      loginWithRedirect: vi.fn().mockResolvedValue(undefined),
    })

    renderApp(contexto, '/')

    await waitFor(() => expect(attachErrorInterceptor).toHaveBeenCalledTimes(1))
    const handlers = vi.mocked(attachErrorInterceptor).mock.calls[0][0]

    act(() => handlers.onForbidden())

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
  })

  /*
   * TS-16 (HU-05) — ts-05.06, spec frontend §4 test 12.
   */
  function contextoConRol(rol: string) {
    const roleClaim = import.meta.env.VITE_AUTH0_ROLE_CLAIM
    return contextoAuth0({
      isLoading: false,
      isAuthenticated: true,
      error: undefined,
      user: { [roleClaim]: [rol] },
      getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
      loginWithRedirect: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    })
  }

  it.each([['/artistas/nuevo'], ['/artistas/9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f/editar']])(
    'las rutas de artistas son solo del productor: artista en %s',
    async (ruta) => {
      renderApp(contextoConRol('artista'), ruta)

      expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
    },
  )

  /*
   * TS-85 — ts-85.06, spec frontend TS-85 §4 test 7.
   */
  it('/dashboard es solo del productor: artista', async () => {
    renderApp(contextoConRol('artista'), '/dashboard')

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
  })

  it('/dashboard es solo del productor: productor', async () => {
    simularApi(() => ({ status: 500, data: {} }))
    renderApp(contextoConRol('productor'), '/dashboard')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
  })

  /*
   * TS-33 (HU-22) — spec frontend HU-22 §4 test 26.
   * TS-34 (HU-23) — spec frontend HU-23 §4 test 16: se abre al artista.
   */
  it.each([
    { rol: 'artista', encabezado: 'Sesiones de estudio' },
    { rol: 'productor', encabezado: 'Sesiones de estudio' },
    { rol: 'invitado', encabezado: '403 · Acceso denegado' },
  ])(
    'el calendario de sesiones es del productor y del artista: $rol',
    async ({ rol, encabezado }) => {
      simularApi(() => paginaVacia())
      renderApp(contextoConRol(rol), '/sesiones?vista=mes&fecha=2026-12-09')

      expect(await screen.findByRole('heading', { name: encabezado })).toBeTruthy()
    },
  )

  /*
   * TS-31 (HU-20) — ts-20.06, spec frontend HU-20 §4 test 16: la invitación
   * es pública para poder ofrecer el registro (§3.3).
   */
  it('/invitacion/:token es pública', async () => {
    const loginWithRedirect = vi.fn().mockResolvedValue(undefined)
    const contexto = contextoAuth0({
      isLoading: false,
      isAuthenticated: false,
      error: undefined,
      user: undefined,
      getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
      loginWithRedirect,
    })

    renderApp(
      contexto,
      '/invitacion/Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nOp3rSt6vWx9zAb2dEf5hIj8l',
    )

    expect(await screen.findByRole('heading', { name: 'Te invitaron a Track Studio' })).toBeTruthy()
    expect(screen.queryByText('Redirigiendo al inicio de sesión…')).toBeNull()
    expect(loginWithRedirect).not.toHaveBeenCalled()
  })

  it('las rutas de artistas son solo del productor: productor en /artistas/nuevo', async () => {
    renderApp(contextoConRol('productor'), '/artistas/nuevo')

    expect(await screen.findByRole('heading', { name: 'Registrar artista' })).toBeTruthy()
  })

  /*
   * TS-19 (HU-08) — ts-08.06, spec frontend §4 test 18.
   */
  it.each([['/producciones/nueva'], ['/producciones/9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f/editar']])(
    'las rutas de producciones son solo del productor: artista en %s',
    async (ruta) => {
      renderApp(contextoConRol('artista'), ruta)

      expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
    },
  )

  it('las rutas de producciones son solo del productor: productor en el alta', async () => {
    simularApi(() => paginaVacia())
    renderApp(contextoConRol('productor'), '/producciones/nueva')

    expect(await screen.findByRole('heading', { name: 'Registrar producción' })).toBeTruthy()
  })

  /*
   * TS-32 (HU-21) — spec frontend HU-21 §3.1 y §4 test 15: el listado y las
   * vistas de lectura son de los dos roles; el alta anidada bajo /artistas ya no
   * existe y cae en la ruta comodín.
   */
  it.each([
    { rol: 'productor', ruta: '/producciones', encabezado: 'Producciones' },
    { rol: 'artista', ruta: '/producciones', encabezado: 'Producciones' },
    { rol: 'productor', ruta: `/producciones/${PRODUCCION.id}`, encabezado: PRODUCCION.name },
    { rol: 'artista', ruta: `/producciones/${PRODUCCION.id}`, encabezado: PRODUCCION.name },
    { rol: 'productor', ruta: `/canciones/${CANCION.id}`, encabezado: CANCION.name },
    { rol: 'artista', ruta: `/canciones/${CANCION.id}`, encabezado: CANCION.name },
  ])(
    'las vistas de lectura son de los dos roles: $rol en $ruta',
    async ({ rol, ruta, encabezado }) => {
      simularApi(({ url }) => {
        if (url === `/api/v1/productions/${PRODUCCION.id}`)
          return { status: 200, data: { data: PRODUCCION } }
        if (url === `/api/v1/songs/${CANCION.id}`) return { status: 200, data: { data: CANCION } }
        return paginaVacia()
      })
      renderApp(contextoConRol(rol), ruta)

      expect(await screen.findByRole('heading', { level: 1, name: encabezado })).toBeTruthy()
    },
  )

  it('el alta anidada bajo /artistas ya no existe', async () => {
    simularApi(() => paginaVacia())
    renderApp(
      contextoConRol('productor'),
      '/artistas/9d3b1a40-2e3f-4a5b-8c6d-7e8f9a0b1c2d/producciones/nueva',
    )

    // La ruta comodín lleva a «/», y Home manda al productor a /me.
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi sesión' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Registrar producción' })).toBeNull()
  })

  it.each([
    ['/producciones/9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f/canciones/nueva'],
    ['/canciones/9d3d7b63-2a3c-4d4e-9f5a-6b7c8d9e0f1a/editar'],
  ])('las rutas de canciones son solo del productor: artista en %s', async (ruta) => {
    renderApp(contextoConRol('artista'), ruta)

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
  })

  it('las rutas de canciones son solo del productor: productor en el alta', async () => {
    renderApp(
      contextoConRol('productor'),
      '/producciones/9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f/canciones/nueva',
    )

    expect(await screen.findByRole('heading', { name: 'Registrar canción' })).toBeTruthy()
  })

  /*
   * TS-17 (HU-06) — ts-06.06, spec frontend §4 test 15.
   */
  it.each([
    { rol: 'artista', encabezado: '403 · Acceso denegado' },
    { rol: 'productor', encabezado: 'Artistas' },
  ])('el listado de artistas es solo del productor: $rol', async ({ rol, encabezado }) => {
    simularApi(() => ({
      status: 200,
      data: {
        data: [],
        links: { first: null, last: null, prev: null, next: null },
        meta: { current_page: 1, from: null, last_page: 1, per_page: 15, to: null, total: 0 },
      },
    }))
    renderApp(contextoConRol(rol), '/artistas')

    expect(await screen.findByRole('heading', { name: encabezado })).toBeTruthy()
  })

  /*
   * TS-93 — corrección de la prueba manual (spec frontend TS-93 §6): navegar no
   * vuelve a montar los interceptores. Si se desmontan, las peticiones de la
   * página nueva salen sin token en ese hueco y vuelven con 401.
   */
  it('navegar no vuelve a montar los interceptores', async () => {
    simularApi(() => paginaVacia())
    renderApp(contextoConRol('productor'), '/artistas')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('link', { name: 'Producciones' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Producciones' })).toBeTruthy()
    expect(attachAuthInterceptor).toHaveBeenCalledTimes(1)
    expect(attachErrorInterceptor).toHaveBeenCalledTimes(1)
  })

  /*
   * TS-68 (épica TS-67) — ts-39.03, spec frontend TS-68 §4 tests 10 y 11.
   */
  it('las rutas autenticadas se pintan dentro del shell', async () => {
    renderApp(contextoConRol('productor'), '/productor')

    expect(await screen.findByRole('heading', { name: 'Acceso de productor' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeTruthy()
  })

  it('la pantalla 403 no lleva shell', async () => {
    renderApp(contextoConRol('productor'), '/403')

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull()
  })

  /*
   * TS-97 — spec frontend TS-97 §4 test 3: una cuenta registrada sin invitación
   * entra sin rol; tiene que terminar en el 403 y poder cerrar sesión.
   */
  it('una cuenta sin rol termina en el 403 y puede cerrar sesión', async () => {
    simularApi(() => ({ status: 200, data: { data: [] } }))
    renderApp(
      contextoAuth0({
        isLoading: false,
        isAuthenticated: true,
        error: undefined,
        user: {},
        getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
        loginWithRedirect: vi.fn().mockResolvedValue(undefined),
        logout: vi.fn().mockResolvedValue(undefined),
      }),
      '/',
    )

    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy()
  })

  /*
   * TS-69 — ts-40.03, spec frontend TS-69 §4 tests 2 y 3.
   */
  function contextoConErrorDeAuth0(loginWithRedirect = vi.fn().mockResolvedValue(undefined)) {
    return contextoAuth0({
      isLoading: false,
      isAuthenticated: false,
      error: new Error('Invalid state'),
      getAccessTokenSilently: vi.fn().mockResolvedValue('token-de-prueba'),
      loginWithRedirect,
    })
  }

  it('el error de Auth0 muestra la pantalla de error con su detalle', () => {
    renderApp(contextoConErrorDeAuth0(), '/')

    expect(screen.getByRole('heading', { name: '¡Algo salió mal!' })).toBeTruthy()
    expect(screen.getByText('No se pudo completar el inicio de sesión.')).toBeTruthy()
    expect(screen.getByText('Detalle: Invalid state')).toBeTruthy()
  })

  it('reintentar vuelve a lanzar el login', async () => {
    const loginWithRedirect = vi.fn().mockResolvedValue(undefined)
    renderApp(contextoConErrorDeAuth0(loginWithRedirect), '/')

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar inicio de sesión' }))

    expect(loginWithRedirect).toHaveBeenCalledTimes(1)
  })
})
