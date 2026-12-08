import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import ReviewStatusBadge from '@/routes/versions/ReviewStatusBadge'

/*
 * TS-73 (épica TS-67) — ts-44.03, spec frontend TS-73 §4 test 3.
 *
 * Las etiquetas son las de REVIEW_STATUSES (spec frontend TS-92). El punto de
 * color va con aria-hidden: el texto lleva el estado.
 */
afterEach(cleanup)

describe('ReviewStatusBadge', () => {
  it.each([
    { status: 'en_revision', etiqueta: 'En revisión' },
    { status: 'cambios_pedidos', etiqueta: 'Cambios pedidos' },
    { status: 'aprobada', etiqueta: 'Aprobada' },
    { status: 'superada', etiqueta: 'Superada' },
  ] as const)('pinta la etiqueta de cada estado: $status', ({ status, etiqueta }) => {
    const { container } = render(<ReviewStatusBadge status={status} />)

    expect(screen.getByText(etiqueta)).toBeTruthy()
    expect(container.textContent).toBe(etiqueta)
  })
})
