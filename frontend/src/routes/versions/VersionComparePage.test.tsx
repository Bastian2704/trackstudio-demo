import { useAuth0 } from '@auth0/auth0-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import VersionComparePage from '@/routes/versions/VersionComparePage'
import type { Version } from '@/routes/versions/versionSchema'
import { pagina, restaurarApi, simularApi, type PeticionRegistrada } from '@/test/api'
import { analisisGuardado } from '@/test/analisis'
import { contextoAuth0 } from '@/test/auth0'
import { simularReproduccion } from '@/test/audio'
import { idDeVersion, respuestaDeSeries, SONG_ID, versionVerificada } from '@/test/versiones'

/*
 * TS-93 — ts-amp-ab.06, spec frontend TS-93 §4.3 tests 13 a 19 y 34 (§3.4).
 *
 * Contratos: GET /api/v1/songs/{song} (HU-10), GET …/songs/{song}/versions
 * paginado (backend HU-14 §3.7), playback-url (HU-16), series (backend TS-93
 * §3.3) y POST …/versions/{version}/review (backend TS-92 §3.4). El par A/B
 * vive en la URL: `Ubicacion` la expone para comprobarla.
 *
 * El claim de rol se lee al importar useRole: vi.hoisted lo fija antes de los
 * imports. Por defecto no hay usuario.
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

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({}))
})

const URL_HISTORIAL = `/api/v1/songs/${SONG_ID}/versions`
const CANCION = {
  id: SONG_ID,
  production_id: '9d3c0000-0000-4000-8000-000000000001',
  name: 'Stellar Drift',
  status: 'en_progreso',
  position: 1,
  created_at: '2026-10-01T12:00:00+00:00',
  updated_at: '2026-10-01T12:00:00+00:00',
}

function comoRol(roles: string[]) {
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: roles } }))
}

/** Responde el historial paginado `paginas`; tras el primer POST, `despues`. */
function simularComparacion(paginas: Version[][], despues: Version[][] = paginas) {
  let decidido = false
  const total = paginas.flat().length

  return simularApi(({ method, url, params }) => {
    if (method === 'POST') {
      decidido = true
      return { status: 201, data: { data: { id: 'r1', decision: 'aprobada' } } }
    }
    if (url === `/api/v1/songs/${SONG_ID}`) return { status: 200, data: { data: CANCION } }
    if (url === URL_HISTORIAL) {
      const page = (params as { page: number }).page
      const lista = (decidido ? despues : paginas)[page - 1]
      const desde = paginas.slice(0, page - 1).flat().length + 1
      return pagina(lista, {
        current_page: page,
        last_page: paginas.length,
        from: desde,
        to: desde + lista.length - 1,
        total,
      })
    }

    const version = paginas.flat().find((v) => url.includes(v.id)) as Version
    if (url.endsWith('/series')) return respuestaDeSeries(version, null)
    return {
      status: 200,
      data: {
        data: { url: `https://s3.test/${version.id}.wav`, expires_at: '2026-12-01T20:00:00+00:00' },
      },
    }
  })
}

function Ubicacion() {
  return <output data-testid="ubicacion">{useLocation().search}</output>
}

