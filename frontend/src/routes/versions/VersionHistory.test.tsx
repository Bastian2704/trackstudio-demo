import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useAuth0 } from '@auth0/auth0-react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import VersionHistory from '@/routes/versions/VersionHistory'
import { pagina, problema, restaurarApi, simularApi, type RespuestaSimulada } from '@/test/api'
import { chequeo } from '@/test/analisis'
import { contextoAuth0 } from '@/test/auth0'
import { reproduccionSimulada, simularReproduccion, urlFirmada } from '@/test/audio'
import { listaDeComentarios } from '@/test/comentarios'

/*
 * TS-25 (HU-14) — ts-14.06, spec frontend HU-14 §4 tests 10 a 13.
 * TS-26 (HU-15) — ts-15.06, spec frontend HU-15 §4 tests 1 a 4 y 13 (al final).
 * TS-91 — ts-amp-analisis.06, spec frontend TS-91 §4.5 test 28 (insignia del
 * chequeo en cada versión, al final).
 * TS-93 — ts-amp-ab.06, spec frontend TS-93 §4.2 tests 11 y 12 (enlace
 * «Comparar», al final). El render va dentro de MemoryRouter por ese <Link>.
 * TS-73 (épica TS-67) — ts-44.03, spec frontend TS-73 §4 tests 1, 2, 7
 * y 8 (formato, duración, versión que suena, cierre del reproductor y contador,
 * al final) y
 * las enmiendas de §4 a tres tests de HU-15 (botón de icono y cabecera
 * «V{n} · {etiqueta}» del reproductor).
 *
 * Contrato de GET /api/v1/songs/{song}/versions: spec backend HU-14 §3.7 y
 * §3.8. El servidor ya devuelve solo `verificada`, de la más reciente a la más
 * antigua: el cliente pinta en ese orden, sin reordenar ni filtrar (§3.7).
 */
/*
 * TS-92: el claim de rol se lee al importar useRole, así que vi.hoisted lo fija
 * antes de los imports. Por defecto no hay usuario: nadie ve las acciones de
 * revisión y los tests previos no cambian.
 */
const ROLE_CLAIM = vi.hoisted(() => {
  const claim = 'https://trackstudio.test/roles'
  vi.stubEnv('VITE_AUTH0_ROLE_CLAIM', claim)
  return claim
})

vi.mock('@auth0/auth0-react', () => ({ useAuth0: vi.fn(() => ({})) }))

afterAll(() => {
  vi.unstubAllEnvs()
})

const SONG_ID = '9d3d7b63-2a3c-4d4e-9f5a-6b7c8d9e0f1a'
const URL_HISTORIAL = `/api/v1/songs/${SONG_ID}/versions`

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({}))
})

