import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import CommentTimeline from '@/routes/comments/CommentTimeline'
import type { Version } from '@/routes/versions/versionSchema'
import { problema, restaurarApi, simularApi, type RespuestaSimulada } from '@/test/api'
import { comentarioListado, listaDeComentarios } from '@/test/comentarios'

/*
 * TS-29 (HU-18) — ts-18.06, spec frontend HU-18 §4.1 tests 9 a 12 (§3.6).
 *
 * TS-30 (HU-19) — ts-19.06, spec frontend HU-19 §4.1 tests 5 y 6 (§3.4): los
 * marcadores pasan a ser botones que saltan; el #6 sustituye al #10 de HU-18.
 *
 * TS-74 — ts-45.03, spec frontend TS-74 §4.1: la barra queda solo con los
 * marcadores; el avance y la pista pasan al reproductor (VersionPlayer, test 4).
 * Test 7 (§3.3): estado escuchado o pendiente de cada marcador. Test 11
 * (§3.9): el globo con los comentarios del marcador.
 *
 * Se busca por data-testid (spec HU-18 §5): comment-timeline (capa de
 * marcadores) y comment-marker (cada grupo, en style.left).
 */
const VERSION: Version = {
  id: '9d3e0000-0000-4000-8000-000000000003',
  song_id: '9d3d7b63-2a3c-4d4e-9f5a-6b7c8d9e0f1a',
  version_number: 3,
  label: 'Master final',
  description: null,
  change_category: null,
  content_type: 'audio/wav',
  size_bytes: 48211200,
  duration_ms: 100000,
  upload_status: 'verificada',
  verified_at: '2026-11-03T14:05:02+00:00',
  created_at: '2026-11-03T14:03:11+00:00',
  updated_at: '2026-11-03T14:05:02+00:00',
  analysis: null,
  technical_check: null,
  review_status: 'en_revision',
  review: null,
}

afterEach(() => {
  cleanup()
  restaurarApi()
})

function renderBarra(version: Version = VERSION, positionMs = 0) {
  const onSeek = vi.fn()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <CommentTimeline version={version} positionMs={positionMs} onSeek={onSeek} />
    </QueryClientProvider>,
  )

  return { onSeek, user: userEvent.setup() }
}

/** Responde con un comentario en cada marca dada. */
function simularMarcas(marcas: number[]) {
  return simularApi(() =>
    listaDeComentarios(marcas.map((timestamp_ms) => comentarioListado({ timestamp_ms }))),
  )
}

const barra = () => screen.queryByTestId('comment-timeline')
const marcadores = () => screen.queryAllByTestId('comment-marker')

/** Deja que una petición ya resuelta llegue a pintarse. */
async function asentar() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

describe('CommentTimeline', () => {
  it('pinta un marcador por comentario', async () => {
    simularMarcas([0, 25000, 100000])
    renderBarra()

    await waitFor(() => expect(marcadores()).toHaveLength(3))

    expect(marcadores().map((m) => m.style.left)).toEqual(['0%', '25%', '100%'])
    expect(marcadores().map((m) => m.textContent)).toEqual(['', '', ''])
    expect(screen.queryByTestId('comment-progress')).toBeNull()
  })

  it('los marcadores se enfocan con el teclado', async () => {
    simularMarcas([0, 25000, 100000])
    const { user } = renderBarra()

    await waitFor(() => expect(marcadores()).toHaveLength(3))

    expect(screen.getAllByRole('button')).toEqual(marcadores())
    for (const marcador of marcadores()) {
      expect(marcador.tagName).toBe('BUTTON')
      expect(marcador.closest('[aria-hidden="true"]')).toBeNull()

      await user.tab()
      expect(document.activeElement).toBe(marcador)
    }
  })

  it('los marcadores son botones que saltan', async () => {
    simularMarcas([0, 10000, 10500, 50000])
    const { onSeek, user } = renderBarra()

    await waitFor(() => expect(marcadores()).toHaveLength(3))

    const casos: [string, number][] = [
      ['Ir al comentario en 0:00', 0],
      ['Ir a los 2 comentarios desde 0:10', 10000],
      ['Ir al comentario en 0:50', 50000],
    ]
    for (const [nombre, ms] of casos) {
      await user.click(screen.getByRole('button', { name: nombre }))
      expect(onSeek).toHaveBeenLastCalledWith(ms)
    }
    expect(onSeek).toHaveBeenCalledTimes(3)
  })

  it('marca los comentarios ya escuchados', async () => {
    simularMarcas([0, 25000, 50000])
    renderBarra(VERSION, 25000)

    await waitFor(() => expect(marcadores()).toHaveLength(3))

    expect(marcadores().map((m) => m.dataset.state)).toEqual(['played', 'played', 'upcoming'])
    // La etiqueta con el segundo va justo después de su marcador, oculta al lector.
    expect(marcadores().map((m) => m.nextElementSibling?.textContent)).toEqual([
      '0:00',
      '0:25',
      '0:50',
    ])
    expect(marcadores()[0].nextElementSibling?.getAttribute('aria-hidden')).toBe('true')
  })

  it('el marcador abre el globo con sus comentarios', async () => {
    simularApi(() =>
      listaDeComentarios([
        comentarioListado({ timestamp_ms: 10000, body: 'Sube la voz' }),
        comentarioListado({ timestamp_ms: 10500, body: 'Baja el bajo' }),
        comentarioListado({ timestamp_ms: 50000, body: 'Corta el final' }),
      ]),
    )
    const { onSeek, user } = renderBarra()

    const grupo = await screen.findByRole('button', { name: 'Ir a los 2 comentarios desde 0:10' })
    await user.click(grupo)

    expect(onSeek).toHaveBeenCalledWith(10000)
    const globo = await screen.findByRole('dialog', { name: '0:10 · 2 comentarios' })
    expect(within(globo).getByText('Sube la voz')).toBeTruthy()
    expect(within(globo).getByText('Baja el bajo')).toBeTruthy()
    expect(within(globo).queryByText('Corta el final')).toBeNull()
    expect(within(globo).getAllByText('0:10')).toHaveLength(2)

    await user.click(within(globo).getByRole('button', { name: 'Cerrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(grupo))
  })

  it('agrupa los marcadores cercanos', async () => {
    simularMarcas([1000, 1500, 50000])
    renderBarra()

    await waitFor(() => expect(marcadores()).toHaveLength(2))

    expect(marcadores().map((m) => [m.style.left, m.textContent])).toEqual([
      ['1%', '2'],
      ['50%', ''],
    ])
  })

  it('sin duración no hay barra', async () => {
    simularMarcas([1000])
    renderBarra({ ...VERSION, duration_ms: null })
    await asentar()

    expect(barra()).toBeNull()
    expect(marcadores()).toHaveLength(0)
  })

  it('sin datos hay capa y no hay marcadores (cargando)', async () => {
    simularApi(() => new Promise<RespuestaSimulada>(() => {}))
    renderBarra()
    await asentar()

    expect(barra()).not.toBeNull()
    expect(marcadores()).toHaveLength(0)
  })

  it('sin datos hay capa y no hay marcadores (error)', async () => {
    const peticiones = simularApi(() => problema(500, 'INTERNAL_ERROR'))
    renderBarra()

    await waitFor(() => expect(peticiones).toHaveLength(1))
    await asentar()

    expect(barra()).not.toBeNull()
    expect(marcadores()).toHaveLength(0)
  })
})
