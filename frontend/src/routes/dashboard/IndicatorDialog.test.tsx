import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { IndicatorId, PeriodType } from '@/routes/dashboard/dashboardApi'
import KpiSection from '@/routes/dashboard/KpiSection'
import { problema, restaurarApi, type PeticionRegistrada } from '@/test/api'
import {
  conTexto,
  detalle,
  DOCE_RESPUESTAS,
  kpis,
  peticionesA,
  periodoDe,
  PIE_MES,
  retener,
  semana,
  simularDashboard,
  simularResizeObserver,
  sinDatos,
  TITULOS,
  URL_DETALLE,
  type OpcionesDashboard,
} from '@/test/kpis'

/*
 * TS-105 — ts-dash1.07, spec frontend TS-105 §4 tests 17 a 23: modal ⓘ de cada
 * KPI. Renderiza `KpiSection` para tener el botón ⓘ y comprobar a dónde vuelve
 * el foco.
 *
 * Contrato de GET /api/v1/dashboard/indicators/{id}: spec backend TS-105 §3.5.
 *
 * TS-108 — ts-dash4.07: test 26, los 6 valores de la tendencia. Tras la review
 * del PR, test 27: el periodo actual de la lista coincide con la cifra grande.
 */
beforeEach(() => {
  simularResizeObserver()
})

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.unstubAllGlobals()
})

