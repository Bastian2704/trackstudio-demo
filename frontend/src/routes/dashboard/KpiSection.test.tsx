import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DashboardKpis, IndicatorId, PeriodType } from '@/routes/dashboard/dashboardApi'
import KpiSection from '@/routes/dashboard/KpiSection'
import { restaurarApi, type RespuestaSimulada } from '@/test/api'
import {
  conTexto,
  kpis,
  ORDEN,
  retener,
  semana,
  simularDashboard,
  simularResizeObserver,
  sinDatos,
  sinMovimiento,
  TITULOS,
  type OpcionesDashboard,
} from '@/test/kpis'

/*
 * TS-105 — ts-dash1.07, spec frontend TS-105 §4 tests 9 a 16: tarjetas KPI
 * (valor, variación, vacío y tendencia), resumen escrito y carga de la sección.
 *
 * Contrato de GET /api/v1/dashboard/kpis: spec backend TS-105 §3.4.
 *
 * TS-108 — ts-dash4.07: test 25, la tendencia enseña sus valores.
 */
beforeEach(() => {
  simularResizeObserver()
})

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.unstubAllGlobals()
})

function conKpis(datos: DashboardKpis): RespuestaSimulada {
  return { status: 200, data: { data: datos } }
}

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

function indicadores() {
  return screen.getByRole('region', { name: 'Indicadores' })
}

async function tarjeta(id: IndicatorId) {
  return within(await screen.findByRole('region', { name: 'Indicadores' })).findByRole('region', {
    name: TITULOS[id],
  })
}

function variacion(tarjeta: HTMLElement): HTMLElement | null {
  return tarjeta.querySelector<HTMLElement>('[data-effect]')
}

async function resumen() {
  const seccion = await within(
    await screen.findByRole('region', { name: 'Indicadores' }),
  ).findByRole('region', { name: 'Resumen' })
  const parrafos = seccion.querySelectorAll('p')
  expect(parrafos).toHaveLength(1)
  return parrafos[0]
}

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s+/g, ' ').trim()

