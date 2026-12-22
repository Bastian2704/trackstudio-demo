// @vitest-environment node
/**
 * TS-56 — Content Security Policy estricta (spec: docs/specs/frontend/TS-56.md §4, tests 1-4 y 7).
 *
 * D5.1 guarda el token en memoria y exige una CSP estricta contra XSS. La
 * cabecera la sirve Vercel desde vercel.json, así que estos tests leen ese
 * archivo. Los tests 1-4 aceptan la clave Report-Only y la definitiva (§3.3);
 * el 7 exige la definitiva, que es la que bloquea.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = import.meta.dirname
const CLAVES_CSP = ['content-security-policy', 'content-security-policy-report-only']
const BUCKET = 'https://trackstudio-audio-staging.s3.amazonaws.com'

/** La política de la spec §3.1, en orden. Cualquier fuente o directiva de más la rompe. */
const POLITICA: [string, string[]][] = [
  ['default-src', ["'self'"]],
  ['script-src', ["'self'"]],
  ['style-src', ["'self'"]],
  ['font-src', ["'self'"]],
  ['img-src', ["'self'"]],
  [
    'connect-src',
    [
      "'self'",
      'https://dev-6as5kpes3fq1gmbb.us.auth0.com',
      'https://trackstudio-demo-staging.up.railway.app',
      'https://api.trackstudio.site',
      BUCKET,
    ],
  ],
  ['media-src', ["'self'", 'blob:', BUCKET]],
  ['worker-src', ["'self'"]],
  ['frame-src', ["'none'"]],
  ['object-src', ["'none'"]],
  ['base-uri', ["'self'"]],
  ['form-action', ["'self'"]],
  ['frame-ancestors', ["'none'"]],
]

interface Cabecera {
  key: string
  value: string
}

interface VercelJson {
  rewrites?: { source: string; destination: string }[]
  headers?: { source: string; headers: Cabecera[] }[]
}

const vercel = JSON.parse(readFileSync(join(raiz, 'vercel.json'), 'utf8')) as VercelJson

/** Las CSP de todos los bloques: una segunda se sumaría a la primera o cambiaría la de una ruta. */
function cabecerasCsp(): (Cabecera & { source: string })[] {
  return (vercel.headers ?? []).flatMap(({ source, headers }) =>
    headers.filter((c) => CLAVES_CSP.includes(c.key.toLowerCase())).map((c) => ({ source, ...c })),
  )
}

function cabeceraCsp(): Cabecera | undefined {
  return cabecerasCsp()[0]
}

/**
 * Directivas en el orden en que aparecen, repetidas incluidas: el navegador
 * aplica la primera y descarta las demás, así que una lista que las colapsara
 * escondería un `script-src` relajado detrás de uno estricto.
 */
function directivas(): [string, string[]][] {
  return (cabeceraCsp()?.value ?? '')
    .split(';')
    .map((parte) => parte.trim().split(/\s+/))
    .filter(([nombre]) => nombre)
    .map(([nombre, ...fuentes]) => [nombre, fuentes])
}

describe('CSP en vercel.json', () => {
  it('declara una sola CSP, para todas las rutas', () => {
    expect(cabecerasCsp().map((c) => c.source)).toEqual(['/(.*)'])
  })

  it('la política es exactamente la de la spec', () => {
    expect(directivas()).toEqual(POLITICA)
  })

  it('sirve la cabecera definitiva', () => {
    expect(cabeceraCsp()?.key).toBe('Content-Security-Policy')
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