function renderKpis(period: PeriodType = 'month', opciones: OpcionesDashboard = {}) {
  const peticiones = simularDashboard(opciones)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <KpiSection period={period} />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

function conDetalle(id: IndicatorId, cambios: Record<string, unknown>) {
  return (peticion: PeticionRegistrada) => ({
    status: 200,
    data: { data: detalle(id, cambios, periodoDe(peticion)) },
  })
}

function botonInfo(id: IndicatorId) {
  return screen.findByRole('button', { name: `Cómo sale «${TITULOS[id]}»` })
}

async function abrir(user: UserEvent, id: IndicatorId) {
  const boton = await botonInfo(id)
  await user.click(boton)
  const dialogo = await screen.findByRole('dialog', { name: TITULOS[id] })
  return { boton, dialogo }
}

/** Espera a que el detalle cargue: «Qué mide» solo sale con los datos. */
async function abrirCargado(user: UserEvent, id: IndicatorId) {
  const abierto = await abrir(user, id)
  await within(abierto.dialogo).findByRole('heading', { level: 3, name: 'Qué mide' })
  return abierto
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

/** Los pares periodo y valor de «Últimos 6 meses» o «Últimas 6 semanas». */
function valoresDeLista(dialogo: HTMLElement, titulo: string) {
  const lista = within(dialogo)
    .getByRole('heading', { level: 3, name: titulo })
    .parentElement?.querySelector('dl')
  return Array.from(lista?.querySelectorAll('dt') ?? [], (dt) => [
    normalizar(dt.textContent),
    normalizar(dt.nextElementSibling?.textContent ?? ''),
  ])
}

const SIN_VALOR = { value: null, hits: null, variation: null, inputs: 0, contributors: [] }

describe('TS-105 · IndicatorDialog', () => {
  it('el ⓘ abre el detalle con lo que dio el número', async () => {
    // El valor de /kpis difiere del detalle: el modal pinta el del detalle.
    const peticiones = renderKpis('month', {
      kpis: {
        status: 200,
        data: { data: kpis({}, { artist_response_time: { value: 29.9, variation: 3.9 } }) },
      },
    })
    const user = userEvent.setup()

    await botonInfo('artist_response_time')
    expect(peticionesA(peticiones, URL_DETALLE)).toEqual([])

    const { dialogo } = await abrirCargado(user, 'artist_response_time')

    expect(peticionesA(peticiones, URL_DETALLE)).toEqual([
      {
        method: 'GET',
        url: '/api/v1/dashboard/indicators/artist_response_time',
        body: undefined,
        params: { period: 'month' },
      },
    ])
    const modal = within(dialogo)
    expect(modal.getByText('Este mes · diciembre, del 1 al 14')).toBeTruthy()
    expect(
      modal.getByText(
        'Cuánto tarda el artista en aprobar o pedir cambios desde que subes una versión. Solo cuenta las respuestas de este mes; la de «Todas las producciones» cuenta desde el inicio.',
      ),
    ).toBeTruthy()
    expect(modal.getByRole('heading', { level: 3, name: 'Cómo sale el número' })).toBeTruthy()
    expect(modal.getByText(conTexto('Promedio de las 12 respuestas de este mes.'))).toBeTruthy()

    const texto = normalizar(dialogo.textContent)
    expect(texto).toContain('31,4 h')
    expect(texto).toContain('5,4 h')
    expect(texto).not.toContain('29,9')
    expect(texto).toContain('en noviembre fueron 26 h (9 respuestas)')
  })

  it.each([
    {
      id: 'on_time_deliveries' as const,
      period: 'month' as const,
      cambios: {},
      frase: 'De las 5 producciones que ya cuentan este mes, 4 llegaron a tiempo.',
      comparacion: 'en noviembre fueron 3 de 5',
    },
    {
      id: 'on_time_deliveries' as const,
      period: 'month' as const,
      cambios: {
        inputs: 1,
        hits: 1,
        value: 100,
        previous: null,
        previous_hits: null,
        previous_inputs: 0,
        variation: null,
      },
      frase: 'De 1 producción que ya cuenta este mes, 1 llegó a tiempo.',
      comparacion: 'en noviembre no hubo entregas',
    },
    {
      id: 'on_time_deliveries' as const,
      period: 'month' as const,
      cambios: { inputs: 1, hits: 0, value: 0, variation: -60 },
      frase: 'De 1 producción que ya cuenta este mes, 0 llegaron a tiempo.',
      comparacion: 'en noviembre fueron 3 de 5',
    },
    {
      id: 'on_time_deliveries' as const,
      period: 'month' as const,
      cambios: SIN_VALOR,
      frase: 'Este mes aún no hay entregas que contar.',
      comparacion: 'en noviembre fueron 3 de 5',
    },
    {
      id: 'approved_without_changes' as const,
      period: 'month' as const,
      cambios: {},
      frase: 'De las 13 canciones aprobadas este mes, 8 salieron sin cambios.',
      comparacion: 'en noviembre fueron 70 % (10 canciones)',
    },
    {
      id: 'approved_without_changes' as const,
      period: 'month' as const,
      cambios: {
        inputs: 1,
        hits: 1,
        value: 100,
        previous: 0,
        previous_hits: 0,
        previous_inputs: 1,
        variation: 100,
      },
      frase: 'De 1 canción aprobada este mes, 1 salió sin cambios.',
      comparacion: 'en noviembre fueron 0 % (1 canción)',
    },
    {
      id: 'approved_without_changes' as const,
      period: 'month' as const,
      cambios: { ...SIN_VALOR, previous: null, previous_hits: null, previous_inputs: 0 },
      frase: 'Este mes no hubo canciones aprobadas.',
      comparacion: 'en noviembre no hubo canciones aprobadas',
    },
    {
      id: 'artist_response_time' as const,
      period: 'month' as const,
      cambios: {},
      frase: 'Promedio de las 12 respuestas de este mes.',
      comparacion: 'en noviembre fueron 26 h (9 respuestas)',
    },
    {
      id: 'artist_response_time' as const,
      period: 'month' as const,
      cambios: { inputs: 1, value: 52.3, previous: 20, previous_inputs: 1, variation: 32.3 },
      frase: 'Sale de 1 respuesta de este mes.',
      comparacion: 'en noviembre fueron 20 h (1 respuesta)',
    },
    {
      id: 'artist_response_time' as const,
      period: 'month' as const,
      cambios: { ...SIN_VALOR, previous: null, previous_inputs: 0 },
      frase: 'Este mes no hubo respuestas.',
      comparacion: 'en noviembre no hubo respuestas',
    },
    {
      id: 'changes_per_song' as const,
      period: 'month' as const,
      cambios: {},
      frase: 'Promedio de cambios de las 13 canciones aprobadas este mes.',
      comparacion: 'en noviembre fueron 1,7 (10 canciones)',
    },
    {
      id: 'changes_per_song' as const,
      period: 'month' as const,
      cambios: { inputs: 1, value: 2, variation: 0.3 },
      frase: 'Cambios de 1 canción aprobada este mes.',
      comparacion: 'en noviembre fueron 1,7 (10 canciones)',
    },
    {
      id: 'changes_per_song' as const,
      period: 'month' as const,
      cambios: { ...SIN_VALOR, previous: null, previous_inputs: 0 },
      frase: 'Este mes no hubo canciones aprobadas.',
      comparacion: 'en noviembre no hubo canciones aprobadas',
    },
    {
      id: 'artist_response_time' as const,
      period: 'week' as const,
      cambios: {},
      frase: 'Promedio de las 12 respuestas de esta semana.',
      comparacion: 'la semana anterior fueron 26 h (9 respuestas)',
    },
    {
      id: 'on_time_deliveries' as const,
      period: 'week' as const,
      cambios: { ...SIN_VALOR, previous: null, previous_hits: null, previous_inputs: 0 },
      frase: 'Esta semana aún no hay entregas que contar.',
      comparacion: 'la semana anterior no hubo entregas',
    },
  ])(
    'explica cada KPI con sus cifras ($id, $period: $frase)',
    async ({ id, period, cambios, frase, comparacion }) => {
      renderKpis(period, { detalle: conDetalle(id, cambios) })
      const user = userEvent.setup()

      const { dialogo } = await abrirCargado(user, id)

      expect(within(dialogo).getByText(conTexto(frase))).toBeTruthy()
      const texto = normalizar(dialogo.textContent)
      expect(texto).toContain(comparacion)
      if ('value' in cambios && cambios.value === null) {
        expect(texto).not.toContain('—')
      }
    },
  )

  it('muestra las que más pesaron, 3 y «Ver todas»', async () => {
    renderKpis('month')
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, 'artist_response_time')
    const modal = within(dialogo)
    const lista = modal.getByRole('list')
    const filas = within(lista).getAllByRole('listitem')

    expect(filas).toHaveLength(3)
    expect(within(filas[0]).getByText(conTexto('«Mar adentro» v1 · Ana Vega'))).toBeTruthy()
    expect(within(filas[0]).getByText('52,3 h')).toBeTruthy()
    expect(within(filas[1]).getByText(conTexto('«Faro» v1 · Mateo Salas'))).toBeTruthy()
    expect(within(filas[1]).getByText('47,0 h')).toBeTruthy()
    expect(within(filas[2]).getByText(conTexto('«Bruma» v1 · Mateo Salas'))).toBeTruthy()
    expect(modal.getByText('y 9 más')).toBeTruthy()

    const verTodas = modal.getByRole('button', { name: 'Ver todas' })
    expect(verTodas.getAttribute('aria-expanded')).toBe('false')

    await user.click(verTodas)

    expect(within(modal.getByRole('list')).getAllByRole('listitem')).toHaveLength(12)
    const verMenos = modal.getByRole('button', { name: 'Ver menos' })
    expect(verMenos.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(verMenos)
    expect(modal.queryByText('y 9 más')).toBeNull()
  })

  it('con 3 o menos no ofrece «Ver todas»', async () => {
    renderKpis('month', {
      detalle: conDetalle('artist_response_time', { contributors: DOCE_RESPUESTAS.slice(0, 3) }),
    })
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, 'artist_response_time')

    expect(within(within(dialogo).getByRole('list')).getAllByRole('listitem')).toHaveLength(3)
    expect(within(dialogo).queryByRole('button', { name: /^Ver (todas|menos)$/ })).toBeNull()
    expect(within(dialogo).queryByText(/^y \d+ más$/)).toBeNull()
  })

  it.each([
    {
      id: 'on_time_deliveries' as const,
      subtitulo: 'Las que llegaron tarde o siguen sin terminar',
      filas: [
        ['«Ecos del Puerto» · Mateo Salas', '3 días tarde'],
        ['«Raíces» · Ana Torres', 'Sin terminar · 2 días tarde'],
        ['«Horizonte Azul» · Luna Rivera', '1 día tarde'],
      ],
    },
    {
      id: 'approved_without_changes' as const,
      subtitulo: 'Las que necesitaron más cambios',
      filas: [
        ['«Faro» · Mateo Salas', '3 cambios'],
        ['«Bruma» · Mateo Salas', '1 cambio'],
      ],
    },
    {
      id: 'artist_response_time' as const,
      subtitulo: 'Las esperas más largas',
      filas: [
        ['«Mar adentro» v1 · Ana Vega', '52,3 h'],
        ['«Faro» v1 · Mateo Salas', '47,0 h'],
        ['«Bruma» v1 · Mateo Salas', '49,5 h'],
      ],
    },
    {
      id: 'changes_per_song' as const,
      subtitulo: 'Las que tuvieron más cambios',
      filas: [
        ['«Faro» · Mateo Salas', '3 cambios'],
        ['«Bruma» · Mateo Salas', '1 cambio'],
        ['«Marea» · Mateo Salas', '0 cambios'],
      ],
    },
  ])('pinta las filas y el subtítulo de cada KPI ($id)', async ({ id, subtitulo, filas }) => {
    renderKpis('month')
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, id)

    expect(
      within(dialogo).getByRole('heading', { level: 3, name: 'Las que más pesaron' }),
    ).toBeTruthy()
    expect(within(dialogo).getByText(subtitulo)).toBeTruthy()
    const elementos = within(within(dialogo).getByRole('list')).getAllByRole('listitem')
    expect(elementos).toHaveLength(filas.length)
    filas.forEach(([izquierda, derecha], i) => {
      expect(within(elementos[i]).getByText(conTexto(izquierda))).toBeTruthy()
      expect(within(elementos[i]).getByText(conTexto(derecha))).toBeTruthy()
    })
  })

  it.each([
    {
      caso: 'todas a tiempo',
      id: 'on_time_deliveries' as const,
      cambios: { contributors: [] },
      texto: 'Todas llegaron a tiempo.',
    },
    {
      caso: 'todas sin cambios',
      id: 'approved_without_changes' as const,
      cambios: { contributors: [] },
      texto: 'Todas se aprobaron sin cambios.',
    },
    {
      caso: 'sin entregas que contar',
      id: 'on_time_deliveries' as const,
      cambios: SIN_VALOR,
      texto: 'Aún no hay datos este mes.',
    },
    {
      caso: 'sin datos',
      id: 'approved_without_changes' as const,
      cambios: SIN_VALOR,
      texto: 'No hubo datos este mes.',
    },
  ])('la lista vacía lo dice ($caso)', async ({ id, cambios, texto }) => {
    renderKpis('month', { detalle: conDetalle(id, cambios) })
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, id)

    expect(within(dialogo).getByText(texto)).toBeTruthy()
    expect(within(dialogo).queryAllByRole('listitem')).toHaveLength(0)
    expect(normalizar(dialogo.textContent)).not.toMatch(
      texto.startsWith('Todas')
        ? /No hubo datos|Aún no hay datos/
        : /Todas (llegaron|se aprobaron)/,
    )
  })

  it('atrapa el foco, cierra con Esc y devuelve el foco al ⓘ', async () => {
    renderKpis('month')
    const user = userEvent.setup()

    const { boton, dialogo } = await abrirCargado(user, 'approved_without_changes')

    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    // Base UI devuelve el foco desde sus centinelas en el siguiente frame.
    for (let i = 0; i < 10; i++) {
      await user.tab()
      await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    }

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))

    const otraVez = await abrirCargado(user, 'approved_without_changes')
    await user.click(within(otraVez.dialogo).getByRole('button', { name: 'Cerrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('el detalle carga dentro del diálogo', async () => {
    const retenida = retener()
    renderKpis('month', { detalle: retenida.responder })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'changes_per_song')

    await waitFor(() => expect(dialogo.querySelector('[aria-busy="true"]')).not.toBeNull())
    expect(within(dialogo).queryByRole('heading', { name: 'Qué mide' })).toBeNull()

    retenida.soltar({ status: 200, data: { data: detalle('changes_per_song') } })

    expect(await within(dialogo).findByRole('heading', { level: 3, name: 'Qué mide' })).toBeTruthy()
    expect(dialogo.querySelector('[aria-busy="true"]')).toBeNull()
  })

  it('el detalle falla dentro del diálogo y se reintenta', async () => {
    let fallos = 1
    const peticiones = renderKpis('month', {
      detalle: (peticion) =>
        fallos-- > 0
          ? problema(500, 'INTERNAL_ERROR')
          : { status: 200, data: { data: detalle('changes_per_song', {}, periodoDe(peticion)) } },
    })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'changes_per_song')

    expect(await within(dialogo).findByText('No pudimos cargar el detalle.')).toBeTruthy()

    await user.click(within(dialogo).getByRole('button', { name: 'Reintentar' }))

    expect(await within(dialogo).findByRole('heading', { level: 3, name: 'Qué mide' })).toBeTruthy()
    expect(screen.getByRole('dialog', { name: TITULOS.changes_per_song })).toBe(dialogo)
    expect(peticionesA(peticiones, URL_DETALLE)).toHaveLength(2)
  })

  it('al reabrir, el detalle se pide otra vez y no se pierde si falla', async () => {
    const id = 'artist_response_time'
    const respuestas = [
      { status: 200, data: { data: detalle(id) } },
      { status: 200, data: { data: detalle(id, { value: 14 }) } },
      problema(500, 'INTERNAL_ERROR'),
    ]
    let pedidas = 0
    simularDashboard({ detalle: () => respuestas[pedidas++] })
    // La caché del proyecto: 30 s (lib/queryClient.ts).
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <KpiSection period="month" />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const user = userEvent.setup()
    const cerrar = async () => {
      await user.click(screen.getByRole('button', { name: 'Cerrar' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }

    const primera = await abrirCargado(user, id)
    expect(within(primera.dialogo).getAllByText('31,4 h')).not.toHaveLength(0)
    await cerrar()

    const segunda = await abrirCargado(user, id)
    expect(await within(segunda.dialogo).findAllByText('14 h')).not.toHaveLength(0)
    await cerrar()

    const tercera = await abrir(user, id)
    await waitFor(() =>
      expect(
        queryClient.getQueryCache().find({
          queryKey: ['dashboard', 'indicators', id, 'month'],
          exact: false,
        })?.state.status,
      ).toBe('error'),
    )
    // TanStack Query avisa a los componentes en el siguiente turno.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(pedidas).toBe(3)
    expect(within(tercera.dialogo).queryByText('No pudimos cargar el detalle.')).toBeNull()
    expect(within(tercera.dialogo).getAllByText('14 h')).not.toHaveLength(0)
  })

  it('si la tarjeta cambió, no queda el detalle anterior', async () => {
    const id = 'artist_response_time'
    const tarjetas = [
      kpis(),
      kpis(
        { footer: { ...PIE_MES, generated_at: '2026-12-14T15:45:00+00:00' } },
        { [id]: { value: 14 } },
      ),
    ]
    const retenida = retener()
    const detalles = [
      () => ({ status: 200, data: { data: detalle(id) } }),
      () => retenida.responder(),
      () => ({ status: 200, data: { data: detalle(id, { value: 14 }) } }),
    ]
    let cargas = 0
    let pedidas = 0
    simularDashboard({
      kpis: () => ({ status: 200, data: { data: tarjetas[cargas++] } }),
      detalle: () => detalles[pedidas++](),
    })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    })
    const pagina = (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <KpiSection period="month" />
        </MemoryRouter>
      </QueryClientProvider>
    )
    const user = userEvent.setup()

    const { unmount } = render(pagina)
    const primera = await abrirCargado(user, id)
    expect(within(primera.dialogo).getAllByText('31,4 h')).not.toHaveLength(0)
    unmount()

    render(pagina)
    await screen.findByText('14 h')
    const { dialogo } = await abrir(user, id)

    expect(dialogo.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(within(dialogo).queryByText('31,4 h')).toBeNull()

    retenida.soltar(problema(500, 'INTERNAL_ERROR'))
    expect(await within(dialogo).findByText('No pudimos cargar el detalle.')).toBeTruthy()
    expect(within(dialogo).queryByText('31,4 h')).toBeNull()

    await user.click(within(dialogo).getByRole('button', { name: 'Reintentar' }))
    expect(await within(dialogo).findAllByText('14 h')).not.toHaveLength(0)
  })

  it('con la semana pide y escribe la semana', async () => {
    const peticiones = renderKpis('week')
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, 'artist_response_time')

    expect(peticionesA(peticiones, URL_DETALLE).map((p) => p.params)).toEqual([{ period: 'week' }])
    expect(within(dialogo).getByText('Esta semana · del 14 al 16 dic')).toBeTruthy()
    expect(
      within(dialogo).getByText(conTexto('Promedio de las 12 respuestas de esta semana.')),
    ).toBeTruthy()
    expect(normalizar(dialogo.textContent)).toContain(
      'la semana anterior fueron 26 h (9 respuestas)',
    )
    expect(normalizar(dialogo.textContent)).toContain('Solo cuenta las respuestas de esta semana;')
  })

  it.each([
    {
      id: 'on_time_deliveries' as const,
      texto:
        'De las producciones que vencían este mes y cuya fecha ya llegó, cuántas tuvieron todas sus canciones aprobadas a más tardar en su fecha de entrega. La que vence hoy cuenta en cuanto está terminada. Cuenta la primera aprobación de cada canción, aunque después se reabra.',
    },
    {
      id: 'approved_without_changes' as const,
      texto:
        'De las canciones aprobadas este mes, cuántas aprobó el artista sin pedirte cambios. Cuenta la primera aprobación de cada canción, aunque después se reabra.',
    },
    {
      id: 'artist_response_time' as const,
      texto:
        'Cuánto tarda el artista en aprobar o pedir cambios desde que subes una versión. Solo cuenta las respuestas de este mes; la de «Todas las producciones» cuenta desde el inicio.',
    },
    {
      id: 'changes_per_song' as const,
      texto:
        'Cuántas veces, en promedio, el artista pidió cambios antes de aprobar cada canción. Solo cuentan los cambios anteriores a la primera aprobación, aunque la canción se reabra después.',
    },
  ])('«Qué mide» de $id dice qué aprobación y qué periodo cuentan', async ({ id, texto }) => {
    renderKpis('month')
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, id)

    expect(within(dialogo).getByText(texto)).toBeTruthy()
  })

  it('al cambiar de periodo no muestra el detalle del otro mientras carga', async () => {
    // Si la clave de caché no lleva el periodo, el mes en caché se ve mientras llega la semana.
    const semanaRetenida = retener()
    const peticiones = simularDashboard({
      detalle: (peticion) =>
        periodoDe(peticion) === 'week'
          ? semanaRetenida.responder()
          : { status: 200, data: { data: detalle('artist_response_time') } },
    })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const pagina = (period: PeriodType) => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <KpiSection period={period} />
        </MemoryRouter>
      </QueryClientProvider>
    )
    const { rerender } = render(pagina('month'))
    const user = userEvent.setup()

    const mes = await abrirCargado(user, 'artist_response_time')
    await user.click(within(mes.dialogo).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    rerender(pagina('week'))
    const { dialogo } = await abrir(user, 'artist_response_time')

    await waitFor(() => expect(dialogo.querySelector('[aria-busy="true"]')).not.toBeNull())
    expect(normalizar(dialogo.textContent)).not.toContain('este mes')
    expect(peticionesA(peticiones, URL_DETALLE).map((p) => p.params)).toEqual([
      { period: 'month' },
      { period: 'week' },
    ])

    semanaRetenida.soltar({
      status: 200,
      data: { data: detalle('artist_response_time', {}, 'week') },
    })

    expect(
      await within(dialogo).findByText(conTexto('Promedio de las 12 respuestas de esta semana.')),
    ).toBeTruthy()
  })
  it.each<{
    caso: string
    period: PeriodType
    titulo: string
    sinValor?: boolean
    esperados: string[][]
  }>([
    {
      caso: 'mes',
      period: 'month',
      titulo: 'Últimos 6 meses',
      esperados: [
        ['julio', 'sin datos'],
        ['agosto', '40 h'],
        ['septiembre', '35,5 h'],
        ['octubre', '30 h'],
        ['noviembre', '26 h'],
        ['diciembre', '31,4 h'],
      ],
    },
    {
      caso: 'semana',
      period: 'week',
      titulo: 'Últimas 6 semanas',
      esperados: [
        ['semana del 9 nov', 'sin datos'],
        ['semana del 16 nov', '40 h'],
        ['semana del 23 nov', '35,5 h'],
        ['semana del 30 nov', '30 h'],
        ['semana del 7 dic', '26 h'],
        ['semana del 14 dic', '31,4 h'],
      ],
    },
    {
      caso: 'sin valor actual',
      period: 'month',
      titulo: 'Últimos 6 meses',
      sinValor: true,
      esperados: ['julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].map(
        (mes) => [mes, 'sin datos'],
      ),
    },
  ])('el modal enseña los 6 valores ($caso)', async ({ period, titulo, sinValor, esperados }) => {
    const id = 'artist_response_time'
    const porKpi = sinValor ? { [id]: sinDatos(period) } : {}
    const datos = period === 'week' ? semana({}, porKpi) : kpis({}, porKpi)
    const peticiones = renderKpis(period, {
      kpis: { status: 200, data: { data: datos } },
      ...(sinValor && { detalle: conDetalle(id, SIN_VALOR) }),
    })
    const user = userEvent.setup()
    await botonInfo(id)
    const antes = peticiones.length

    const { dialogo } = await abrirCargado(user, id)

    expect(valoresDeLista(dialogo, titulo)).toEqual(esperados)
    expect(peticiones.slice(antes).map((p) => p.url)).toEqual([`${URL_DETALLE}${id}`])
  })

  // /kpis se cargó antes, con 31,4 h en diciembre; el detalle se pide al abrir.
  it.each([
    { caso: 'otro valor', cambios: { value: 14 }, diciembre: '14 h' },
    { caso: 'sin valor', cambios: SIN_VALOR, diciembre: 'sin datos' },
    {
      caso: 'el detalle ya es de enero',
      cambios: {
        value: 14,
        period: { type: 'month', start: '2027-01-01', end: '2027-01-31' },
      },
      diciembre: '31,4 h',
    },
  ])('el valor actual de la lista es el del detalle ($caso)', async ({ cambios, diciembre }) => {
    const id = 'artist_response_time'
    renderKpis('month', { detalle: conDetalle(id, cambios) })
    const user = userEvent.setup()

    const { dialogo } = await abrirCargado(user, id)

    expect(valoresDeLista(dialogo, 'Últimos 6 meses')).toEqual([
      ['julio', 'sin datos'],
      ['agosto', '40 h'],
      ['septiembre', '35,5 h'],
      ['octubre', '30 h'],
      ['noviembre', '26 h'],
      ['diciembre', diciembre],
    ])
  })
})
