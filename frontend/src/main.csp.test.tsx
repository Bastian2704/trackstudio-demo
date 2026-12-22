import { Auth0Provider, type Auth0ProviderWithConfigOptions } from '@auth0/auth0-react'
import { describe, expect, it, vi } from 'vitest'

/*
 * TS-56 — CSP estricta (spec: docs/specs/frontend/TS-56.md §3.4 y §4, tests 5-6).
 *
 * La política no admite workers `blob:` ni `new Function`. El SDK de Auth0 crea
 * su worker desde `blob:` si no recibe `workerUrl`, y Zod prueba `new Function`
 * al crear cada `z.object` salvo en modo `jitless`. Archivo aparte de
 * `main.test.tsx`: el test 6 necesita importar Zod por primera vez a través de
 * `main.tsx`, con el espía ya puesto.
 */
vi.mock('@auth0/auth0-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@auth0/auth0-react')>()),
  Auth0Provider: vi.fn(() => null),
}))

describe('main con la CSP', () => {
  it('Zod no prueba eval al cargar la app', { timeout: 30_000 }, async () => {
    // Un Proxy y no vi.spyOn: el espía no conserva `Function.prototype`, del que
    // dependen otras librerías al cargar.
    const original = globalThis.Function
    const llamadas: unknown[][] = []
    globalThis.Function = new Proxy(original, {
      construct(destino, args) {
        llamadas.push(args)
        return Reflect.construct(destino, args) as object
      },
      apply(destino, este, args) {
        llamadas.push(args)
        return Reflect.apply(destino, este, args) as unknown
      },
    })
    document.body.innerHTML = '<div id="root"></div>'

    try {
      await import('./main')
    } finally {
      globalThis.Function = original
    }

    expect(llamadas).toEqual([])
  })

  it('Auth0 carga su worker desde el propio origen', async () => {
    await import('./main')

    await vi.waitFor(() => expect(Auth0Provider).toHaveBeenCalled())
    const props = vi.mocked(Auth0Provider).mock.calls[0][0] as Auth0ProviderWithConfigOptions
    expect(props.workerUrl).toMatch(/auth0-spa-js\.worker\.production\.js(\?|$)/)
    expect(props.workerUrl).not.toMatch(/^(data|blob):/)
  })
})
