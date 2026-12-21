// @vitest-environment node
/**
 * TS-56 — Content Security Policy estricta (spec: docs/specs/frontend/TS-56.md §4, tests 1-8).
 *
 * D5.1 guarda el token en memoria y exige una CSP estricta contra XSS. La
 * cabecera la sirve Vercel desde vercel.json, así que estos tests leen ese
 * archivo. Aceptan la clave Report-Only y la definitiva para servir en los dos
 * pasos de §3.3. El test 9 (solo la definitiva) llega con el paso B.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = import.meta.dirname
const CLAVES_CSP = ['Content-Security-Policy', 'Content-Security-Policy-Report-Only']
const AUTH0 = /^https:\/\/[a-z0-9-]+(\.[a-z]{2})?\.auth0\.com$/
const S3 = /^https:\/\/[a-z0-9.-]+\.s3(\.us-east-1)?\.amazonaws\.com$/

interface Cabecera {
  key: string
  value: string
}

interface VercelJson {
  rewrites?: { source: string; destination: string }[]
  headers?: { source: string; headers: Cabecera[] }[]
}

const vercel = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8')) as VercelJson

function cabeceraCsp(): Cabecera | undefined {
  const todas = vercel.headers?.find((h) => h.source === '/(.*)')?.headers ?? []
  return todas.find((c) => CLAVES_CSP.includes(c.key))
}

/** Directivas de la CSP: nombre → fuentes. Vacío si no hay cabecera. */
function directivas(): Map<string, string[]> {
  const mapa = new Map<string, string[]>()
  for (const parte of (cabeceraCsp()?.value ?? '').split(';')) {
    const [nombre, ...fuentes] = parte.trim().split(/\s+/)
    if (nombre) mapa.set(nombre, fuentes)
  }
  return mapa
}

describe('CSP en vercel.json', () => {
  it('declara una CSP para todas las rutas', () => {
    expect(cabeceraCsp()).toBeDefined()
  })

  it('script-src solo permite el propio origen', () => {
    expect(directivas().get('script-src')).toEqual(["'self'"])
  })

  it('cierra objetos, base, marcos y formularios', () => {
    const csp = directivas()
    expect(csp.get('object-src')).toEqual(["'none'"])
    expect(csp.get('base-uri')).toEqual(["'self'"])
    expect(csp.get('frame-src')).toEqual(["'none'"])
    expect(csp.get('frame-ancestors')).toEqual(["'none'"])
    expect(csp.get('form-action')).toEqual(["'self'"])
  })

  it('no usa comodines ni orígenes sin TLS', () => {
    const fuentes = [...directivas().values()].flat()
    expect(fuentes.length).toBeGreaterThan(0)
    expect(fuentes.filter((f) => f.includes('*') || f.startsWith('http:'))).toEqual([])
  })

  it('connect-src permite Auth0, las dos API y el bucket', () => {
    const connect = directivas().get('connect-src') ?? []
    expect(connect).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://trackstudio-demo-staging.up.railway.app',
        'https://api.trackstudio.site',
      ]),
    )
    expect(connect.filter((f) => AUTH0.test(f))).toHaveLength(1)
    expect(connect.filter((f) => S3.test(f))).toHaveLength(1)
  })

  it('media-src lee del mismo bucket y de blob:', () => {
    const csp = directivas()
    const bucket = (csp.get('connect-src') ?? []).find((f) => S3.test(f))
    expect(bucket).toBeDefined()
    expect(csp.get('media-src')).toEqual(expect.arrayContaining(['blob:', bucket]))
  })

  it('mantiene el rewrite del SPA', () => {
    expect(vercel.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' })
  })
})

describe('index.html', () => {
  it('no tiene scripts en línea', () => {
    const html = readFileSync(join(raiz, 'index.html'), 'utf8')
    const scripts = html.match(/<script\b[^>]*>/g) ?? []
    expect(scripts.length).toBeGreaterThan(0)
    expect(scripts.filter((s) => !/\bsrc=/.test(s))).toEqual([])
  })
})