describe('TS-105 · KpiSection', () => {
  it('muestra los cuatro KPIs en el orden del servidor', async () => {
    const desordenado: IndicatorId[] = [
      'changes_per_song',
      'artist_response_time',
      'on_time_deliveries',
      'approved_without_changes',
    ]
    const base = kpis()
    renderKpis('month', {
      kpis: conKpis({
        ...base,
        indicators: desordenado.map((id) => base.indicators[ORDEN.indexOf(id)]),
      }),
    })

    const titulos = await within(
      await screen.findByRole('region', { name: 'Indicadores' }),
    ).findAllByRole('heading', { level: 3 })
    expect(titulos.map((h) => h.textContent)).toEqual(desordenado.map((id) => TITULOS[id]))

    expect(within(await tarjeta('on_time_deliveries')).getByText(conTexto('4 de 5'))).toBeTruthy()
    expect(within(await tarjeta('approved_without_changes')).getByText('62 %')).toBeTruthy()
    expect(within(await tarjeta('artist_response_time')).getByText('31,4 h')).toBeTruthy()
    expect(within(await tarjeta('changes_per_song')).getByText('1,4')).toBeTruthy()
  })

  it('pinta los valores enteros sin decimales', async () => {
    renderKpis('month', {
      kpis: conKpis(
        kpis({}, { artist_response_time: { value: 26 }, changes_per_song: { value: 2 } }),
      ),
    })

    const respuesta = await tarjeta('artist_response_time')
    expect(within(respuesta).getByText('26 h')).toBeTruthy()
    expect(respuesta.textContent).not.toContain('26,0')
    expect(within(await tarjeta('changes_per_song')).getByText('2')).toBeTruthy()
  })

  it.each([
    {
      id: 'on_time_deliveries' as const,
      porKpi: {},
      cifra: '20 pts',
      sentido: 'Sube',
      efecto: 'mejora',
      dato: 'better',
    },
    {
      id: 'approved_without_changes' as const,
      porKpi: {},
      cifra: '8 pts',
      sentido: 'Baja',
      efecto: 'empeora',
      dato: 'worse',
    },
    {
      id: 'artist_response_time' as const,
      porKpi: {},
      cifra: '5,4 h',
      sentido: 'Sube',
      efecto: 'empeora',
      dato: 'worse',
    },
    {
      id: 'changes_per_song' as const,
      porKpi: {},
      cifra: '0,3',
      sentido: 'Baja',
      efecto: 'mejora',
      dato: 'better',
    },
    {
      id: 'on_time_deliveries' as const,
      porKpi: { on_time_deliveries: { variation: 1 } },
      cifra: '1 pt',
      sentido: 'Sube',
      efecto: 'mejora',
      dato: 'better',
    },
  ])(
    'pinta la variación con su sentido y si mejora ($id, $cifra)',
    async ({ id, porKpi, cifra, sentido, efecto, dato }) => {
      renderKpis('month', { kpis: conKpis(kpis({}, porKpi)) })

      const linea = variacion(await tarjeta(id))
      expect(linea).not.toBeNull()
      const texto = normalizar(linea!.textContent)

      expect(linea!.getAttribute('data-effect')).toBe(dato)
      expect(texto).toContain(cifra)
      expect(texto).toContain('vs. noviembre')
      expect(texto).not.toMatch(/[−-]\s?\d/)
      if (cifra === '1 pt') expect(texto).not.toContain('pts')
      expect(within(linea!).getByText(sentido).className).toContain('sr-only')
      expect(within(linea!).getByText(`(${efecto})`).className).toContain('sr-only')
      const flecha = within(linea!).getByText(sentido === 'Sube' ? '▲' : '▼')
      expect(flecha.closest('[aria-hidden="true"]')).not.toBeNull()
    },
  )

  it('variación cero, sin anterior y semana', async () => {
    renderKpis('month', {
      kpis: conKpis(
        kpis(
          {},
          {
            approved_without_changes: { variation: 0, previous: 62 },
            artist_response_time: { variation: null, previous: null },
          },
        ),
      ),
    })

    const igual = variacion(await tarjeta('approved_without_changes'))!
    expect(normalizar(igual.textContent)).toBe('Igual que noviembre')
    expect(igual.getAttribute('data-effect')).toBe('same')

    const sinAnterior = variacion(await tarjeta('artist_response_time'))!
    expect(normalizar(sinAnterior.textContent)).toBe('Sin datos de noviembre')
    expect(sinAnterior.getAttribute('data-effect')).toBe('same')

    cleanup()
    restaurarApi()
    renderKpis('week', {
      kpis: conKpis(semana({}, { artist_response_time: { variation: null, previous: null } })),
    })

    expect(normalizar(variacion(await tarjeta('on_time_deliveries'))!.textContent)).toContain(
      'vs. semana anterior',
    )
    expect(normalizar(variacion(await tarjeta('artist_response_time'))!.textContent)).toBe(
      'Sin datos de la semana anterior',
    )
  })

  it.each([
    {
      id: 'on_time_deliveries' as const,
      period: 'month' as const,
      vacio: 'Aún sin entregas que contar este mes',
    },
    {
      id: 'on_time_deliveries' as const,
      period: 'week' as const,
      vacio: 'Aún sin entregas que contar esta semana',
    },
    {
      id: 'approved_without_changes' as const,
      period: 'month' as const,
      vacio: 'Sin aprobaciones este mes',
    },
    {
      id: 'artist_response_time' as const,
      period: 'month' as const,
      vacio: 'Sin respuestas este mes',
    },
    {
      id: 'changes_per_song' as const,
      period: 'month' as const,
      vacio: 'Sin aprobaciones este mes',
    },
    {
      id: 'artist_response_time' as const,
      period: 'week' as const,
      vacio: 'Sin respuestas esta semana',
    },
  ])('un KPI sin datos muestra «—» y su texto ($id, $period)', async ({ id, period, vacio }) => {
    const base = period === 'week' ? semana : kpis
    renderKpis(period, { kpis: conKpis(base({}, { [id]: sinDatos(period) })) })

    const sinValor = await tarjeta(id)
    expect(within(sinValor).getByText('—').getAttribute('aria-hidden')).toBe('true')
    expect(within(sinValor).getByText(vacio)).toBeTruthy()
    expect(variacion(sinValor)).toBeNull()
    expect(sinValor.textContent).not.toMatch(/\b0 de 0\b|Sin datos de/)
    expect(
      within(sinValor).getByRole('button', { name: `Cómo sale «${TITULOS[id]}»` }),
    ).toBeTruthy()
  })

  it('la tendencia se lee con sus cifras y sin rellenar huecos', async () => {
    renderKpis('month')

    expect(
      within(await tarjeta('on_time_deliveries')).getByRole('img', {
        name: 'Tendencia de los últimos 6 meses: julio, sin datos; agosto, 50 %; septiembre, 67 %; octubre, 75 %; noviembre, 60 %; diciembre, 80 %',
      }),
    ).toBeTruthy()
    expect(
      within(await tarjeta('artist_response_time')).getByRole('img', {
        name: 'Tendencia de los últimos 6 meses: julio, sin datos; agosto, 40 h; septiembre, 35,5 h; octubre, 30 h; noviembre, 26 h; diciembre, 31,4 h',
      }),
    ).toBeTruthy()

    cleanup()
    restaurarApi()
    renderKpis('week')

    expect(
      within(await tarjeta('on_time_deliveries')).getByRole('img', {
        name: 'Tendencia de las últimas 6 semanas: semana del 9 nov, sin datos; semana del 16 nov, 50 %; semana del 23 nov, 67 %; semana del 30 nov, 75 %; semana del 7 dic, 60 %; semana del 14 dic, 80 %',
      }),
    ).toBeTruthy()
  })

  const NADA = { improved: null, worsened: null, urgent: null }

  it.each([
    {
      caso: 'mejora y empeora',
      period: 'month' as const,
      datos: kpis({
        summary: {
          ...NADA,
          improved: { id: 'approved_without_changes', variation: 8 },
          worsened: { id: 'changes_per_song', variation: 0.3 },
        },
      }),
      frase:
        'Este mes se aprueban más canciones sin cambios, pero las canciones necesitan más cambios.',
    },
    {
      caso: 'mejora y empeora, semana',
      period: 'week' as const,
      datos: semana({
        summary: {
          ...NADA,
          improved: { id: 'on_time_deliveries', variation: 20 },
          worsened: { id: 'artist_response_time', variation: 5.4 },
        },
      }),
      frase: 'Esta semana entregas más a tiempo, pero los artistas tardan más en responder.',
    },
    {
      caso: 'solo mejora',
      period: 'month' as const,
      datos: kpis({
        summary: { ...NADA, improved: { id: 'artist_response_time', variation: -3 } },
      }),
      frase: 'Este mes los artistas responden más rápido.',
    },
    {
      caso: 'solo empeora',
      period: 'week' as const,
      datos: semana({
        summary: { ...NADA, worsened: { id: 'on_time_deliveries', variation: -20 } },
      }),
      frase: 'Esta semana entregas menos a tiempo.',
    },
    {
      caso: 'solo empeora, aprobadas',
      period: 'month' as const,
      datos: kpis({
        summary: { ...NADA, worsened: { id: 'approved_without_changes', variation: -8 } },
      }),
      frase: 'Este mes se aprueban menos canciones sin cambios.',
    },
    {
      caso: 'va igual',
      period: 'month' as const,
      datos: kpis({ summary: NADA }),
      frase: 'Este mes va igual que el anterior.',
    },
    {
      caso: 'va igual, semana',
      period: 'week' as const,
      datos: semana({ summary: NADA }),
      frase: 'Esta semana va igual que la anterior.',
    },
    {
      caso: 'sin movimiento',
      period: 'month' as const,
      datos: sinMovimiento('month'),
      frase:
        'Todavía no hay movimiento este mes. Cuando subas versiones y tus artistas respondan, aquí verás cómo vas.',
    },
    {
      caso: 'sin movimiento, semana',
      period: 'week' as const,
      datos: sinMovimiento('week'),
      frase:
        'Todavía no hay movimiento esta semana. Cuando subas versiones y tus artistas respondan, aquí verás cómo vas.',
    },
  ])('arma el resumen con reglas ($caso)', async ({ period, datos, frase }) => {
    renderKpis(period, { kpis: conKpis(datos) })

    expect(normalizar((await resumen()).textContent)).toBe(frase)
  })

  const PRIMERA = 'Este mes entregas más a tiempo, pero los artistas tardan más en responder.'
  const URGENTE = kpis().summary.urgent!

  it.each([
    {
      caso: 'el marco 39',
      datos: kpis(),
      texto: `${PRIMERA} Ojo con «Raíces»: venció el 12 de diciembre y le faltan 2 canciones.`,
    },
    {
      caso: 'una canción',
      datos: kpis({ summary: { ...kpis().summary, urgent: { ...URGENTE, songs_pending: 1 } } }),
      texto: `${PRIMERA} Ojo con «Raíces»: venció el 12 de diciembre y le falta 1 canción.`,
    },
    {
      caso: 'sin canciones',
      datos: kpis({
        summary: { ...kpis().summary, urgent: { ...URGENTE, songs_total: 0, songs_pending: 0 } },
      }),
      texto: `${PRIMERA} Ojo con «Raíces»: venció el 12 de diciembre y aún no tiene canciones.`,
    },
    {
      caso: 'de otro año',
      datos: kpis({
        summary: { ...kpis().summary, urgent: { ...URGENTE, due_date: '2025-12-12' } },
      }),
      texto: `${PRIMERA} Ojo con «Raíces»: venció el 12 de diciembre de 2025 y le faltan 2 canciones.`,
    },
    {
      caso: 'no llega',
      datos: kpis({
        summary: {
          ...kpis().summary,
          urgent: {
            ...URGENTE,
            due_date: '2026-12-16',
            state: 'late',
            estimated_finish: '2026-12-28',
          },
        },
      }),
      texto: `${PRIMERA} Ojo con «Raíces»: vence el 16 de diciembre y, a este ritmo, terminarás el 28 de diciembre.`,
    },
    {
      // Otro año, pero a menos de 183 días: sin año.
      caso: 'no llega, en enero',
      datos: kpis({
        summary: {
          ...kpis().summary,
          urgent: {
            ...URGENTE,
            due_date: '2027-01-15',
            state: 'late',
            estimated_finish: '2027-01-28',
          },
        },
      }),
      texto: `${PRIMERA} Ojo con «Raíces»: vence el 15 de enero y, a este ritmo, terminarás el 28 de enero.`,
    },
    {
      caso: 'sin movimiento',
      datos: sinMovimiento('month', {
        summary: { improved: null, worsened: null, urgent: URGENTE },
      }),
      texto:
        'Todavía no hay movimiento este mes. Ojo con «Raíces»: venció el 12 de diciembre y le faltan 2 canciones.',
    },
  ])('nombra la producción urgente con su enlace ($caso)', async ({ datos, texto }) => {
    renderKpis('month', { kpis: conKpis(datos) })

    const parrafo = await resumen()
    expect(normalizar(parrafo.textContent)).toBe(texto)
    expect(
      within(parrafo).getByRole('link', { name: 'Ojo con «Raíces»' }).getAttribute('href'),
    ).toBe('/producciones/prod-r/editar')
  })

  it('mientras carga marca la sección como ocupada', async () => {
    const retenida = retener()
    renderKpis('month', { kpis: retenida.responder })

    await waitFor(() => expect(indicadores().getAttribute('aria-busy')).toBe('true'))
    expect(screen.queryByRole('button', { name: /^Cómo sale/ })).toBeNull()

    retenida.soltar(conKpis(kpis()))

    expect(
      await within(indicadores()).findAllByRole('button', { name: /^Cómo sale/ }),
    ).toHaveLength(4)
    expect(indicadores().getAttribute('aria-busy')).not.toBe('true')
    expect(within(indicadores()).getAllByRole('heading', { level: 3 })).toHaveLength(4)
  })
  it.each<{ caso: string; period: PeriodType; punto: number; texto: string }>([
    { caso: 'cuarto mes', period: 'month', punto: 3, texto: 'octubre · 75 %' },
    { caso: 'mes sin datos', period: 'month', punto: 0, texto: 'julio · sin datos' },
    { caso: 'cuarta semana', period: 'week', punto: 3, texto: 'semana del 30 nov · 75 %' },
  ])('la tendencia enseña el periodo bajo el ratón ($caso)', async ({ period, punto, texto }) => {
    renderKpis(period)
    const seccion = await tarjeta('on_time_deliveries')
    const grafico = await waitFor(() => {
      const encontrado = seccion.querySelector('.recharts-wrapper')
      if (!encontrado?.querySelector('.recharts-line')) throw new Error('Gráfico sin dibujar')
      return encontrado
    })
    expect(within(seccion).queryByText(conTexto(texto))).toBeNull()

    // Los 6 puntos se reparten por el ancho que Recharts da al dibujo.
    const ancho = Number(grafico.querySelector('svg')?.getAttribute('width'))
    // El 4 deja el primero dentro del dibujo, que tiene margen.
    fireEvent.mouseMove(grafico, { clientX: Math.max(4, (ancho / 5) * punto), clientY: 16 })

    const tooltip = await within(seccion).findByText(conTexto(texto))
    expect(tooltip.closest('[aria-hidden="true"]')).not.toBeNull()

    fireEvent.mouseLeave(grafico)

    await waitFor(() => expect(within(seccion).queryByText(conTexto(texto))).toBeNull())
  })
})