/** `VersionResource` verificada (backend §3.8), con `created_at` distinto de `verified_at`. */
function version(n: number, cambios: Record<string, unknown> = {}) {
  return {
    id: `9d3e0000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    song_id: SONG_ID,
    version_number: n,
    label: null,
    description: null,
    change_category: null,
    content_type: 'audio/wav',
    size_bytes: 48211200,
    duration_ms: 213450,
    upload_status: 'verificada',
    verified_at: '2026-11-03T14:05:02+00:00',
    created_at: '2026-10-01T12:00:00+00:00',
    updated_at: '2026-11-03T14:05:02+00:00',
    analysis: null,
    technical_check: null,
    review_status: 'en_revision',
    review: null,
    ...cambios,
  }
}

function renderHistorial() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <VersionHistory songId={SONG_ID} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return userEvent.setup()
}

const normalizar = (texto: string | null | undefined) => (texto ?? '').replace(/\s+/g, ' ')

describe('VersionHistory', () => {
  it('pide el historial de la canción', async () => {
    const peticiones = simularApi(() => pagina([version(1)]))
    renderHistorial()

    expect(await screen.findByRole('heading', { name: 'Historial de versiones' })).toBeTruthy()
    await waitFor(() => expect(peticiones).toHaveLength(1))
    expect(peticiones[0]).toEqual({
      method: 'GET',
      url: URL_HISTORIAL,
      body: undefined,
      params: { page: 1 },
    })
  })

  it('pinta cada versión con su etiqueta, fecha y descripción', async () => {
    simularApi(() =>
      pagina([
        version(3, {
          label: 'Master final',
          description: '<b>voz</b>',
          verified_at: '2026-11-04T03:30:00+00:00',
        }),
        version(2, { verified_at: '2026-11-03T14:05:02+00:00' }),
      ]),
    )
    renderHistorial()

    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(2)

    // v3: la etiqueta manda; sin «v3» como título (backend §3.7).
    expect(within(items[0]).getByText('Master final')).toBeTruthy()
    expect(within(items[0]).queryByText('v3')).toBeNull()
    // v2: sin etiqueta, el respaldo «v{n}».
    expect(within(items[1]).getByText('v2')).toBeTruthy()

    // UTC-5 fijo (D3.2): 03:30 UTC del 4 son las 22:30 del 3. Fecha = verified_at.
    const fechas = items.map((item) => item.querySelector('time'))
    expect(fechas.map((t) => t?.getAttribute('datetime'))).toEqual([
      '2026-11-04T03:30:00+00:00',
      '2026-11-03T14:05:02+00:00',
    ])
    expect(fechas.map((t) => normalizar(t?.textContent))).toEqual([
      '3 nov 2026, 10:30 p. m.',
      '3 nov 2026, 9:05 a. m.',
    ])

    // La descripción se pinta como texto, nunca como HTML.
    expect(within(items[0]).getByText('<b>voz</b>')).toBeTruthy()
    expect(items[0].querySelector('b')).toBeNull()
    expect(items[1].textContent).not.toContain('null')
  })

  it.each([
    [
      'cargando',
      () => new Promise<RespuestaSimulada>(() => {}),
      'Cargando historial…',
      null as 'alert' | null,
    ],
    ['vacío', () => pagina([]), 'Todavía no hay versiones verificadas.', null],
    [
      'error',
      () => problema(500, 'INTERNAL_ERROR'),
      'No se pudo cargar el historial de versiones.',
      'alert' as const,
    ],
  ])('muestra los estados del historial (%s)', async (_caso, respuesta, texto, rol) => {
    simularApi(respuesta)
    renderHistorial()

    if (rol) {
      await waitFor(() =>
        expect(screen.queryAllByRole(rol).some((el) => el.textContent?.includes(texto))).toBe(true),
      )
    } else {
      expect(await screen.findByText(texto)).toBeTruthy()
    }
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    if (texto !== 'Todavía no hay versiones verificadas.') {
      expect(screen.queryByText('Todavía no hay versiones verificadas.')).toBeNull()
    }
  })

  it('pagina el historial', async () => {
    const primera = Array.from({ length: 15 }, (_, i) => version(16 - i))
    const peticiones = simularApi(({ params }) =>
      (params as { page: number }).page === 2
        ? pagina([version(1)], { current_page: 2, last_page: 2, from: 16, to: 16, total: 16 })
        : pagina(primera, { last_page: 2, from: 1, to: 15, total: 16 }),
    )
    const user = renderHistorial()

    expect(await screen.findByText('Mostrando 1–15 de 16 versiones')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Anterior' }).disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Siguiente' }))

    expect(await screen.findByText('Mostrando 16–16 de 16 versiones')).toBeTruthy()
    expect(peticiones.map((p) => p.params)).toEqual([{ page: 1 }, { page: 2 }])
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('no pagina si hay una sola página', async () => {
    simularApi(() => pagina([version(1)]))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Anterior' })).toBeNull()
  })

  describe('reproducción (HU-15)', () => {
    const urlDeReproduccion = (n: number) => `/api/v1/versions/${version(n).id}/playback-url`

    /** Historial `paginas` y una URL firmada nueva (1, 2, 3…) por cada petición de reproducción. */
    function simularHistorialYUrls(responderHistorial: (page: number) => RespuestaSimulada) {
      let n = 0
      return simularApi(({ url, params }) =>
        url.endsWith('/playback-url')
          ? reproduccionSimulada(++n)
          : responderHistorial((params as { page: number }).page),
      )
    }

    const audios = () => document.querySelectorAll('audio')
    const reproductor = () => screen.queryByRole('region', { name: 'Reproductor' })

    it('ofrece reproducir cada versión sin pedir la URL', async () => {
      const peticiones = simularHistorialYUrls(() =>
        pagina([version(3, { label: 'Master final' }), version(2)]),
      )
      renderHistorial()

      const master = await screen.findByRole('button', { name: 'Reproducir Master final' })
      const v2 = screen.getByRole('button', { name: 'Reproducir v2' })

      // TS-73 §3.4: botón de icono; el nombre sale del aria-label y el title lo repite.
      expect(normalizar(master.textContent).trim()).toBe('')
      expect(master.getAttribute('title')).toBe('Reproducir Master final')
      expect(v2.getAttribute('title')).toBe('Reproducir v2')
      expect(peticiones.map((p) => p.url)).toEqual([URL_HISTORIAL])
      expect(audios()).toHaveLength(0)
    })

    it('reproduce la versión elegida y solo una a la vez', async () => {
      simularReproduccion()
      const peticiones = simularHistorialYUrls(() =>
        pagina([version(3, { label: 'Master final' }), version(2)]),
      )
      const user = renderHistorial()

      await user.click(await screen.findByRole('button', { name: 'Reproducir Master final' }))
      await waitFor(() => expect(audios()[0]?.getAttribute('src')).toBe(urlFirmada(1)))
      expect(within(reproductor() as HTMLElement).getByText('V3 · Master final')).toBeTruthy()

      await user.click(screen.getByRole('button', { name: 'Reproducir v2' }))
      await waitFor(() => expect(audios()[0]?.getAttribute('src')).toBe(urlFirmada(2)))
      expect(audios()).toHaveLength(1)
      expect(within(reproductor() as HTMLElement).getByText('V2')).toBeTruthy()

      await user.click(screen.getByRole('button', { name: 'Reproducir Master final' }))
      await waitFor(() => expect(audios()[0]?.getAttribute('src')).toBe(urlFirmada(3)))
      expect(audios()).toHaveLength(1)

      expect(peticiones.filter((p) => p.url.endsWith('/playback-url')).map((p) => p.url)).toEqual([
        urlDeReproduccion(3),
        urlDeReproduccion(2),
        urlDeReproduccion(3),
      ])
    })

    it('se maneja con el teclado', async () => {
      simularReproduccion()
      const peticiones = simularHistorialYUrls(() =>
        pagina([version(3, { label: 'Master final' }), version(2)]),
      )
      const user = renderHistorial()

      const v2 = await screen.findByRole('button', { name: 'Reproducir v2' })
      // Orden de tabulación: «Reproducir» y «Comparar» de v3 y «Reproducir v2» (la más
      // antigua no tiene «Comparar»).
      await user.tab()
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Reproducir Master final' }),
      )
      await user.tab()
      expect(document.activeElement).toBe(
        screen.getByRole('link', { name: 'Comparar Master final' }),
      )
      await user.tab()
      expect(document.activeElement).toBe(v2)

      await user.keyboard('{Enter}')

      expect(await screen.findByLabelText('Audio de v2')).toBeTruthy()
      expect(peticiones.filter((p) => p.url.endsWith('/playback-url')).map((p) => p.url)).toEqual([
        urlDeReproduccion(2),
      ])
    })

    it('mantiene el reproductor al cambiar de página', async () => {
      simularReproduccion()
      const primera = Array.from({ length: 15 }, (_, i) => version(16 - i))
      const peticiones = simularHistorialYUrls((page) =>
        page === 2
          ? pagina([version(1)], { current_page: 2, last_page: 2, from: 16, to: 16, total: 16 })
          : pagina(primera, { last_page: 2, from: 1, to: 15, total: 16 }),
      )
      const user = renderHistorial()

      await user.click(await screen.findByRole('button', { name: 'Reproducir v16' }))
      await waitFor(() => expect(audios()[0]?.getAttribute('src')).toBe(urlFirmada(1)))

      await user.click(screen.getByRole('button', { name: 'Siguiente' }))

      expect(await screen.findByText('Mostrando 16–16 de 16 versiones')).toBeTruthy()
      expect(audios()).toHaveLength(1)
      expect(audios()[0].getAttribute('src')).toBe(urlFirmada(1))
      expect(within(reproductor() as HTMLElement).getByText('V16')).toBeTruthy()
      expect(peticiones.filter((p) => p.url.endsWith('/playback-url'))).toHaveLength(1)
    })

    it('cada clic en reproducir empieza desde cero', async () => {
      const { play } = simularReproduccion()
      const peticiones = simularHistorialYUrls(() =>
        pagina([version(3, { label: 'Master final' }), version(2)]),
      )
      const user = renderHistorial()
      const audio = () => audios()[0]

      await user.click(await screen.findByRole('button', { name: 'Reproducir Master final' }))
      await waitFor(() => expect(audio()?.getAttribute('src')).toBe(urlFirmada(1)))
      fireEvent.pause(audio())

      // Otra versión: el reproductor nuevo no hereda la pausa del anterior.
      const v2 = screen.getByRole('button', { name: 'Reproducir v2' })
      await user.click(v2)
      await waitFor(() => expect(audio()?.getAttribute('src')).toBe(urlFirmada(2)))
      fireEvent.loadedMetadata(audio())
      expect(play).toHaveBeenCalledTimes(1)

      // Error definitivo y la misma versión de nuevo: reproductor nuevo, sin el error.
      fireEvent.error(audio())
      await waitFor(() => expect(audio()?.getAttribute('src')).toBe(urlFirmada(3)))
      fireEvent.error(audio())
      expect(await screen.findByRole('alert')).toBeTruthy()

      await user.click(v2)
      await waitFor(() => expect(audio()?.getAttribute('src')).toBe(urlFirmada(4)))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(peticiones.filter((p) => p.url.endsWith('/playback-url'))).toHaveLength(4)
    })
  })
})

/* TS-90 — ts-amp-motivo.06, spec frontend TS-90 §4 test 13 (§3.6). */
describe('VersionHistory — motivo (TS-90)', () => {
  it('muestra la categoría junto al título', async () => {
    simularApi(() =>
      pagina([
        version(2, { change_category: 'master', description: 'Master para streaming.' }),
        version(1),
      ]),
    )
    renderHistorial()

    const items = await screen.findAllByRole('listitem')

    expect(within(items[0]).getByText('Master')).toBeTruthy()
    expect(within(items[0]).queryByText('master')).toBeNull()
    expect(within(items[0]).getByText('Master para streaming.')).toBeTruthy()
    for (const categoria of ['Voz', 'Instrumentos', 'Mezcla', 'Master', 'Arreglo', 'Otro']) {
      expect(within(items[1]).queryByText(categoria)).toBeNull()
    }
  })
})

describe('VersionHistory — chequeo técnico (TS-91)', () => {
  it('pinta en cada versión su propia insignia del chequeo', async () => {
    simularApi(() =>
      pagina([
        version(3, { technical_check: chequeo({ true_peak: 'warning', clipping: 'warning' }) }),
        version(2, { technical_check: chequeo() }),
        version(1),
      ]),
    )
    renderHistorial()

    const item = async (titulo: string) =>
      normalizar((await screen.findByText(titulo)).closest('li')?.textContent)

    expect(await item('v3')).toContain('2 advertencias')
    expect(await item('v2')).toContain('Chequeo sin advertencias')
    expect(await item('v1')).toContain('Sin análisis')
  })
})

/*
 * TS-92 — ts-amp-revision.06, spec frontend TS-92 §4 tests 3 a 17.
 * Contrato: spec backend TS-92 §3.4-§3.7. La versión en revisión es v4.
 */
describe('VersionHistory — revisión (TS-92)', () => {
  const URL_REVISION = `/api/v1/versions/${version(4).id}/review`
  const CREADA = '2026-11-30T15:00:00+00:00'
  const GUARDADA = { status: 201, data: { data: { id: 'r1', decision: 'aprobada' } } }

  /** v4 en revisión, v3 superada, v2 con cambios pedidos y v1 aprobada con nota (solo por API). */
  const RONDA = () => [
    version(4),
    version(3, { review_status: 'superada' }),
    version(2, {
      review_status: 'cambios_pedidos',
      review: { decision: 'cambios_pedidos', body: 'La voz sigue tapada.', created_at: CREADA },
    }),
    version(1, {
      review_status: 'aprobada',
      review: { decision: 'aprobada', body: 'Nota por API.', created_at: CREADA },
    }),
  ]

  function comoRol(roles: string[]) {
    vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: roles } }))
  }

  /** El historial cambia tras el primer POST: así se ve si se volvió a pedir. */
  function simularRevision(
    respuestaPost: () => RespuestaSimulada | Promise<RespuestaSimulada>,
    despues = [
      version(4, {
        review_status: 'aprobada',
        review: { decision: 'aprobada', body: null, created_at: CREADA },
      }),
    ],
  ) {
    let posts = 0
    return simularApi((p) => {
      if (p.method === 'POST') {
        posts += 1
        return respuestaPost()
      }
      return pagina(posts > 0 ? despues : [version(4)])
    })
  }

  const posts = (peticiones: { method: string }[]) => peticiones.filter((p) => p.method === 'POST')
  const gets = (peticiones: { method: string }[]) => peticiones.filter((p) => p.method === 'GET')
  const encabezado = () => screen.getByRole('heading', { name: 'Historial de versiones' })
  const tarjeta = async (titulo: string) =>
    (await screen.findByText(titulo)).closest('li') as HTMLElement

  async function abrirAprobacion(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Aprobar v4' }))
    return screen.findByRole('alertdialog', { name: '¿Aprobar v4?' })
  }

  async function abrirCambios(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Pedir cambios en v4' }))
    return screen.findByRole('form', { name: 'Pedir cambios' })
  }

  const campo = () => screen.getByRole('textbox', { name: '¿Qué hay que cambiar?' })

  it('muestra el estado de revisión de cada versión', async () => {
    simularApi(() => pagina(RONDA()))
    renderHistorial()

    const items = await screen.findAllByRole('listitem')
    const textos = items.map((li) => normalizar(li.textContent))

    expect(within(items[0]).getByText('En revisión')).toBeTruthy()
    expect(within(items[1]).getByText('Superada')).toBeTruthy()
    expect(within(items[2]).getByText('Cambios pedidos')).toBeTruthy()
    expect(within(items[3]).getByText('Aprobada')).toBeTruthy()

    // Solo la de cambios pedidos lleva cita, sin nombre (decisión del equipo).
    expect(textos[2]).toContain('Cambios pedidos: «La voz sigue tapada.»')
    for (const i of [0, 1, 3]) expect(textos[i]).not.toContain('«')
    expect(textos[3]).not.toContain('Nota por API.')
  })

  it('el productor no ve acciones de revisión', async () => {
    comoRol(['productor'])
    simularApi(() => pagina(RONDA()))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(screen.queryByRole('button', { name: /Aprobar|Pedir cambios/ })).toBeNull()
  })

  it('el artista solo decide sobre la versión en revisión', async () => {
    comoRol(['artista'])
    simularApi(() => pagina(RONDA()))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(screen.getAllByRole('button', { name: /^Aprobar/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Aprobar v4' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^Pedir cambios/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Pedir cambios en v4' })).toBeTruthy()
  })

  it('aprobar pide confirmación y envía la decisión', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => GUARDADA)
    const user = renderHistorial()

    const dialogo = await abrirAprobacion(user)
    expect(posts(peticiones)).toHaveLength(0)
    expect(normalizar(dialogo.textContent)).toContain('La decisión es definitiva.')

    await user.click(within(dialogo).getByRole('button', { name: 'Aprobar' }))

    // Por `api`: el adaptador simulado solo ve las peticiones del cliente único (test 17).
    await waitFor(() => expect(posts(peticiones)).toHaveLength(1))
    expect(posts(peticiones)[0]).toEqual({
      method: 'POST',
      url: URL_REVISION,
      body: { decision: 'aprobada' },
    })
  })

  it.each(['botón', 'Escape'])('cancelar la aprobación no envía nada (%s)', async (via) => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => GUARDADA)
    const user = renderHistorial()

    const dialogo = await abrirAprobacion(user)
    if (via === 'botón') await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    else await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(posts(peticiones)).toHaveLength(0)
  })

  it('tras decidir, avisa y vuelve a pedir el historial', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => GUARDADA)
    const user = renderHistorial()

    await user.click(within(await abrirAprobacion(user)).getByRole('button', { name: 'Aprobar' }))

    expect((await screen.findByRole('status')).textContent).toBe('Decisión guardada: aprobaste v4.')
    await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
    await waitFor(() =>
      expect(
        within(screen.getByText('v4').closest('li') as HTMLElement).queryByText('Aprobada'),
      ).toBeTruthy(),
    )
    expect(screen.queryByRole('button', { name: /Aprobar|Pedir cambios/ })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(encabezado()))
  })

  it('pedir cambios abre el formulario dentro de la tarjeta', async () => {
    comoRol(['artista'])
    simularRevision(() => GUARDADA)
    const user = renderHistorial()

    const form = await abrirCambios(user)

    expect((await tarjeta('v4')).contains(form)).toBe(true)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Aprobar v4' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir cambios en v4' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(campo()))
    expect(within(form).getByText('0 / 2000')).toBeTruthy()

    await user.type(campo(), 'Más voz 🎵')
    expect(within(form).getByText('9 / 2000')).toBeTruthy()
  })

  it('pedir cambios envía el texto recortado', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => GUARDADA)
    const user = renderHistorial()

    await abrirCambios(user)
    await user.type(campo(), '  Baja las guitarras.  ')
    await user.click(screen.getByRole('button', { name: 'Enviar cambios' }))

    await waitFor(() => expect(posts(peticiones)).toHaveLength(1))
    expect(posts(peticiones)[0]).toEqual({
      method: 'POST',
      url: URL_REVISION,
      body: { decision: 'cambios_pedidos', body: 'Baja las guitarras.' },
    })
    expect((await screen.findByRole('status')).textContent).toBe(
      'Decisión guardada: pediste cambios en v4.',
    )
  })

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
  ])('no envía un cambio vacío (%s)', async (_caso, texto) => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => GUARDADA)
    const user = renderHistorial()

    await abrirCambios(user)
    if (texto) await user.type(campo(), texto)
    await user.click(screen.getByRole('button', { name: 'Enviar cambios' }))

    expect(await screen.findByText('Escribe qué hay que cambiar.')).toBeTruthy()
    expect(campo().getAttribute('aria-invalid')).toBe('true')
    expect(posts(peticiones)).toHaveLength(0)
  })

  it('cancelar descarta el texto y devuelve el foco', async () => {
    comoRol(['artista'])
    simularRevision(() => GUARDADA)
    const user = renderHistorial()

    await abrirCambios(user)
    await user.type(campo(), 'Algo')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('form', { name: 'Pedir cambios' })).toBeNull()
    const abrir = screen.getByRole('button', { name: 'Pedir cambios en v4' })
    await waitFor(() => expect(document.activeElement).toBe(abrir))

    await abrirCambios(user)
    expect((campo() as HTMLTextAreaElement).value).toBe('')
  })

  it('pinta el 422 del texto en su campo', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() =>
      problema(422, 'VALIDATION_ERROR', { errors: { body: ['Mensaje del servidor.'] } }),
    )
    const user = renderHistorial()

    await abrirCambios(user)
    await user.type(campo(), 'Baja las guitarras.')
    await user.click(screen.getByRole('button', { name: 'Enviar cambios' }))

    expect(await screen.findByText('Mensaje del servidor.')).toBeTruthy()
    expect(screen.getByRole('form', { name: 'Pedir cambios' })).toBeTruthy()
    expect(gets(peticiones)).toHaveLength(1)
  })

  it.each([
    [
      '422 errors.version',
      () =>
        problema(422, 'VALIDATION_ERROR', {
          errors: { version: ['Mensaje de ronda del servidor.'] },
        }),
      'Mensaje de ronda del servidor.',
    ],
    ['404', () => problema(404, 'RESOURCE_NOT_FOUND'), 'Esta versión ya no está disponible.'],
  ])('una ronda cerrada avisa y refresca (%s)', async (_caso, respuesta, texto) => {
    comoRol(['artista'])
    const peticiones = simularRevision(respuesta, [
      version(5),
      version(4, { review_status: 'superada' }),
    ])
    const user = renderHistorial()

    await user.click(within(await abrirAprobacion(user)).getByRole('button', { name: 'Aprobar' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(texto))
    await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
    await waitFor(() =>
      expect(
        within(screen.getByText('v4').closest('li') as HTMLElement).queryByText('Superada'),
      ).toBeTruthy(),
    )
    expect(screen.queryByRole('button', { name: 'Aprobar v4' })).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(encabezado()))
  })

  it.each([
    ['500', () => problema(500, 'INTERNAL_ERROR')],
    ['red', (): RespuestaSimulada => 'error de red'],
    [
      '422 de otro campo',
      () => problema(422, 'VALIDATION_ERROR', { errors: { decision: ['Mal.'] } }),
    ],
    ['404 con otro code', () => problema(404, 'ROUTE_NOT_FOUND')],
  ])('un error cualquiera deja reintentar (%s)', async (_caso, respuesta) => {
    comoRol(['artista'])
    const peticiones = simularRevision(respuesta)
    const user = renderHistorial()

    await user.click(within(await abrirAprobacion(user)).getByRole('button', { name: 'Aprobar' }))

    const v4 = await tarjeta('v4')
    await waitFor(() =>
      expect(within(v4).getByRole('alert').textContent).toContain(
        'No se pudo guardar tu decisión. Inténtalo de nuevo.',
      ),
    )
    expect(screen.queryByText('Esta versión ya no está disponible.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Aprobar v4' })).toBeTruthy()
    expect(gets(peticiones)).toHaveLength(1)
  })

  it('un error en el formulario conserva el texto', async () => {
    comoRol(['artista'])
    simularRevision(() => problema(500, 'INTERNAL_ERROR'))
    const user = renderHistorial()

    await abrirCambios(user)
    await user.type(campo(), 'Baja las guitarras.')
    await user.click(screen.getByRole('button', { name: 'Enviar cambios' }))

    const v4 = await tarjeta('v4')
    await waitFor(() =>
      expect(within(v4).getByRole('alert').textContent).toContain(
        'No se pudo guardar tu decisión. Inténtalo de nuevo.',
      ),
    )
    expect((campo() as HTMLTextAreaElement).value).toBe('Baja las guitarras.')
  })

  it('el aviso se borra al cambiar de página', async () => {
    comoRol(['artista'])
    let decidida = false
    simularApi((p) => {
      if (p.method === 'POST') {
        decidida = true
        return GUARDADA
      }
      const lista = decidida ? [version(4, { review_status: 'aprobada' })] : [version(4)]
      return pagina(lista, { last_page: 2, to: 1, total: 2 })
    })
    const user = renderHistorial()

    await user.click(within(await abrirAprobacion(user)).getByRole('button', { name: 'Aprobar' }))
    expect(await screen.findByRole('status')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('el aviso se borra al empezar otra decisión', async () => {
    comoRol(['artista'])
    // v4 ya no está en revisión; tras el refresco, v5 sí, y su aprobación queda pendiente.
    let posts = 0
    simularApi((p) => {
      if (p.method === 'POST') {
        posts += 1
        return posts === 1
          ? problema(422, 'VALIDATION_ERROR', { errors: { version: ['Ronda cerrada.'] } })
          : new Promise<RespuestaSimulada>(() => {})
      }
      return pagina(
        posts > 0 ? [version(5), version(4, { review_status: 'superada' })] : [version(4)],
      )
    })
    const user = renderHistorial()

    await user.click(within(await abrirAprobacion(user)).getByRole('button', { name: 'Aprobar' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Ronda cerrada.'))

    await user.click(await screen.findByRole('button', { name: 'Aprobar v5' }))
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Aprobar v5?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Aprobar' }))

    await waitFor(() => expect(screen.queryByText('Ronda cerrada.')).toBeNull())
  })

  it('bloquea los botones mientras envía (aprobar)', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => new Promise<RespuestaSimulada>(() => {}))
    const user = renderHistorial()

    const dialogo = await abrirAprobacion(user)
    const aprobar = within(dialogo).getByRole('button', { name: 'Aprobar' })
    await user.click(aprobar)

    await waitFor(() => expect((aprobar as HTMLButtonElement).disabled).toBe(true))
    fireEvent.click(aprobar)
    expect(posts(peticiones)).toHaveLength(1)
  })

  it('bloquea los botones mientras envía (pedir cambios)', async () => {
    comoRol(['artista'])
    const peticiones = simularRevision(() => new Promise<RespuestaSimulada>(() => {}))
    const user = renderHistorial()

    await abrirCambios(user)
    await user.type(campo(), 'Baja las guitarras.')
    const enviar = screen.getByRole('button', { name: 'Enviar cambios' })
    await user.click(enviar)

    await waitFor(() => expect((enviar as HTMLButtonElement).disabled).toBe(true))
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveProperty('disabled', true)
    fireEvent.click(enviar)
    expect(posts(peticiones)).toHaveLength(1)
  })
})

describe('VersionHistory — comparar (TS-93)', () => {
  const enlaces = () => screen.queryAllByRole('link', { name: /^Comparar/ })

  it('ofrece Comparar en cada versión salvo la más antigua', async () => {
    simularApi(() => pagina([version(3), version(2), version(1)]))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(enlaces()).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Comparar v3' }).getAttribute('href')).toBe(
      `/canciones/${SONG_ID}/comparar?b=${version(3).id}`,
    )
    expect(screen.queryByRole('link', { name: 'Comparar v1' })).toBeNull()

    // La última de una página que no es la última sí tiene otra más antigua.
    cleanup()
    const primera = Array.from({ length: 15 }, (_, i) => version(16 - i))
    simularApi(() => pagina(primera, { last_page: 2, from: 1, to: 15, total: 16 }))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(enlaces()).toHaveLength(15)
    expect(screen.getByRole('link', { name: 'Comparar v2' })).toBeTruthy()
  })

  it('sin una segunda versión no hay Comparar', async () => {
    simularApi(() => pagina([version(1)]))
    renderHistorial()

    await screen.findAllByRole('listitem')
    expect(enlaces()).toHaveLength(0)
  })
})

describe('VersionHistory — fidelidad visual (TS-73)', () => {
  const tarjeta = (nombre: string) =>
    screen.getByRole('button', { name: `Reproducir ${nombre}` }).closest('li') as HTMLElement

  it('cada tarjeta muestra el formato y la duración', async () => {
    simularApi(() =>
      pagina([
        version(2, { content_type: 'audio/wav', duration_ms: 213450 }),
        version(1, { content_type: 'audio/mpeg', duration_ms: null }),
      ]),
    )
    renderHistorial()
    await screen.findByRole('button', { name: 'Reproducir v2' })

    const v2 = tarjeta('v2')
    expect(within(v2).getByText('WAV')).toBeTruthy()
    expect(within(v2).getByText('3:33')).toBeTruthy()

    // Sin duración no se pinta ningún «m:ss» ni «null».
    const v1 = tarjeta('v1')
    expect(within(v1).getByText('MP3')).toBeTruthy()
    expect(within(v1).queryByText(/^\d+:\d{2}$/)).toBeNull()
    expect(v1.textContent).not.toContain('null')
  })

  it('marca la versión que suena', async () => {
    simularReproduccion()
    let n = 0
    simularApi(({ url }) =>
      url.endsWith('/playback-url') ? reproduccionSimulada(++n) : pagina([version(3), version(2)]),
    )
    const user = renderHistorial()
    await screen.findByRole('button', { name: 'Reproducir v3' })

    // Antes de reproducir, ninguna está marcada.
    expect(tarjeta('v3').getAttribute('aria-current')).toBeNull()
    expect(tarjeta('v2').getAttribute('aria-current')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Reproducir v2' }))
    expect(tarjeta('v2').getAttribute('aria-current')).toBe('true')
    expect(tarjeta('v3').getAttribute('aria-current')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Reproducir v3' }))
    expect(tarjeta('v3').getAttribute('aria-current')).toBe('true')
    expect(tarjeta('v2').getAttribute('aria-current')).toBeNull()
  })

  it('cierra el reproductor', async () => {
    simularReproduccion()
    let n = 0
    simularApi(({ url }) =>
      url.endsWith('/playback-url') ? reproduccionSimulada(++n) : pagina([version(3), version(2)]),
    )
    const user = renderHistorial()

    await user.click(await screen.findByRole('button', { name: 'Reproducir v2' }))
    await waitFor(() => expect(document.querySelector('audio')).not.toBeNull())

    await user.click(screen.getByRole('button', { name: 'Cerrar reproductor' }))

    expect(screen.queryByRole('region', { name: 'Reproductor' })).toBeNull()
    expect(document.querySelector('audio')).toBeNull()
    expect(document.querySelector('[aria-current]')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Historial de versiones' }),
    )
  })

  it.each([
    [1, '1 versión'],
    [16, '16 versiones'],
  ])('la cabecera cuenta las versiones (%i)', async (total, texto) => {
    simularApi(() => pagina([version(total)], { total }))
    renderHistorial()

    expect(await screen.findByText(texto)).toBeTruthy()
  })
})

// TS-74 — spec frontend TS-74 §4.2 (cierre) y §4 tests 9 y 10 (§3.8, la tarjeta abre en pausa).
describe('VersionHistory — comentarios (TS-74)', () => {
  const urlsPedidas = (peticiones: { url: string }[]) =>
    peticiones.filter((p) => p.url.endsWith('/playback-url'))

  it('la tarjeta abre la versión en pausa', async () => {
    vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: ['productor'] } }))
    const { play } = simularReproduccion()
    let n = 0
    const peticiones = simularApi(({ url }) => {
      if (url.endsWith('/playback-url')) return reproduccionSimulada(++n)
      if (url.endsWith('/comments')) return listaDeComentarios([])
      return pagina([version(3), version(2)])
    })
    const user = renderHistorial()

    await user.click(await screen.findByText('v2'))
    await waitFor(() =>
      expect(document.querySelector('audio')?.getAttribute('src')).toBe(urlFirmada(1)),
    )
    fireEvent.loadedMetadata(document.querySelector('audio') as HTMLAudioElement)

    const reproductor = screen.getByRole('region', { name: 'Reproductor' })
    expect(within(reproductor).getByText('V2')).toBeTruthy()
    expect(within(reproductor).getByRole('button', { name: 'Reproducir' })).toBeTruthy()
    expect(play).not.toHaveBeenCalled()

    // La misma tarjeta otra vez no reinicia el reproductor.
    await user.click(screen.getByText('v2'))
    expect(urlsPedidas(peticiones)).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Reproducir v2' }))
    await waitFor(() =>
      expect(document.querySelector('audio')?.getAttribute('src')).toBe(urlFirmada(2)),
    )
    fireEvent.loadedMetadata(document.querySelector('audio') as HTMLAudioElement)
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('los controles de la tarjeta no la abren', async () => {
    vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: ['artista'] } }))
    const peticiones = simularApi(() => pagina([version(4)]))
    const user = renderHistorial()

    await user.click(await screen.findByRole('button', { name: 'Pedir cambios en v4' }))
    await user.click(screen.getByRole('textbox', { name: '¿Qué hay que cambiar?' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    // El diálogo vive en un portal: sus clics no deben subir a la tarjeta, ni
    // siquiera los que no caen en un control.
    await user.click(screen.getByRole('button', { name: 'Aprobar v4' }))
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Aprobar v4?' })
    await user.click(within(dialogo).getByRole('heading', { name: '¿Aprobar v4?' }))
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('region', { name: 'Reproductor' })).toBeNull()
    expect(urlsPedidas(peticiones)).toHaveLength(0)
  })

  it('al cerrar el reproductor también se van los comentarios', async () => {
    vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: ['productor'] } }))
    simularReproduccion()
    let n = 0
    simularApi(({ url }) => {
      if (url.endsWith('/playback-url')) return reproduccionSimulada(++n)
      if (url.endsWith('/comments')) return listaDeComentarios([])
      return pagina([version(3), version(2)])
    })
    const user = renderHistorial()

    await user.click(await screen.findByRole('button', { name: 'Reproducir v2' }))
    expect(await screen.findByRole('region', { name: 'Comentarios' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Cerrar reproductor' }))

    expect(screen.queryByRole('region', { name: 'Reproductor' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Comentarios' })).toBeNull()
  })
})
