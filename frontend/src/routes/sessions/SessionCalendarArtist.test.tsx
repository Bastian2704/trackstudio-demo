import { useAuth0 } from '@auth0/auth0-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import type { ComponentType } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { StudioSession } from '@/routes/sessions/sessionApi'
import {
  pagina,
  problema,
  restaurarApi,
  simularApi,
  type PeticionRegistrada,
  type RespuestaSimulada,
} from '@/test/api'
import { contextoAuth0 } from '@/test/auth0'
import {
  idDeSesion,
  ocupado,
  RAICES,
  respuestaDeCalendario,
  sesion,
  type Ocupado,
} from '@/test/sesiones'

/*
 * TS-34 (HU-23) — spec frontend HU-23 §4, tests 1 a 11, 20, 23 y 27 (artista).
 * TS-76 — spec frontend TS-76 §4, test 4 (el detalle del artista).
 * TS-102 — spec frontend TS-102 §4, tests 1 a 7 y 14 (enmienda del #23 de HU-23).
 *
 * Contrato: spec backend HU-23 §3.3 (`busy`), §3.4 (solicitud), §3.5
 * (edición) y §3.6 (cancelación con 36 h). El claim y el correo del pie se
 * leen de import.meta.env, por eso la página se importa después de fijarlos
 * (patrón de ProductionListPage.test.tsx). El reloj queda fijo el miércoles 2
 * de diciembre (solo `Date`, para no romper los temporizadores de user-event):
 * las sesiones del jueves 10 son futuras y faltan más de 36 h.
 */
vi.mock('@auth0/auth0-react', () => ({ useAuth0: vi.fn() }))

const ROLE_CLAIM = 'https://trackstudio.test/roles'
const CORREO = 'productor@example.com'
const URL_SESIONES = '/api/v1/studio-sessions'
const URL_PRODUCCIONES = '/api/v1/productions'
const AHORA = '2026-12-02T15:00:00Z'

const DIA_9 = 'miércoles, 9 de diciembre de 2026'
const DIA_10 = 'jueves, 10 de diciembre de 2026'
const TARJETA = '14:00–16:00 Álbum Raíces · Luna Rivera'

const TEXTO_ANTELACION =
  'Solicita con al menos 4 horas de antelación. El productor confirmará la sesión.'
const MENSAJE_ANTELACION = 'Las sesiones se solicitan con al menos 4 horas de antelación.'
const PIE_36_H = 'Puedes cancelar hasta 36 horas antes de la sesión.'
const AVISO_OCUPADO = 'Ese horario ya está ocupado. Cambia la solicitud a otro horario o cancélala.'

let SessionCalendarPage: ComponentType

beforeAll(async () => {
  vi.stubEnv('VITE_AUTH0_ROLE_CLAIM', ROLE_CLAIM)
  vi.stubEnv('VITE_STUDIO_CONTACT_EMAIL', CORREO)
  ;({ default: SessionCalendarPage } = await import('@/routes/sessions/SessionCalendarPage'))
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(AHORA))
})

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.useRealTimers()
})

afterAll(() => {
  vi.unstubAllEnvs()
})

/** La sesión de 14:00 a 16:00 del jueves 10, de 19:00 a 21:00 en UTC. */
const OCUPADO_14_16 = ocupado('2026-12-10T19:00:00+00:00', '2026-12-10T21:00:00+00:00')

function solicitud(n: number, cambios: Partial<StudioSession> = {}) {
  return sesion(n, {
    status: 'solicitada',
    creator: { role: 'artista', name: 'Luna Rivera' },
    ...cambios,
  })
}

/** Su solicitud de 15:00 a 17:00, encima del ocupado de 14:00 a 16:00. */
const SOLICITUD_15_17 = {
  starts_at: '2026-12-10T20:00:00+00:00',
  ends_at: '2026-12-10T22:00:00+00:00',
}

type Responder = (peticion: PeticionRegistrada) => RespuestaSimulada | Promise<RespuestaSimulada>

/** Cuerpo de PUT …/attendance (backend TS-102 §3.4). */
interface CuerpoDeAsistencia {
  attendance: 'asistira' | 'no_asistira'
}

