import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useIsPhone } from '@/hooks/useIsPhone'
import { quitarPantalla, simularPantalla } from '@/test/pantalla'

/*
 * TS-103 — spec frontend TS-103 §4, tests 1 a 3 (§3.4): el teléfono es todo lo
 * que queda por debajo de `md`.
 */
const CONSULTA = '(max-width: 767.98px)'

afterEach(() => {
  cleanup()
  quitarPantalla()
})

describe('useIsPhone', () => {
  it.each([
    { coincide: true, esperado: true },
    { coincide: false, esperado: false },
  ])('es teléfono cuando la consulta coincide: $coincide', ({ coincide, esperado }) => {
    const pantalla = simularPantalla(coincide)

    const { result } = renderHook(() => useIsPhone())

    expect(result.current).toBe(esperado)
    expect(pantalla.consultas).toContain(CONSULTA)
    expect(pantalla.consultas.every((c) => c === CONSULTA)).toBe(true)
  })

  it('sin matchMedia no es teléfono', () => {
    quitarPantalla()

    const { result } = renderHook(() => useIsPhone())

    expect(result.current).toBe(false)
  })

  it('cambia cuando cambia la pantalla', () => {
    const pantalla = simularPantalla(false)
    const { result } = renderHook(() => useIsPhone())
    expect(result.current).toBe(false)

    act(() => pantalla.cambiar(true))

    expect(result.current).toBe(true)
  })
})
