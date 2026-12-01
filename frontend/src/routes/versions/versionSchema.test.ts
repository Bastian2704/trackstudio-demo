import { describe, expect, it } from 'vitest'

import { reviewChangesSchema, reviewStatusLabel } from '@/routes/versions/versionSchema'

/* TS-92 — ts-amp-revision.06, spec frontend TS-92 §4 tests 1 y 2 (§3.1, §3.4). */
describe('reviewStatusLabel', () => {
  it.each([
    ['en_revision', 'En revisión'],
    ['superada', 'Superada'],
    ['aprobada', 'Aprobada'],
    ['cambios_pedidos', 'Cambios pedidos'],
  ] as const)('da el texto de %s', (estado, texto) => {
    expect(reviewStatusLabel(estado)).toBe(texto)
  })
})

describe('reviewChangesSchema', () => {
  // '🎵' es un carácter para el backend (mb_strlen) y dos unidades UTF-16 para .length.
  it.each([
    ['vacío', '', ['Escribe qué hay que cambiar.']],
    ['solo espacios', '   ', ['Escribe qué hay que cambiar.']],
    ['2000 emoji', '🎵'.repeat(2000), []],
    ['2001 emoji', '🎵'.repeat(2001), ['El texto no puede superar los 2000 caracteres.']],
  ])('valida el texto (%s)', (_caso, body, mensajes) => {
    const resultado = reviewChangesSchema.safeParse({ body })

    expect(resultado.success ? [] : resultado.error.issues.map((i) => i.message)).toEqual(mensajes)
  })

  it('recorta los espacios de alrededor', () => {
    expect(reviewChangesSchema.parse({ body: '  Baja las guitarras.  ' })).toEqual({
      body: 'Baja las guitarras.',
    })
  })
})