interface Respuestas {
  sesiones?: StudioSession[]
  busy?: Ocupado[]
  guardar?: Responder
  cancelar?: Responder
  asistencia?: Responder
}

/** Enruta cada petición a su respuesta; lo que el caso no declara responde bien. */
function simularSesiones(respuestas: Respuestas = {}) {
  return simularApi((p) => {
    if (p.method === 'GET' && p.url === URL_SESIONES) {
      return respuestaDeCalendario(respuestas.sesiones ?? [], respuestas.busy ?? [])
    }
    if (p.method === 'GET' && p.url === URL_PRODUCCIONES) return pagina([RAICES])
    if (p.url.endsWith('/attendance')) {
      return (
        respuestas.asistencia ??
        (() => ({
          status: 200,
          data: {
            data: sesion(1, { artist_attendance: (p.body as CuerpoDeAsistencia).attendance }),
          },
        }))
      )(p)
    }
    if (p.url.endsWith('/cancel')) {
      return (
        respuestas.cancelar ??
        (() => ({
          status: 200,
          data: { data: solicitud(1, { status: 'cancelada', cancelled_at: AHORA }) },
        }))
      )(p)
    }
    if (p.method === 'POST' || p.method === 'PUT') {
      return (
        respuestas.guardar ??
        (() => ({ status: p.method === 'POST' ? 201 : 200, data: { data: solicitud(9) } }))
      )(p)
    }
    return { status: 404, data: {} }
  })
}

function renderCalendario(ruta: string): UserEvent {
  vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ user: { [ROLE_CLAIM]: ['artista'] } }))
  const user = userEvent.setup()

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/sesiones" element={<SessionCalendarPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return user
}

function rangos(peticiones: PeticionRegistrada[]) {
  return peticiones.filter((p) => p.method === 'GET' && p.url === URL_SESIONES)
}

function escrituras(peticiones: PeticionRegistrada[]) {
  return peticiones.filter((p) => p.method !== 'GET')
}

function dia(nombre: string) {
  return screen.getByRole('group', { name: nombre })
}

function textoEnRol(rol: 'alert' | 'status', texto: string, dentro: HTMLElement = document.body) {
  return within(dentro)
    .queryAllByRole(rol)
    .some((el) => el.textContent?.includes(texto))
}

/** El estilo del primer ancestro posicionado (la tarjeta o su envoltorio). */
function colocado(el: HTMLElement) {
  let actual: HTMLElement | null = el
  while (actual && actual.style.top === '') actual = actual.parentElement
  if (!actual) throw new Error('El elemento no tiene posición')
  return actual.style
}

function campo<T extends HTMLElement = HTMLInputElement>(etiqueta: string) {
  return screen.getByLabelText<T>(etiqueta)
}

async function escribir(user: UserEvent, etiqueta: string, valor: string) {
  await user.clear(campo(etiqueta))
  await user.type(campo(etiqueta), valor)
}

/** Solicitud válida: jueves 10 de 14:00 a 16:00; la fecha de fin se copia sola. */
async function rellenarValida(user: UserEvent) {
  await user.selectOptions(campo<HTMLSelectElement>('Producción'), 'Álbum Raíces · Luna Rivera')
  await escribir(user, 'Fecha de inicio', '2026-12-10')
  await escribir(user, 'Hora de inicio', '14:00')
  await escribir(user, 'Hora de fin', '16:00')
}

const CUERPO_VALIDO = {
  production_id: RAICES.id,
  starts_at: '2026-12-10T14:00:00-05:00',
  ends_at: '2026-12-10T16:00:00-05:00',
  notes: null,
}

async function abrirSolicitud(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: 'Solicitar sesión' }))
  const dialogo = await screen.findByRole('dialog', { name: 'Solicitar sesión' })
  await within(dialogo).findByRole('option', { name: 'Álbum Raíces · Luna Rivera' })
  return dialogo
}

async function abrirDetalle(user: UserEvent, tarjeta: string) {
  await user.click(await screen.findByRole('button', { name: tarjeta }))
  return screen.findByRole('dialog', { name: 'Detalle de la sesión' })
}

