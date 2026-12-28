import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CircleCheck, Clock, RotateCcw } from 'lucide-react'
import { afterEach, describe, expect, it } from 'vitest'

import DonutChart, { type DonutPart } from '@/routes/dashboard/DonutChart'
import { centroDe, filasDe } from '@/test/calidad'

/*
 * TS-108 — ts-dash4.07, spec frontend TS-108 §4 tests 1 a 4: la dona, su texto
 * alternativo, su leyenda en tabla y el resaltado con el ratón.
 *
 * TS-109 — ts-dash5.07, spec frontend TS-109 §4 test 19: el encabezado de la
 * cifra lo pone quien usa la dona.
 */
afterEach(cleanup)

const TITULO = 'Versiones que enviaste · este mes'

function partes(aprobadas = 18, cambios = 22, sinRespuesta = 8): DonutPart[] {
  return [
    {
      key: 'approved',
      label: 'Aprobadas',
      centerLabel: 'aprobadas',
      value: aprobadas,
      color: 'var(--success)',
      icon: CircleCheck,
      iconClass: 'text-success',
    },
    {
      key: 'changes_requested',
      label: 'Con cambios',
      centerLabel: 'con cambios',
      value: cambios,
      color: 'var(--warning)',
      icon: RotateCcw,
      iconClass: 'text-warning',
    },
    {
      key: 'unanswered',
      label: 'Sin respuesta',
      centerLabel: 'sin respuesta',
      value: sinRespuesta,
      color: '#77738a',
      icon: Clock,
      iconClass: 'text-muted-foreground',
    },
  ]
}

function renderDona(parts = partes()) {
  render(
    <>
      <DonutChart
        title={TITULO}
        column="Respuesta"
        valueColumn="Entregas"
        parts={parts}
        center={{ value: '48', label: 'versiones' }}
        partValue={(part) => String(part.value)}
      />
      <button type="button">Después</button>
    </>,
  )
}

const dona = () => screen.getByRole('img')
const tabla = () => screen.getByRole('table', { name: TITULO })
const sectores = () =>
  within(dona())
    .queryAllByTestId(/^parte-/)
    .map((sector) => sector.dataset.testid)
const fila = (nombre: string) => {
  const tr = within(tabla()).getByRole('rowheader', { name: nombre }).closest('tr')
  if (!tr) throw new Error(`Sin fila «${nombre}»`)
  return tr
}

function atenuadas() {
  return {
    sectores: within(dona())
      .queryAllByTestId(/^parte-/)
      .filter((sector) => sector.dataset.dimmed === 'true')
      .map((sector) => sector.dataset.testid),
    filas: ['Aprobadas', 'Con cambios', 'Sin respuesta'].filter(
      (nombre) => fila(nombre).dataset.dimmed === 'true',
    ),
  }
}

const NADA = { sectores: [], filas: [] }

describe('TS-108 · DonutChart', () => {
  it('dice sus cifras en el texto alternativo y en la tabla', () => {
    renderDona()

    expect(dona().getAttribute('aria-label')).toBe(
      `${TITULO}: aprobadas, 18, 38 %; con cambios, 22, 46 %; sin respuesta, 8, 17 %`,
    )
    expect(
      within(tabla())
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Respuesta', 'Entregas'])
    expect(filasDe(tabla())).toEqual([
      ['Aprobadas', '18 · 38 %'],
      ['Con cambios', '22 · 46 %'],
      ['Sin respuesta', '8 · 17 %'],
    ])
    expect(centroDe(dona())).toBe('48 versiones')
    expect(sectores()).toEqual(['parte-approved', 'parte-changes_requested', 'parte-unanswered'])
  })

  it.each([
    {
      caso: 'una en 0',
      valores: [3, 0, 1],
      dibujadas: ['parte-approved', 'parte-unanswered'],
      cifras: ['3 · 75 %', '0 · 0 %', '1 · 25 %'],
    },
    {
      caso: 'solo una',
      valores: [0, 4, 0],
      dibujadas: ['parte-changes_requested'],
      cifras: ['0 · 0 %', '4 · 100 %', '0 · 0 %'],
    },
    {
      caso: 'todas en 0',
      valores: [0, 0, 0],
      dibujadas: [],
      cifras: ['0 · 0 %', '0 · 0 %', '0 · 0 %'],
    },
  ])(
    'una parte en 0 no se dibuja, pero su fila sigue ($caso)',
    ({ valores, dibujadas, cifras }) => {
      renderDona(partes(...valores))

      expect(sectores()).toEqual(dibujadas)
      expect(filasDe(tabla()).map(([, cifra]) => cifra)).toEqual(cifras)
      expect(dona().getAttribute('aria-label')).not.toContain('NaN')
    },
  )

  it('con una sola parte, el anillo es completo', () => {
    renderDona(partes(0, 4, 0))

    const sector = screen.getByTestId('parte-changes_requested')
    const trazo = (sector.matches('path') ? sector : sector.querySelector('path'))?.getAttribute(
      'd',
    )
    // «M x,y A rx,ry,giro,grande,sentido,x,y»: el arco exterior acaba donde empieza.
    const n = (trazo ?? '').match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? []
    expect(n.length).toBeGreaterThanOrEqual(9)
    expect(Math.hypot(n[7] - n[0], n[8] - n[1])).toBeLessThan(0.1)
  })

  it.each([
    { desde: 'sector', elemento: () => screen.getByTestId('parte-changes_requested') },
    { desde: 'fila', elemento: () => fila('Con cambios') },
  ])('resalta la parte bajo el ratón ($desde)', async ({ elemento }) => {
    renderDona()
    const user = userEvent.setup()
    const texto = dona().getAttribute('aria-label')
    const sector = screen.getByTestId('parte-approved')
    expect(atenuadas()).toEqual(NADA)

    await user.hover(elemento())

    expect(atenuadas()).toEqual({
      sectores: ['parte-approved', 'parte-unanswered'],
      filas: ['Aprobadas', 'Sin respuesta'],
    })
    expect(centroDe(dona())).toBe('22 con cambios')
    expect(dona().getAttribute('aria-label')).toBe(texto)
    // Si Recharts rehace los sectores, la opacidad salta en vez de cambiar poco a poco.
    expect(screen.getByTestId('parte-approved')).toBe(sector)

    await user.unhover(elemento())

    expect(atenuadas()).toEqual(NADA)
    expect(centroDe(dona())).toBe('48 versiones')
  })

  it('con una parte en 0 delante, resalta la que toca', async () => {
    renderDona(partes(0, 22, 8))
    const user = userEvent.setup()

    await user.hover(screen.getByTestId('parte-changes_requested'))

    expect(atenuadas()).toEqual({
      sectores: ['parte-unanswered'],
      filas: ['Aprobadas', 'Sin respuesta'],
    })
    expect(centroDe(dona())).toBe('22 con cambios')
  })

  it('la fila de una parte en 0 no reacciona, y nada recibe el foco', async () => {
    renderDona(partes(18, 0, 8))
    const user = userEvent.setup()

    await user.hover(fila('Con cambios'))
    expect(atenuadas()).toEqual(NADA)
    expect(centroDe(dona())).toBe('48 versiones')

    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Después' }))
  })
})
