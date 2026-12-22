import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import type { DashboardDeliveries, Delivery } from '@/routes/dashboard/dashboardApi'
import DeliveriesSection from '@/routes/dashboard/DeliveriesSection'
import { restaurarApi } from '@/test/api'
import { entrega, entregas, SIN_PROYECCION } from '@/test/entregas'
import { conTexto, simularDashboard } from '@/test/kpis'

/*
 * TS-106 — ts-dash2.07, spec frontend TS-106 §4 tests 10 a 13: modal ⓘ de la
 * proyección. Renderiza `DeliveriesSection` para tener el botón ⓘ y comprobar
 * a dónde vuelve el foco.
 */
afterEach(() => {
  cleanup()
  restaurarApi()
})

function renderEntregas(cambios: Partial<DashboardDeliveries> = {}) {
  const peticiones = simularDashboard({
    entregas: { status: 200, data: { data: entregas(cambios) } },
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DeliveriesSection />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return peticiones
}

async function abrir(user: UserEvent, nombre: string) {
  const boton = await screen.findByRole('button', { name: `Cómo sale la fecha de «${nombre}»` })
  await user.click(boton)
  const dialogo = await screen.findByRole('dialog', { name: `«${nombre}»` })
  return { boton, dialogo }
}

/** El `<dd>` que acompaña a la etiqueta `<dt>`. */
function dato(dialogo: HTMLElement, etiqueta: string) {
  const dd = within(dialogo).getByText(etiqueta, { selector: 'dt' }).nextElementSibling
  expect(dd?.tagName).toBe('DD')
  return dd as HTMLElement
}

function tiene(dialogo: HTMLElement, texto: string) {
  expect(within(dialogo).getByText(conTexto(texto))).toBeTruthy()
}

const SIN_CANCIONES = { songs_total: 0, songs_approved: 0, songs_pending: 0 }

describe('TS-106 · DeliveryDialog', () => {
  it('el ⓘ explica la proyección sin pedir nada', async () => {
    const peticiones = renderEntregas()
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    tiene(dialogo, 'Los Pumas · vence el 16 de diciembre')
    expect(
      within(dialogo)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Qué mide', 'Cómo sale la fecha', 'Por qué este estado'])
    tiene(dialogo, 'Si la producción llega a su fecha al ritmo al que se aprueban sus canciones.')
    expect(dato(dialogo, 'Aprobadas en 3 semanas').textContent).toBe('3 canciones')
    expect(dato(dialogo, 'Ritmo').textContent).toBe('1 por semana')
    expect(dato(dialogo, 'Faltan').textContent).toBe('2 de 5')
    tiene(dialogo, '28 de diciembre')
    tiene(dialogo, 'Fin estimado: hoy más 2 semanas. Son 12 días después de tu fecha.')
    tiene(dialogo, 'No llega')
    expect(peticiones).toHaveLength(1)
  })

  it('de una vencida dice cuándo venció', async () => {
    renderEntregas()
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Raíces')

    tiene(dialogo, 'Ana Vega · venció el 12 de diciembre')
    tiene(dialogo, 'Vencida')
  })

  it.each<{ caso: string; cambios: Partial<Delivery>; regla: string }>([
    {
      caso: 'vencida',
      cambios: { state: 'overdue', bucket: 'overdue', due_date: '2026-12-12' },
      regla: 'La fecha de entrega ya pasó y aún faltan canciones.',
    },
    {
      caso: 'vencida sin canciones',
      cambios: { state: 'overdue', bucket: 'overdue', due_date: '2026-12-12', ...SIN_CANCIONES },
      regla: 'La fecha de entrega ya pasó y aún no tiene canciones.',
    },
    {
      caso: 'no llega',
      cambios: { state: 'late' },
      regla: 'El fin estimado cae después de la fecha de entrega.',
    },
    {
      caso: 'justo',
      cambios: { state: 'tight' },
      regla: 'El fin estimado cae en la fecha de entrega o hasta 4 días antes.',
    },
    {
      caso: 'a tiempo',
      cambios: { state: 'on_time' },
      regla: 'El fin estimado cae más de 4 días antes de la fecha de entrega.',
    },
    {
      caso: 'sin datos',
      cambios: { state: 'insufficient_data' },
      regla: 'Hacen falta al menos 3 canciones aprobadas y 10 días desde la primera versión.',
    },
    {
      caso: 'una sola canción',
      cambios: { state: 'insufficient_data', songs_total: 1, songs_approved: 0, songs_pending: 1 },
      regla: 'Con una sola canción no hay ritmo que medir.',
    },
    {
      caso: 'dos canciones',
      cambios: { state: 'insufficient_data', songs_total: 2, songs_approved: 0, songs_pending: 2 },
      regla: 'Hace falta al menos 1 canción aprobada y 10 días desde la primera versión.',
    },
  ])('explica cada estado con las reglas del servidor ($caso)', async ({ cambios, regla }) => {
    renderEntregas({
      productions: [entrega(cambios)],
      rules: { min_approvals: 3, min_days: 10, tight_days: 4 },
    })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    tiene(dialogo, regla)
  })

  it.each([
    [1, '2026-12-15', 'Fin estimado: hoy más 1 día. Es 1 día después de tu fecha.'],
    [0, '2026-12-21', 'Fin estimado: hoy más 1 semana. Es el mismo día de tu fecha.'],
    [-1, '2026-12-24', 'Fin estimado: hoy más 10 días. Es 1 día antes de tu fecha.'],
    [-18, '2026-12-28', 'Fin estimado: hoy más 2 semanas. Son 18 días antes de tu fecha.'],
  ])('escribe el margen y la duración (margen %i)', async (margen, fin, texto) => {
    renderEntregas({
      productions: [entrega({ forecast: { days_from_due: margen, estimated_finish: fin } })],
    })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    tiene(dialogo, texto)
  })

  it.each([
    [0, 'Aprobadas hoy'],
    [1, 'Aprobadas en 1 día'],
    [7, 'Aprobadas en 1 semana'],
    [10, 'Aprobadas en 10 días'],
    [null, 'Aprobadas'],
  ])('escribe los días transcurridos (%s)', async (dias, etiqueta) => {
    renderEntregas({
      productions: [
        entrega({ songs_approved: 1, songs_pending: 4, forecast: { days_elapsed: dias } }),
      ],
    })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    expect(dato(dialogo, etiqueta).textContent).toBe('1 canción')
  })

  it.each([
    [2.1, '2,1 por semana'],
    [0, 'menos de 0,1 por semana'],
  ])('escribe el ritmo %d', async (ritmo, texto) => {
    renderEntregas({ productions: [entrega({ forecast: { pace_per_week: ritmo } })] })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    expect(dato(dialogo, 'Ritmo').textContent).toBe(texto)
  })

  it('sin proyección no inventa ni ritmo ni fecha', async () => {
    renderEntregas({
      productions: [
        entrega({
          state: 'insufficient_data',
          ...SIN_CANCIONES,
          forecast: { days_elapsed: null, ...SIN_PROYECCION },
        }),
      ],
    })
    const user = userEvent.setup()

    const { dialogo } = await abrir(user, 'Neón')

    expect(dato(dialogo, 'Aprobadas').textContent).toBe('0 canciones')
    const ritmo = within(dato(dialogo, 'Ritmo'))
    expect(ritmo.getByText('—').getAttribute('aria-hidden')).toBe('true')
    expect(ritmo.getByText('Sin ritmo todavía')).toBeTruthy()
    expect(dato(dialogo, 'Faltan').textContent).toBe('Aún no tiene canciones')
    tiene(dialogo, 'Todavía no hay fin estimado.')
    // Las dos rayas, la del ritmo y la de la fecha, se ocultan al lector.
    expect(
      within(dialogo)
        .getAllByText('—')
        .map((raya) => raya.getAttribute('aria-hidden')),
    ).toEqual(['true', 'true'])
    expect(within(dialogo).queryByText(/Fin estimado: hoy/)).toBeNull()
  })

  it('atrapa el foco, cierra con Esc y lo devuelve al ⓘ', async () => {
    renderEntregas()
    const user = userEvent.setup()

    const { boton, dialogo } = await abrir(user, 'Marea alta')

    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    // Base UI devuelve el foco desde sus centinelas en el siguiente frame.
    for (let i = 0; i < 5; i++) {
      await user.tab()
      await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    }

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))

    const otra = await abrir(user, 'Neón')
    await user.click(within(otra.dialogo).getByRole('button', { name: 'Cerrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(otra.boton))
  })
})