function renderComparacion(busqueda: string) {
  simularReproduccion()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/canciones/${SONG_ID}/comparar${busqueda}`]}>
        <Routes>
          <Route
            path="/canciones/:id/comparar"
            element={
              <>
                <VersionComparePage />
                <Ubicacion />
              </>
            }
          />
          <Route path="/canciones/:id" element={<p>Historial simulado</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return userEvent.setup()
}

const selector = (nombre: 'A · antes' | 'B · después') =>
  screen.getByRole<HTMLSelectElement>('combobox', { name: nombre })
const paginasPedidas = (peticiones: PeticionRegistrada[]) =>
  peticiones.filter((p) => p.url === URL_HISTORIAL).map((p) => p.params)

describe('VersionComparePage', () => {
  it('por defecto compara la elegida con la anterior, aunque esté en otra página', async () => {
    const primera = Array.from({ length: 15 }, (_, i) => versionVerificada(16 - i))
    const peticiones = simularComparacion([primera, [versionVerificada(1)]])
    renderComparacion(`?b=${idDeVersion(2)}`)

    await waitFor(() => expect(selector('B · después').value).toBe(idDeVersion(2)))
    expect(selector('A · antes').value).toBe(idDeVersion(1))
    expect(paginasPedidas(peticiones)).toEqual([{ page: 1 }, { page: 2 }])
    expect(screen.getByRole('heading', { level: 1, name: 'Comparar versiones' })).toBeTruthy()
    expect(screen.getByText(/«Stellar Drift»/)).toBeTruthy()
  })

  it('cambiar un selector actualiza la URL y no ofrece la otra versión', async () => {
    const peticiones = simularComparacion([[3, 2, 1].map((n) => versionVerificada(n))])
    const user = renderComparacion(`?b=${idDeVersion(3)}`)

    await waitFor(() => expect(selector('A · antes').value).toBe(idDeVersion(2)))
    expect(within(selector('A · antes')).queryByRole('option', { name: /^v3/ })).toBeNull()

    await user.selectOptions(selector('A · antes'), idDeVersion(1))

    const busqueda = new URLSearchParams(screen.getByTestId('ubicacion').textContent ?? '')
    expect(busqueda.get('a')).toBe(idDeVersion(1))
    expect(busqueda.get('b')).toBe(idDeVersion(3))
    expect(within(selector('B · después')).queryByRole('option', { name: /^v1/ })).toBeNull()
    await waitFor(() =>
      expect(peticiones.map((p) => p.url)).toContain(`/api/v1/versions/${idDeVersion(1)}/series`),
    )
  })

  it('muestra el motivo de B', async () => {
    simularComparacion([
      [
        versionVerificada(3, { change_category: 'mezcla', description: 'Subí la voz.' }),
        versionVerificada(2, { change_category: 'master', description: 'Motivo de A.' }),
      ],
    ])
    renderComparacion(`?b=${idDeVersion(3)}`)

    expect(await screen.findByText('Qué cambió en v3')).toBeTruthy()
    expect(screen.getByText('Mezcla')).toBeTruthy()
    expect(screen.getByText('Subí la voz.')).toBeTruthy()
    expect(screen.queryByText('Motivo de A.')).toBeNull()

    cleanup()
    simularComparacion([[versionVerificada(2), versionVerificada(1)]])
    renderComparacion(`?b=${idDeVersion(2)}`)

    expect(await screen.findByText('Qué cambió en v2')).toBeTruthy()
    expect(screen.getByText('Sin motivo registrado.')).toBeTruthy()
  })

  it('muestra las diferencias globales de B frente a A', async () => {
    const conAnalisis = (n: number, lufs: number, pico: number, duracion: number) =>
      versionVerificada(n, {
        duration_ms: duracion,
        analysis: analisisGuardado({ integrated_lufs: lufs, true_peak_dbtp: pico }),
      })
    simularComparacion([[conAnalisis(3, -13.4, -1.2, 222000), conAnalisis(2, -14.6, -0.3, 221000)]])
    renderComparacion(`?b=${idDeVersion(3)}`)

    expect(await screen.findByText('Diferencias globales · B frente a A')).toBeTruthy()
    for (const texto of [
      '−14,6 → −13,4 LUFS',
      'B sube 1,2 LU',
      '−0,3 → −1,2 dBTP',
      'B baja 0,9 dB',
      '3:41 → 3:42',
      'B dura 1 s más',
    ]) {
      expect(screen.getByText(texto)).toBeTruthy()
    }

    cleanup()
    simularComparacion([
      [conAnalisis(3, -13.4, -1.2, 222000), versionVerificada(2, { duration_ms: 221000 })],
    ])
    renderComparacion(`?b=${idDeVersion(3)}`)

    await screen.findByText('Diferencias globales · B frente a A')
    expect(screen.getAllByText('—')).toHaveLength(2)
    expect(screen.getByText('3:41 → 3:42')).toBeTruthy()
  })

  it('el artista decide sobre B en revisión', async () => {
    comoRol(['artista'])
    const enRevision = versionVerificada(3, { review_status: 'en_revision' })
    const aprobada = versionVerificada(3, {
      review_status: 'aprobada',
      review: { decision: 'aprobada', body: null, created_at: '2026-12-01T15:00:00+00:00' },
    })
    const peticiones = simularComparacion(
      [[enRevision, versionVerificada(2)]],
      [[aprobada, versionVerificada(2)]],
    )
    const user = renderComparacion(`?b=${idDeVersion(3)}`)

    expect(await screen.findByRole('heading', { name: 'Decisión sobre v3' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pedir cambios en v3' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Aprobar v3' }))
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Aprobar v3?' })
    await user.click(within(dialogo).getByRole('button', { name: 'Aprobar' }))

    await waitFor(() =>
      expect(peticiones.filter((p) => p.method === 'POST')).toEqual([
        {
          method: 'POST',
          url: `/api/v1/versions/${idDeVersion(3)}/review`,
          body: { decision: 'aprobada' },
        },
      ]),
    )
    await waitFor(() => expect(paginasPedidas(peticiones)).toHaveLength(2))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Aprobar v3' })).toBeNull())

    const encabezado = screen.getByRole('heading', { name: 'Decisión sobre v3' })
    await waitFor(() => expect(document.activeElement).toBe(encabezado))
    expect(
      screen
        .getAllByRole('status')
        .some((s) => s.textContent === 'Decisión guardada: aprobaste v3.'),
    ).toBe(true)
  })

  it('no ofrece decidir al productor ni sobre B fuera de revisión', async () => {
    comoRol(['productor'])
    simularComparacion([
      [versionVerificada(3, { review_status: 'en_revision' }), versionVerificada(2)],
    ])
    renderComparacion(`?b=${idDeVersion(3)}`)

    await screen.findByText('Qué cambió en v3')
    expect(screen.queryByRole('button', { name: 'Aprobar v3' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Decisión sobre v3' })).toBeNull()

    cleanup()
    comoRol(['artista'])
    simularComparacion([
      [versionVerificada(3, { review_status: 'aprobada' }), versionVerificada(2)],
    ])
    renderComparacion(`?b=${idDeVersion(3)}`)

    await screen.findByText('Qué cambió en v3')
    expect(screen.queryByRole('button', { name: 'Aprobar v3' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Decisión sobre v3' })).toBeNull()
  })

  it('el enlace de vuelta lleva a la página de la canción de cada rol', async () => {
    comoRol(['productor'])
    simularComparacion([[versionVerificada(2), versionVerificada(1)]])
    renderComparacion('')

    await screen.findByText('Qué cambió en v2')
    expect(screen.getByRole('link', { name: 'Volver al historial' }).getAttribute('href')).toBe(
      `/canciones/${SONG_ID}/editar`,
    )

    cleanup()
    comoRol(['artista'])
    simularComparacion([[versionVerificada(2), versionVerificada(1)]])
    renderComparacion('')

    await screen.findByText('Qué cambió en v2')
    expect(screen.getByRole('link', { name: 'Volver al historial' }).getAttribute('href')).toBe(
      `/canciones/${SONG_ID}`,
    )
  })

  it('avisa si no hay dos versiones', async () => {
    simularComparacion([[versionVerificada(1)]])
    renderComparacion('')

    expect(
      await screen.findByText('Hacen falta dos versiones verificadas para comparar.'),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver al historial' }).getAttribute('href')).toBe(
      `/canciones/${SONG_ID}`,
    )
    expect(document.querySelector('audio')).toBeNull()
  })
})