/** Nombres de los botones de editar o cancelar del detalle. */
function acciones(detalle: HTMLElement) {
  return within(detalle)
    .queryAllByRole('button')
    .map((b) => b.textContent ?? '')
    .filter((nombre) => /editar|cancelar/i.test(nombre))
}

describe('SessionCalendarPage (artista) — calendario', () => {
  it('el artista ve «Solicitar sesión» y no «Nueva sesión»', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    expect(await screen.findByRole('button', { name: 'Solicitar sesión' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Nueva sesión' })).toBeNull()
    expect(screen.getByRole('button', { name: `Solicitar sesión el ${DIA_9}` })).toBeTruthy()
    expect(screen.queryByRole('button', { name: `Nueva sesión el ${DIA_9}` })).toBeNull()
  })

  it.each(['mes', 'semana'])(
    'pinta los bloques ocupados con su horario visible y sin abrir nada: %s',
    async (vista) => {
      simularSesiones({ busy: [OCUPADO_14_16] })
      const user = renderCalendario(`/sesiones?vista=${vista}&fecha=2026-12-09`)

      const jueves = await waitFor(() => dia(DIA_10))
      const bloque = await within(jueves).findByRole('note', { name: 'Ocupado 14:00–16:00' })

      expect(bloque.textContent).toContain('Ocupado')
      expect(bloque.textContent).toContain('14:00')
      expect(bloque.textContent).toContain('16:00')
      expect(bloque.closest('button')).toBeNull()
      expect(within(dia(DIA_9)).queryByRole('note')).toBeNull()

      await user.click(bloque)
      expect(screen.queryByRole('dialog')).toBeNull()
    },
  )

  it('coloca los ocupados por su hora y comparte carril', async () => {
    simularSesiones({ sesiones: [solicitud(1, SOLICITUD_15_17)], busy: [OCUPADO_14_16] })
    renderCalendario('/sesiones?vista=dia&fecha=2026-12-10')

    const bloque = await screen.findByRole('note', { name: 'Ocupado 14:00–16:00' })
    const tarjeta = screen.getByRole('button', { name: /^15:00–17:00 Álbum Raíces/ })
    const delBloque = colocado(bloque)
    const deLaTarjeta = colocado(tarjeta)

    expect(parseFloat(delBloque.top)).toBeCloseTo(58.33, 1)
    expect(parseFloat(delBloque.height)).toBeCloseTo(8.33, 1)
    expect([delBloque.width, deLaTarjeta.width]).toEqual(['50%', '50%'])
    expect(delBloque.left).not.toBe(deLaTarjeta.left)
  })

  it.each([
    { caso: 'sin sesiones ni ocupados', busy: [], aviso: true },
    { caso: 'con solo un ocupado', busy: [OCUPADO_14_16], aviso: false },
  ])('sin sesiones ni ocupados avisa; con solo ocupados, no: $caso', async ({ busy, aviso }) => {
    const peticiones = simularSesiones({ busy })
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    if (aviso) {
      expect(await screen.findByText('No hay sesiones en este periodo.')).toBeTruthy()
    } else {
      await screen.findByRole('note', { name: 'Ocupado 14:00–16:00' })
      await waitFor(() => expect(rangos(peticiones)).toHaveLength(1))
      expect(screen.queryByText('No hay sesiones en este periodo.')).toBeNull()
    }
  })
})

describe('SessionCalendarPage (artista) — leyenda (§3.9)', () => {
  it('muestra la leyenda con «Ocupado» y marca los bloques', async () => {
    simularSesiones({ busy: [OCUPADO_14_16] })
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')

    const bloque = await screen.findByRole('note', { name: 'Ocupado 14:00–16:00' })
    const items = within(screen.getByRole('list', { name: 'Leyenda' }))
      .getAllByRole('listitem')
      .map((item) => {
        const muestra = item.querySelector('[data-estado], [data-asistencia]')
        expect(muestra?.getAttribute('aria-hidden')).toBe('true')
        return [
          item.textContent?.trim(),
          muestra?.getAttribute('data-estado') ?? muestra?.getAttribute('data-asistencia'),
        ]
      })

    expect(bloque.getAttribute('data-estado')).toBe('ocupado')
    expect(items).toEqual([
      ['Confirmada', 'confirmada'],
      ['Solicitada', 'solicitada'],
      ['Horario ocupado', 'horario-ocupado'],
      ['Sin confirmar', 'sin-confirmar'],
      ['Cancelada', 'cancelada'],
      ['Rechazada', 'rechazada'],
      ['No podrá asistir', 'no-asistira'],
      ['Ocupado', 'ocupado'],
    ])
  })
})

describe('SessionCalendarPage (artista) — solicitudes', () => {
  it('solicita una sesión', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(1))

    const dialogo = await abrirSolicitud(user)
    expect(within(dialogo).getByText(TEXTO_ANTELACION)).toBeTruthy()

    await rellenarValida(user)
    await user.click(within(dialogo).getByRole('button', { name: 'Enviar solicitud' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: URL_SESIONES, body: CUERPO_VALIDO },
    ])
    expect(textoEnRol('status', 'Solicitud enviada.')).toBe(true)
    expect(textoEnRol('status', 'Sesión registrada.')).toBe(false)
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('muestra en el formulario el 422 de antelación', async () => {
    simularSesiones({
      guardar: () =>
        problema(422, 'VALIDATION_ERROR', { errors: { starts_at: [MENSAJE_ANTELACION] } }),
    })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirSolicitud(user)

    await rellenarValida(user)
    await user.click(within(dialogo).getByRole('button', { name: 'Enviar solicitud' }))

    await waitFor(() => expect(textoEnRol('alert', MENSAJE_ANTELACION, dialogo)).toBe(true))
    expect(textoEnRol('alert', 'No se pudo guardar la sesión. Inténtalo de nuevo.')).toBe(false)
    expect(screen.getByRole('dialog', { name: 'Solicitar sesión' })).toBeTruthy()
    expect(textoEnRol('status', 'Solicitud enviada.')).toBe(false)
  })

  it('edita una solicitud pendiente', async () => {
    const peticiones = simularSesiones({ sesiones: [solicitud(1)] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)
    expect(within(detalle).getByRole('button', { name: 'Cancelar solicitud' })).toBeTruthy()
    await user.click(within(detalle).getByRole('button', { name: 'Editar solicitud' }))

    const dialogo = await screen.findByRole('dialog', { name: 'Editar solicitud' })
    await within(dialogo).findByRole('option', { name: 'Álbum Raíces · Luna Rivera' })
    expect(within(dialogo).getByText(TEXTO_ANTELACION)).toBeTruthy()
    expect(campo('Fecha de inicio').value).toBe('2026-12-10')
    expect(campo('Hora de inicio').value).toBe('14:00')

    await escribir(user, 'Hora de fin', '17:00')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(textoEnRol('status', 'Cambios guardados.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      {
        method: 'PUT',
        url: `${URL_SESIONES}/${idDeSesion(1)}`,
        body: {
          ...CUERPO_VALIDO,
          ends_at: '2026-12-10T17:00:00-05:00',
          notes: 'Tomas de voz del segundo sencillo.',
        },
      },
    ])
  })

  it('avisa al artista de que su solicitud choca con un ocupado', async () => {
    simularSesiones({ sesiones: [solicitud(1, SOLICITUD_15_17)], busy: [OCUPADO_14_16] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(
      user,
      '15:00–17:00 Álbum Raíces · Luna Rivera (horario ocupado)',
    )

    expect(within(detalle).getByText(AVISO_OCUPADO)).toBeTruthy()
    expect(within(detalle).getByRole('button', { name: 'Editar solicitud' })).toBeTruthy()
  })
})

describe('SessionCalendarPage (artista) — cancelación', () => {
  it('una confirmada solo se cancela', async () => {
    simularSesiones({ sesiones: [sesion(1)] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, TARJETA)

    expect(within(detalle).getByRole('button', { name: 'Cancelar sesión' })).toBeTruthy()
    expect(within(detalle).queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'Editar solicitud' })).toBeNull()
  })

  it.each([
    { caso: '36 h exactas', ahora: '2026-12-09T07:00:00Z', boton: true },
    { caso: '35 h 59 min', ahora: '2026-12-09T07:01:00Z', boton: false },
  ])('oculta cancelar con menos de 36 horas: $caso', async ({ ahora, boton }) => {
    vi.setSystemTime(new Date(ahora))
    simularSesiones({ sesiones: [sesion(1)] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, TARJETA)

    expect(within(detalle).queryByRole('button', { name: 'Cancelar sesión' }) !== null).toBe(boton)
    expect(detalle.textContent).toContain(PIE_36_H)
    expect(detalle.textContent).toContain(
      'Si necesitas cancelar con menos tiempo, escribe directamente al productor:',
    )
    expect(within(detalle).getByRole('link', { name: CORREO }).getAttribute('href')).toBe(
      `mailto:${CORREO}`,
    )
  })

  it('cancela una solicitud tras confirmar', async () => {
    const peticiones = simularSesiones({ sesiones: [solicitud(1)] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    await user.click(within(detalle).getByRole('button', { name: 'Cancelar solicitud' }))
    const confirmacion = await screen.findByRole('alertdialog', {
      name: '¿Cancelar esta solicitud?',
    })
    expect(
      within(confirmacion).getByText('El productor ya no la verá como pendiente.'),
    ).toBeTruthy()
    expect(escrituras(peticiones)).toHaveLength(0)

    await user.click(within(confirmacion).getByRole('button', { name: 'Sí, cancelar' }))

    await waitFor(() => expect(textoEnRol('status', 'Solicitud cancelada.')).toBe(true))
    expect(textoEnRol('status', 'Sesión cancelada.')).toBe(false)
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/cancel`, body: undefined },
    ])
  })

  it.each([
    {
      caso: 'cancelada',
      sesion: solicitud(1, { status: 'cancelada', cancelled_at: '2026-12-01T16:00:00+00:00' }),
      tarjeta: `${TARJETA} (cancelada)`,
      estado: 'Cancelada',
    },
    {
      caso: 'solicitada que terminó ayer',
      sesion: solicitud(1, {
        starts_at: '2026-12-01T19:00:00+00:00',
        ends_at: '2026-12-01T21:00:00+00:00',
      }),
      tarjeta: `${TARJETA} (sin confirmar)`,
      estado: 'Sin confirmar',
    },
  ])(
    'una cancelada o sin confirmar no tiene acciones: $caso',
    async ({ sesion: laSesion, tarjeta, estado }) => {
      simularSesiones({ sesiones: [laSesion] })
      const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

      const detalle = await abrirDetalle(user, tarjeta)

      expect(within(detalle).getByText(estado)).toBeTruthy()
      expect(acciones(detalle)).toEqual([])
    },
  )
})

describe('SessionCalendarPage (artista) — solicitud rechazada (§3.10)', () => {
  it.each([
    { caso: 'con motivo', motivo: 'Ese día no hay ingeniero.' },
    { caso: 'sin motivo', motivo: null },
  ])('el artista ve su solicitud rechazada y el motivo: $caso', async ({ motivo }) => {
    simularSesiones({
      sesiones: [
        solicitud(1, {
          status: 'rechazada',
          rejected_at: '2026-12-02T16:00:00+00:00',
          rejection_reason: motivo,
        }),
      ],
    })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const tarjeta = await screen.findByRole('button', { name: `${TARJETA} (rechazada)` })
    expect(tarjeta.getAttribute('data-estado')).toBe('rechazada')
    expect(tarjeta.textContent).toContain('Rechazada · Luna Rivera')

    const detalle = await abrirDetalle(user, `${TARJETA} (rechazada)`)

    expect(within(detalle).getByText('Rechazada')).toBeTruthy()
    if (motivo) {
      expect(within(detalle).getByText('Motivo del rechazo')).toBeTruthy()
      expect(within(detalle).getByText(motivo)).toBeTruthy()
    } else {
      expect(within(detalle).queryByText('Motivo del rechazo')).toBeNull()
    }
    expect(acciones(detalle)).toEqual([])
    expect(within(detalle).queryByText(new RegExp(PIE_36_H))).toBeNull()
  })
})

describe('SessionCalendarPage (artista) — UI Figma (TS-76)', () => {
  it('el detalle del artista no repite su nombre', async () => {
    simularSesiones({ sesiones: [sesion(1)] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, TARJETA)

    expect(within(detalle).queryByText('Artista')).toBeNull()
    for (const etiqueta of ['Horario', 'Producción relacionada', 'Nota']) {
      expect(within(detalle).getByText(etiqueta)).toBeTruthy()
    }
  })
})

const PREGUNTA = '¿Podrás asistir?'
const URL_ASISTENCIA = `${URL_SESIONES}/${idDeSesion(1)}/attendance`

/** Abre la única sesión del calendario, sin depender del sufijo de su nombre. */
async function abrirLaSesion(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: /Álbum Raíces · Luna Rivera/ }))
  return screen.findByRole('dialog', { name: 'Detalle de la sesión' })
}

function pregunta(detalle: HTMLElement) {
  return within(detalle).queryByRole('group', { name: PREGUNTA })
}

function botonDeAsistencia(detalle: HTMLElement, nombre: 'Asistiré' | 'No podré asistir') {
  return within(detalle).getByRole<HTMLButtonElement>('button', { name: nombre })
}

function pulsados(detalle: HTMLElement) {
  return (['Asistiré', 'No podré asistir'] as const).map((nombre) =>
    botonDeAsistencia(detalle, nombre).getAttribute('aria-pressed'),
  )
}

describe('SessionCalendarPage (artista) — asistencia (TS-102)', () => {
  it.each([
    { respuesta: 'sin_responder' as const, esperado: ['false', 'false'] },
    { respuesta: 'asistira' as const, esperado: ['true', 'false'] },
    { respuesta: 'no_asistira' as const, esperado: ['false', 'true'] },
  ])(
    'pregunta si asistirá a una confirmada futura: $respuesta',
    async ({ respuesta, esperado }) => {
      simularSesiones({ sesiones: [sesion(1, { artist_attendance: respuesta })] })
      const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

      const detalle = await abrirLaSesion(user)

      expect(pregunta(detalle)).not.toBeNull()
      expect(within(detalle).getByText(PREGUNTA)).toBeTruthy()
      expect(pulsados(detalle)).toEqual(esperado)
    },
  )

  it.each([
    { boton: 'Asistiré' as const, attendance: 'asistira', esperado: ['true', 'false'] },
    { boton: 'No podré asistir' as const, attendance: 'no_asistira', esperado: ['false', 'true'] },
  ])(
    'responde y el detalle refleja la respuesta: $attendance',
    async ({ boton, attendance, esperado }) => {
      const peticiones = simularSesiones({ sesiones: [sesion(1)] })
      const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
      const detalle = await abrirLaSesion(user)

      await user.click(botonDeAsistencia(detalle, boton))

      await waitFor(() => expect(pulsados(detalle)).toEqual(esperado))
      expect(escrituras(peticiones)).toEqual([
        { method: 'PUT', url: URL_ASISTENCIA, body: { attendance } },
      ])
      expect(screen.getByRole('dialog', { name: 'Detalle de la sesión' })).toBe(detalle)
      await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
    },
  )

  it('no repite la respuesta que ya dio', async () => {
    const peticiones = simularSesiones({ sesiones: [sesion(1, { artist_attendance: 'asistira' })] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirLaSesion(user)

    await user.click(botonDeAsistencia(detalle, 'Asistiré'))
    await user.click(botonDeAsistencia(detalle, 'No podré asistir'))

    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))
    expect(escrituras(peticiones)[0].body).toEqual({ attendance: 'no_asistira' })
  })

  it('no responde dos veces mientras guarda', async () => {
    let completar: (respuesta: RespuestaSimulada) => void = () => undefined
    const peticiones = simularSesiones({
      sesiones: [sesion(1)],
      asistencia: () =>
        new Promise<RespuestaSimulada>((resolve) => {
          completar = resolve
        }),
    })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirLaSesion(user)

    await user.click(botonDeAsistencia(detalle, 'Asistiré'))
    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))

    expect(botonDeAsistencia(detalle, 'Asistiré').disabled).toBe(true)
    expect(botonDeAsistencia(detalle, 'No podré asistir').disabled).toBe(true)
    await user.click(botonDeAsistencia(detalle, 'No podré asistir'))
    expect(escrituras(peticiones)).toHaveLength(1)

    completar({ status: 200, data: { data: sesion(1, { artist_attendance: 'asistira' }) } })
    await waitFor(() => expect(pulsados(detalle)).toEqual(['true', 'false']))
  })

  it.each([
    { caso: 'solicitada', laSesion: solicitud(1, { artist_attendance: 'asistira' }), hay: false },
    {
      caso: 'cancelada',
      laSesion: sesion(1, { status: 'cancelada', cancelled_at: '2026-12-01T16:00:00+00:00' }),
      hay: false,
    },
    {
      caso: 'rechazada',
      laSesion: solicitud(1, { status: 'rechazada', rejected_at: '2026-12-01T16:00:00+00:00' }),
      hay: false,
    },
    {
      caso: 'confirmada que empieza justo ahora',
      laSesion: sesion(1, {
        starts_at: '2026-12-02T15:00:00+00:00',
        ends_at: '2026-12-02T17:00:00+00:00',
      }),
      hay: false,
    },
    {
      caso: 'confirmada que empieza dentro de un minuto',
      laSesion: sesion(1, {
        starts_at: '2026-12-02T15:01:00+00:00',
        ends_at: '2026-12-02T17:00:00+00:00',
      }),
      hay: true,
    },
  ])('solo pregunta en una confirmada que no ha empezado: $caso', async ({ laSesion, hay }) => {
    simularSesiones({ sesiones: [laSesion] })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirLaSesion(user)

    expect(pregunta(detalle) !== null).toBe(hay)
    expect(within(detalle).queryByRole('button', { name: 'Asistiré' }) !== null).toBe(hay)
  })

  it('no pregunta si la sesión empezó después de cargar el calendario', async () => {
    const peticiones = simularSesiones({
      sesiones: [
        sesion(1, { starts_at: '2026-12-02T15:05:00+00:00', ends_at: '2026-12-02T17:00:00+00:00' }),
      ],
    })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    await screen.findByRole('button', { name: /Álbum Raíces · Luna Rivera/ })

    // La pestaña quedó abierta: la sesión empieza sin que el calendario se vuelva a pedir.
    vi.setSystemTime(new Date('2026-12-02T15:10:00Z'))
    const detalle = await abrirLaSesion(user)

    expect(rangos(peticiones)).toHaveLength(1)
    expect(pregunta(detalle)).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'Asistiré' })).toBeNull()
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada; mensaje: string }>([
    {
      caso: '422 errors.status',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { status: ['Solo se responde a una sesión confirmada.'] },
      }),
      mensaje: 'Solo se responde a una sesión confirmada.',
    },
    {
      caso: '422 errors.starts_at',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { starts_at: ['La sesión ya empezó.'] },
      }),
      mensaje: 'La sesión ya empezó.',
    },
    {
      caso: '500',
      respuesta: problema(500, 'INTERNAL_ERROR'),
      mensaje: 'No se pudo guardar tu respuesta. Inténtalo de nuevo.',
    },
  ])('un error al responder cierra el detalle y avisa: $caso', async ({ respuesta, mensaje }) => {
    const peticiones = simularSesiones({ sesiones: [sesion(1)], asistencia: () => respuesta })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirLaSesion(user)

    await user.click(botonDeAsistencia(detalle, 'No podré asistir'))

    await waitFor(() => expect(textoEnRol('alert', mensaje)).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('el artista ve la marca en su sesión', async () => {
    simularSesiones({ sesiones: [sesion(1, { artist_attendance: 'no_asistira' })] })
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const tarjeta = await screen.findByRole('button', { name: `${TARJETA} (no podrá asistir)` })

    expect(tarjeta.getAttribute('data-asistencia')).toBe('no-asistira')
    expect(tarjeta.getAttribute('data-estado')).toBe('confirmada')
  })
})
