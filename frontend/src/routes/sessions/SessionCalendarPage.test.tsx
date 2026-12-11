import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StudioSession } from '@/routes/sessions/sessionApi'
import SessionCalendarPage from '@/routes/sessions/SessionCalendarPage'
import {
  pagina,
  problema,
  restaurarApi,
  simularApi,
  type PeticionRegistrada,
  type RespuestaSimulada,
} from '@/test/api'
import {
  deProduccion,
  idDeSesion,
  MAREAS,
  RAICES,
  respuestaDeCalendario,
  sesion,
} from '@/test/sesiones'

/*
 * TS-33 (HU-22) — spec frontend HU-22 §4, tests 1 a 25, 28 y 29.
 * TS-34 (HU-23) — spec frontend HU-23 §4, tests 12 a 15, 18, 19 y 21 a 26 (productor),
 * y el #8b de HU-22 (carriles por grupo);
 * TS-76 — spec frontend TS-76 §4, tests 1, 2, 3 y 5, y la enmienda de §4.1;
 * TS-102 — spec frontend TS-102 §4, tests 8 a 13 (el 13 enmienda el #22 de HU-23);
 * los del artista están en SessionCalendarArtist.test.tsx.
 *
 * Contrato de /api/v1/studio-sessions: spec backend HU-22 §3.5-§3.8, §3.10 y
 * §3.12; el selector usa GET /api/v1/productions con `per_page` (§3.13).
 * Todos los casos fijan `vista` y `fecha` en la URL, salvo el 2, que fija el
 * reloj (solo `Date`, para no romper los temporizadores de user-event).
 * `Ubicacion` expone la búsqueda de la URL: los tests 3 y 4 comprueban que la
 * vista y la fecha viven en la URL y no solo en el estado local.
 */
const URL_SESIONES = '/api/v1/studio-sessions'
const URL_PRODUCCIONES = '/api/v1/productions'

const DIA_9 = 'miércoles, 9 de diciembre de 2026'
const DIA_10 = 'jueves, 10 de diciembre de 2026'
const TARJETA = '14:00–16:00 Álbum Raíces · Luna Rivera'

const MENSAJE_SOLAPE = 'El horario se superpone con otra sesión confirmada.'

function rango(desde: string, hasta: string) {
  return { from: `${desde}T00:00:00-05:00`, to: `${hasta}T00:00:00-05:00` }
}

const RANGO_DICIEMBRE = rango('2026-11-30', '2027-01-04')

type Responder = (peticion: PeticionRegistrada) => RespuestaSimulada | Promise<RespuestaSimulada>

interface Respuestas {
  calendario?: Responder
  producciones?: Responder
  guardar?: Responder
  cancelar?: Responder
  confirmar?: Responder
  rechazar?: Responder
}

/** Enruta cada petición a su respuesta; lo que el caso no declara responde bien. */
function simularSesiones(respuestas: Respuestas = {}) {
  return simularApi((p) => {
    if (p.method === 'GET' && p.url === URL_SESIONES) {
      return (respuestas.calendario ?? (() => respuestaDeCalendario([])))(p)
    }
    if (p.method === 'GET' && p.url === URL_PRODUCCIONES) {
      return (respuestas.producciones ?? (() => pagina([RAICES, MAREAS])))(p)
    }
    if (p.url.endsWith('/cancel')) {
      return (
        respuestas.cancelar ??
        (() => ({
          status: 200,
          data: {
            data: sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' }),
          },
        }))
      )(p)
    }
    if (p.url.endsWith('/reject')) {
      return (
        respuestas.rechazar ??
        (() => ({
          status: 200,
          data: {
            data: sesion(1, { status: 'rechazada', rejected_at: '2026-12-02T16:00:00+00:00' }),
          },
        }))
      )(p)
    }
    if (p.url.endsWith('/confirm')) {
      return (
        respuestas.confirmar ??
        (() => ({ status: 200, data: { data: sesion(1, { status: 'confirmada' }) } }))
      )(p)
    }
    if (p.method === 'POST' || p.method === 'PUT') {
      return (
        respuestas.guardar ??
        (() => ({ status: p.method === 'POST' ? 201 : 200, data: { data: sesion(9) } }))
      )(p)
    }
    return { status: 404, data: {} }
  })
}

function conSesiones(...sesiones: StudioSession[]): Respuestas {
  return { calendario: () => respuestaDeCalendario(sesiones) }
}

function Ubicacion() {
  const { search } = useLocation()
  return <span data-testid="ubicacion">{search}</span>
}

function renderCalendario(
  ruta: string,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
): UserEvent {
  const user = userEvent.setup()

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route
            path="/sesiones"
            element={
              <>
                <SessionCalendarPage />
                <Ubicacion />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return user
}

function parametrosDeLaUrl() {
  const busqueda = new URLSearchParams(screen.getByTestId('ubicacion').textContent ?? '')
  return { vista: busqueda.get('vista'), fecha: busqueda.get('fecha') }
}

function rangos(peticiones: PeticionRegistrada[]) {
  return peticiones.filter((p) => p.method === 'GET' && p.url === URL_SESIONES).map((p) => p.params)
}

function escrituras(peticiones: PeticionRegistrada[]) {
  return peticiones.filter((p) => p.method !== 'GET')
}

function botonDeVista(nombre: 'Mes' | 'Semana' | 'Día') {
  return within(screen.getByRole('group', { name: 'Vista' })).getByRole('button', { name: nombre })
}

function periodo(nombre: string) {
  return screen.findByRole('heading', { level: 2, name: nombre })
}

function dia(nombre: string) {
  return screen.getByRole('group', { name: nombre })
}

function textoEnRol(rol: 'alert' | 'status', texto: string, dentro: HTMLElement = document.body) {
  return within(dentro)
    .queryAllByRole(rol)
    .some((el) => el.textContent?.includes(texto))
}

/** `top` y `height` del primer ancestro posicionado de la tarjeta, en %. */
function posicion(tarjeta: HTMLElement) {
  let el: HTMLElement | null = tarjeta
  while (el && el.style.top === '') el = el.parentElement
  if (!el) throw new Error('La tarjeta no tiene posición')
  expect(el.style.top).toMatch(/%$/)
  expect(el.style.height).toMatch(/%$/)
  return { top: parseFloat(el.style.top), height: parseFloat(el.style.height) }
}

function campo<T extends HTMLElement = HTMLInputElement>(etiqueta: string) {
  return screen.getByLabelText<T>(etiqueta)
}

function selectorDeProduccion() {
  return campo<HTMLSelectElement>('Producción')
}

async function escribir(user: UserEvent, etiqueta: string, valor: string) {
  await user.clear(campo(etiqueta))
  await user.type(campo(etiqueta), valor)
}

interface Valores {
  produccion?: string
  fechaInicio?: string
  horaInicio?: string
  fechaFin?: string
  horaFin?: string
}

/** Sesión válida: jueves 10 de 14:00 a 16:00; la fecha de fin se copia sola. */
const VALIDA: Valores = {
  produccion: 'Álbum Raíces · Luna Rivera',
  fechaInicio: '2026-12-10',
  horaInicio: '14:00',
  horaFin: '16:00',
}

const VALORES_VALIDOS = {
  produccion: RAICES.id,
  fechaInicio: '2026-12-10',
  horaInicio: '14:00',
  fechaFin: '2026-12-10',
  horaFin: '16:00',
}

const CUERPO_VALIDO = {
  production_id: RAICES.id,
  starts_at: '2026-12-10T14:00:00-05:00',
  ends_at: '2026-12-10T16:00:00-05:00',
  notes: null,
}

async function rellenar(user: UserEvent, valores: Valores) {
  if (valores.produccion) await user.selectOptions(selectorDeProduccion(), valores.produccion)
  if (valores.fechaInicio) await escribir(user, 'Fecha de inicio', valores.fechaInicio)
  if (valores.horaInicio) await escribir(user, 'Hora de inicio', valores.horaInicio)
  if (valores.fechaFin) await escribir(user, 'Fecha de fin', valores.fechaFin)
  if (valores.horaFin) await escribir(user, 'Hora de fin', valores.horaFin)
}

function valoresDelFormulario() {
  return {
    produccion: selectorDeProduccion().value,
    fechaInicio: campo('Fecha de inicio').value,
    horaInicio: campo('Hora de inicio').value,
    fechaFin: campo('Fecha de fin').value,
    horaFin: campo('Hora de fin').value,
  }
}

/** Abre «Nueva sesión» y espera a que el selector tenga las producciones. */
async function abrirAlta(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: 'Nueva sesión' }))
  const dialogo = await screen.findByRole('dialog', { name: 'Nueva sesión' })
  await within(dialogo).findByRole('option', { name: 'Álbum Raíces · Luna Rivera' })
  return dialogo
}

async function abrirDetalle(user: UserEvent, tarjeta: string) {
  await user.click(await screen.findByRole('button', { name: tarjeta }))
  return screen.findByRole('dialog', { name: 'Detalle de la sesión' })
}

async function abrirConfirmacion(user: UserEvent) {
  const detalle = await abrirDetalle(user, TARJETA)
  await user.click(within(detalle).getByRole('button', { name: 'Cancelar sesión' }))
  return screen.findByRole('alertdialog', { name: '¿Cancelar esta sesión?' })
}

function siCancelar() {
  return screen.getByRole<HTMLButtonElement>('button', { name: 'Sí, cancelar' })
}

afterEach(() => {
  cleanup()
  restaurarApi()
  vi.useRealTimers()
})

describe('SessionCalendarPage — calendario', () => {
  it('pide las semanas completas del mes en UTC-5', async () => {
    const peticiones = simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sesiones de estudio' }),
    ).toBeTruthy()
    expect(await periodo('diciembre de 2026')).toBeTruthy()
    await waitFor(() => expect(rangos(peticiones)).toEqual([RANGO_DICIEMBRE]))
    expect(botonDeVista('Mes').getAttribute('aria-pressed')).toBe('true')
    expect(botonDeVista('Semana').getAttribute('aria-pressed')).not.toBe('true')
    expect(botonDeVista('Día').getAttribute('aria-pressed')).not.toBe('true')
  })

  it.each([
    { caso: 'sin parámetros', ruta: '/sesiones' },
    { caso: 'vista=anual&fecha=ayer', ruta: '/sesiones?vista=anual&fecha=ayer' },
  ])('abre el mes de hoy en Ecuador si la URL no lo dice: $caso', async ({ ruta }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T03:00:00Z'))
    const peticiones = simularSesiones()
    renderCalendario(ruta)

    expect(await periodo('noviembre de 2026')).toBeTruthy()
    expect(botonDeVista('Mes').getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(rangos(peticiones)).toEqual([rango('2026-10-26', '2026-12-07')]))
  })

  it('cambia de vista sin perder la fecha', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    await periodo('diciembre de 2026')

    await user.click(botonDeVista('Semana'))
    expect(await periodo('7–13 de diciembre de 2026')).toBeTruthy()
    expect(botonDeVista('Semana').getAttribute('aria-pressed')).toBe('true')
    expect(parametrosDeLaUrl()).toEqual({ vista: 'semana', fecha: '2026-12-09' })

    await user.click(botonDeVista('Día'))
    expect(await periodo(DIA_9)).toBeTruthy()
    expect(botonDeVista('Día').getAttribute('aria-pressed')).toBe('true')
    expect(parametrosDeLaUrl()).toEqual({ vista: 'dia', fecha: '2026-12-09' })

    await waitFor(() =>
      expect(rangos(peticiones)).toEqual([
        RANGO_DICIEMBRE,
        rango('2026-12-07', '2026-12-14'),
        rango('2026-12-09', '2026-12-10'),
      ]),
    )
  })

  it.each([
    {
      vista: 'mes',
      boton: 'Mes siguiente',
      inicial: RANGO_DICIEMBRE,
      titulo: 'enero de 2027',
      fecha: '2027-01-01',
      nuevo: rango('2026-12-28', '2027-02-01'),
    },
    {
      vista: 'semana',
      boton: 'Semana anterior',
      inicial: rango('2026-12-07', '2026-12-14'),
      titulo: '30 de noviembre – 6 de diciembre de 2026',
      fecha: '2026-12-02',
      nuevo: rango('2026-11-30', '2026-12-07'),
    },
    {
      vista: 'dia',
      boton: 'Día siguiente',
      inicial: rango('2026-12-09', '2026-12-10'),
      titulo: DIA_10,
      fecha: '2026-12-10',
      nuevo: rango('2026-12-10', '2026-12-11'),
    },
  ])('navega en cada vista: $vista', async ({ vista, boton, inicial, titulo, fecha, nuevo }) => {
    const peticiones = simularSesiones()
    const user = renderCalendario(`/sesiones?vista=${vista}&fecha=2026-12-09`)
    await waitFor(() => expect(rangos(peticiones)).toEqual([inicial]))

    await user.click(screen.getByRole('button', { name: boton }))

    expect(await periodo(titulo)).toBeTruthy()
    expect(parametrosDeLaUrl()).toEqual({ vista, fecha })
    await waitFor(() => expect(rangos(peticiones)).toEqual([inicial, nuevo]))
  })

  it('pinta cada sesión en su día de Ecuador', async () => {
    simularSesiones(
      conSesiones(
        sesion(1, { starts_at: '2026-12-10T04:00:00+00:00', ends_at: '2026-12-10T06:00:00+00:00' }),
      ),
    )
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const nombre = '23:00–01:00 Álbum Raíces · Luna Rivera'

    const miercoles = await waitFor(() => dia(DIA_9))
    expect(await within(miercoles).findByRole('button', { name: nombre })).toBeTruthy()
    expect(within(dia(DIA_10)).queryByRole('button', { name: nombre })).toBeNull()
  })

  it('coloca las sesiones por su hora en semana y día', async () => {
    simularSesiones(conSesiones(sesion(1)))
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')

    const jueves = await waitFor(() => dia(DIA_10))
    const { top, height } = posicion(await within(jueves).findByRole('button', { name: TARJETA }))
    expect(top).toBeCloseTo(58.33, 1)
    expect(height).toBeCloseTo(8.33, 1)
    expect(within(dia(DIA_9)).queryByRole('button', { name: TARJETA })).toBeNull()
  })

  it('parte en dos días la sesión que cruza la medianoche', async () => {
    simularSesiones(
      conSesiones(
        sesion(1, { starts_at: '2026-12-10T03:00:00+00:00', ends_at: '2026-12-10T07:00:00+00:00' }),
      ),
    )
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const nombre = '22:00–02:00 Álbum Raíces · Luna Rivera'

    const miercoles = await waitFor(() => dia(DIA_9))
    const antes = posicion(await within(miercoles).findByRole('button', { name: nombre }))
    const despues = posicion(within(dia(DIA_10)).getByRole('button', { name: nombre }))

    expect(antes.top).toBeCloseTo(91.67, 1)
    expect(antes.height).toBeCloseTo(8.33, 1)
    expect(despues.top).toBe(0)
    expect(despues.height).toBeCloseTo(8.33, 1)
  })

  it('muestra la cancelada y la nueva en la misma franja', async () => {
    simularSesiones(
      conSesiones(
        sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' }),
        sesion(2, deProduccion(MAREAS)),
      ),
    )
    renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')

    const jueves = await waitFor(() => dia(DIA_10))
    const cancelada = await within(jueves).findByRole('button', {
      name: `${TARJETA} (cancelada)`,
    })
    const nueva = within(jueves).getByRole('button', { name: '14:00–16:00 EP Mareas · Sol Vega' })

    // Se reparten la columna para que las dos se puedan pulsar.
    expect([cancelada.style.width, nueva.style.width]).toEqual(['50%', '50%'])
    expect(cancelada.style.left).not.toBe(nueva.style.left)
  })

  it('una tarjeta que no se cruza ocupa todo el ancho', async () => {
    simularSesiones(
      conSesiones(
        sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' }),
        sesion(2, deProduccion(MAREAS)),
        sesion(3, { starts_at: '2026-12-10T23:00:00+00:00', ends_at: '2026-12-11T01:00:00+00:00' }),
      ),
    )
    renderCalendario('/sesiones?vista=dia&fecha=2026-12-10')

    const sola = await screen.findByRole('button', {
      name: '18:00–20:00 Álbum Raíces · Luna Rivera',
    })
    const nueva = screen.getByRole('button', { name: '14:00–16:00 EP Mareas · Sol Vega' })

    expect([sola.style.width, sola.style.left]).toEqual(['100%', '0%'])
    expect(nueva.style.width).toBe('50%')
  })

  it('avisa si el periodo no tiene sesiones', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    expect(await screen.findByText('No hay sesiones en este periodo.')).toBeTruthy()
    expect(dia(DIA_9)).toBeTruthy()
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada }>([
    { caso: '500', respuesta: problema(500, 'INTERNAL_ERROR') },
    { caso: 'error de red', respuesta: 'error de red' },
  ])('avisa si no se pudo cargar el calendario: $caso', async ({ respuesta }) => {
    simularSesiones({ calendario: () => respuesta })
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    await waitFor(() => expect(textoEnRol('alert', 'No se pudo cargar el calendario.')).toBe(true))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Mes siguiente' }).disabled).toBe(
      false,
    )
    expect(screen.getByRole('group', { name: 'Vista' })).toBeTruthy()
  })
})

describe('SessionCalendarPage — detalle, formulario y cancelación', () => {
  it.each<{
    caso: string
    sesion: StudioSession
    tarjeta: string
    textos: string[]
    ausentes?: string[]
  }>([
    {
      caso: 'mismo día, con notas',
      sesion: sesion(1),
      tarjeta: TARJETA,
      textos: [
        'Luna Rivera',
        `${DIA_10} · 14:00–16:00`,
        'Álbum Raíces',
        'Confirmada',
        'Productor',
        'Tomas de voz del segundo sencillo.',
      ],
    },
    {
      caso: 'sin notas',
      sesion: sesion(1, { notes: null }),
      tarjeta: TARJETA,
      textos: ['Sin notas.'],
    },
    {
      caso: 'cruza la medianoche',
      sesion: sesion(1, {
        starts_at: '2026-12-10T03:00:00+00:00',
        ends_at: '2026-12-10T07:00:00+00:00',
      }),
      tarjeta: '22:00–02:00 Álbum Raíces · Luna Rivera',
      textos: [`${DIA_9}, 22:00 – ${DIA_10}, 02:00`],
    },
    {
      caso: 'la registró el artista',
      sesion: sesion(1, {
        ...deProduccion(MAREAS),
        status: 'solicitada',
        creator: { role: 'artista', name: 'Vera Solís' },
      }),
      tarjeta: '14:00–16:00 EP Mareas · Sol Vega (solicitada)',
      textos: ['Sol Vega', 'EP Mareas', 'Solicitada', 'Vera Solís'],
      ausentes: ['Productor'],
    },
  ])(
    'abre el detalle de la sesión: $caso',
    async ({ sesion: laSesion, tarjeta, textos, ausentes = [] }) => {
      // Con el reloj real, desde el 10 de diciembre la solicitud ya pasó y se pinta «sin confirmar».
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(AHORA))
      simularSesiones(conSesiones(laSesion))
      const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

      const detalle = await abrirDetalle(user, tarjeta)

      for (const etiqueta of [
        'Artista',
        'Horario',
        'Producción relacionada',
        'Estado',
        'Registrada por',
        'Nota',
      ]) {
        expect(within(detalle).getByText(etiqueta)).toBeTruthy()
      }
      for (const texto of textos) expect(within(detalle).getByText(texto)).toBeTruthy()
      for (const texto of ausentes) expect(within(detalle).queryByText(texto)).toBeNull()
    },
  )

  it('una sesión cancelada no se edita ni se cancela', async () => {
    simularSesiones(
      conSesiones(sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' })),
    )
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, `${TARJETA} (cancelada)`)

    expect(within(detalle).getByText('Cancelada')).toBeTruthy()
    expect(within(detalle).queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'Cancelar sesión' })).toBeNull()
  })

  it('registra una sesión', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(1))

    const dialogo = await abrirAlta(user)

    expect(
      peticiones
        .filter((p) => p.method === 'GET' && p.url === URL_PRODUCCIONES)
        .map((p) => p.params),
    ).toEqual([{ page: 1, per_page: 100 }])
    expect(within(dialogo).getByRole('option', { name: 'Selecciona una producción' })).toBeTruthy()
    expect(within(dialogo).getByRole('option', { name: 'EP Mareas · Sol Vega' })).toBeTruthy()

    await rellenar(user, VALIDA)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: URL_SESIONES, body: CUERPO_VALIDO },
    ])
    expect(textoEnRol('status', 'Sesión registrada.')).toBe(true)
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('el selector se refresca cuando cambian las producciones', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09', queryClient)
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(1))
    await abrirAlta(user)
    const selector = () =>
      peticiones.filter((p) => p.method === 'GET' && p.url === URL_PRODUCCIONES)
    expect(selector()).toHaveLength(1)

    // Lo que hacen el alta, la edición y el borrado de una producción.
    await queryClient.invalidateQueries({ queryKey: ['productions', 'list'] })

    await waitFor(() => expect(selector()).toHaveLength(2))
  })

  it('la fecha de fin sigue a la de inicio hasta que se cambia', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)

    await escribir(user, 'Fecha de inicio', '2026-12-10')
    expect(campo('Fecha de fin').value).toBe('2026-12-10')

    await escribir(user, 'Fecha de fin', '2026-12-11')
    await escribir(user, 'Fecha de inicio', '2026-12-09')
    expect(campo('Fecha de fin').value).toBe('2026-12-11')

    await rellenar(user, {
      produccion: 'Álbum Raíces · Luna Rivera',
      fechaInicio: '2026-12-10',
      horaInicio: '22:00',
      horaFin: '02:00',
    })
    expect(campo('Fecha de fin').value).toBe('2026-12-11')
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))
    expect(escrituras(peticiones)[0].body).toEqual({
      production_id: RAICES.id,
      starts_at: '2026-12-10T22:00:00-05:00',
      ends_at: '2026-12-11T02:00:00-05:00',
      notes: null,
    })
  })

  it.each<{ caso: string; valores: Valores; errores: Record<string, string> }>([
    {
      caso: 'formulario vacío',
      valores: {},
      errores: {
        Producción: 'Selecciona una producción.',
        'Fecha de inicio': 'Indica la fecha de inicio.',
        'Hora de inicio': 'Indica la hora de inicio.',
        'Fecha de fin': 'Indica la fecha de fin.',
        'Hora de fin': 'Indica la hora de fin.',
      },
    },
    {
      caso: 'fin igual al inicio',
      valores: { ...VALIDA, horaFin: '14:00' },
      errores: { 'Hora de fin': 'El fin debe ser posterior al inicio.' },
    },
    {
      caso: 'fin anterior el mismo día',
      valores: { ...VALIDA, horaFin: '13:00' },
      errores: { 'Hora de fin': 'El fin debe ser posterior al inicio.' },
    },
    {
      caso: 'fecha de fin anterior',
      valores: { ...VALIDA, fechaFin: '2026-12-09' },
      errores: { 'Hora de fin': 'El fin debe ser posterior al inicio.' },
    },
  ])('valida en el cliente sin llamar a la API: $caso', async ({ valores, errores }) => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)

    await rellenar(user, valores)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    for (const [etiqueta, mensaje] of Object.entries(errores)) {
      expect(await within(dialogo).findByText(mensaje)).toBeTruthy()
      expect(campo(etiqueta).getAttribute('aria-invalid')).toBe('true')
    }
    if (!('Producción' in errores)) {
      expect(selectorDeProduccion().getAttribute('aria-invalid')).not.toBe('true')
    }
    expect(escrituras(peticiones)).toHaveLength(0)
  })

  it('deja al servidor el máximo de las notas', async () => {
    const peticiones = simularSesiones()
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)
    const notas = 'x'.repeat(2001)

    await rellenar(user, VALIDA)
    await user.click(campo<HTMLTextAreaElement>('Notas'))
    await user.paste(notas)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))
    expect(escrituras(peticiones)[0].body).toEqual({ ...CUERPO_VALIDO, notes: notas })
  })

  it('alerta y bloquea el solape', async () => {
    simularSesiones({
      guardar: () => problema(422, 'VALIDATION_ERROR', { errors: { starts_at: [MENSAJE_SOLAPE] } }),
    })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)

    await rellenar(user, VALIDA)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    await waitFor(() => expect(textoEnRol('alert', MENSAJE_SOLAPE, dialogo)).toBe(true))
    expect(textoEnRol('alert', 'Revisa los datos de la sesión.')).toBe(false)
    expect(screen.getByRole('dialog', { name: 'Nueva sesión' })).toBeTruthy()
    expect(valoresDelFormulario()).toEqual(VALORES_VALIDOS)
    expect(selectorDeProduccion().getAttribute('aria-invalid')).not.toBe('true')
    expect(campo('Hora de fin').getAttribute('aria-invalid')).not.toBe('true')
    expect(textoEnRol('status', 'Sesión registrada.')).toBe(false)
  })

  it.each([
    {
      caso: 'production_id con artista inactivo',
      clave: 'production_id',
      mensaje: 'No se puede agendar una sesión para un artista inactivo.',
      etiqueta: 'Producción',
    },
    {
      caso: 'ends_at',
      clave: 'ends_at',
      mensaje: 'El campo ends at debe ser una fecha posterior a starts at.',
      etiqueta: 'Hora de fin',
    },
    {
      caso: 'notes',
      clave: 'notes',
      mensaje: 'El campo notes no debe tener más de 2000 caracteres.',
      etiqueta: 'Notas',
    },
  ])('muestra en su campo el 422 del servidor: $caso', async ({ clave, mensaje, etiqueta }) => {
    simularSesiones({
      guardar: () => problema(422, 'VALIDATION_ERROR', { errors: { [clave]: [mensaje] } }),
    })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)

    await rellenar(user, VALIDA)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    expect(await within(dialogo).findByText(mensaje)).toBeTruthy()
    expect(campo(etiqueta).getAttribute('aria-invalid')).toBe('true')
    expect(textoEnRol('alert', mensaje)).toBe(false)
    for (const otra of ['Producción', 'Hora de fin', 'Notas'].filter((e) => e !== etiqueta)) {
      expect(campo(otra).getAttribute('aria-invalid')).not.toBe('true')
    }
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada }>([
    { caso: '500', respuesta: problema(500, 'INTERNAL_ERROR') },
    { caso: 'error de red', respuesta: 'error de red' },
  ])('un error del servidor o de red conserva lo escrito: $caso', async ({ respuesta }) => {
    simularSesiones({ guardar: () => respuesta })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)

    await rellenar(user, VALIDA)
    await user.click(within(dialogo).getByRole('button', { name: 'Registrar' }))

    await waitFor(() =>
      expect(
        textoEnRol('alert', 'No se pudo guardar la sesión. Inténtalo de nuevo.', dialogo),
      ).toBe(true),
    )
    expect(screen.getByRole('dialog', { name: 'Nueva sesión' })).toBeTruthy()
    expect(valoresDelFormulario()).toEqual(VALORES_VALIDOS)
  })

  it('no registra dos veces mientras guarda', async () => {
    let completar: (respuesta: RespuestaSimulada) => void = () => undefined
    const peticiones = simularSesiones({
      guardar: () =>
        new Promise<RespuestaSimulada>((resolve) => {
          completar = resolve
        }),
    })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    const dialogo = await abrirAlta(user)
    const registrar = () =>
      within(dialogo).getByRole<HTMLButtonElement>('button', { name: 'Registrar' })

    await rellenar(user, VALIDA)
    await user.click(registrar())
    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))

    expect(registrar().disabled).toBe(true)
    await user.click(registrar())
    expect(escrituras(peticiones)).toHaveLength(1)

    completar({ status: 201, data: { data: sesion(9) } })
    await waitFor(() => expect(textoEnRol('status', 'Sesión registrada.')).toBe(true))
  })

  it('edita la sesión con PUT completo', async () => {
    const peticiones = simularSesiones(conSesiones(sesion(1)))
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, TARJETA)
    await user.click(within(detalle).getByRole('button', { name: 'Editar' }))

    const dialogo = await screen.findByRole('dialog', { name: 'Editar sesión' })
    expect(screen.queryByRole('dialog', { name: 'Detalle de la sesión' })).toBeNull()
    await within(dialogo).findByRole('option', { name: 'EP Mareas · Sol Vega' })
    expect(valoresDelFormulario()).toEqual(VALORES_VALIDOS)
    expect(campo<HTMLTextAreaElement>('Notas').value).toBe('Tomas de voz del segundo sencillo.')

    await escribir(user, 'Hora de fin', '17:00')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() => expect(textoEnRol('status', 'Cambios guardados.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      {
        method: 'PUT',
        url: `${URL_SESIONES}/${idDeSesion(1)}`,
        body: {
          production_id: RAICES.id,
          starts_at: '2026-12-10T14:00:00-05:00',
          ends_at: '2026-12-10T17:00:00-05:00',
          notes: 'Tomas de voz del segundo sencillo.',
        },
      },
    ])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('pide confirmación y volver no cancela', async () => {
    const peticiones = simularSesiones(conSesiones(sesion(1)))
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')

    const confirmacion = await abrirConfirmacion(user)
    expect(
      within(confirmacion).getByText(
        'Quedará en el historial como cancelada y el horario quedará libre.',
      ),
    ).toBeTruthy()

    await user.click(within(confirmacion).getByRole('button', { name: 'Volver' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(escrituras(peticiones)).toHaveLength(0)
  })

  it('cancela tras confirmar', async () => {
    const peticiones = simularSesiones(conSesiones(sesion(1)))
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    await abrirConfirmacion(user)

    await user.click(siCancelar())

    await waitFor(() => expect(textoEnRol('status', 'Sesión cancelada.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/cancel`, body: undefined },
    ])
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('no cancela dos veces ni cierra la confirmación mientras cancela', async () => {
    let completar: (respuesta: RespuestaSimulada) => void = () => undefined
    const peticiones = simularSesiones({
      ...conSesiones(sesion(1)),
      cancelar: () =>
        new Promise<RespuestaSimulada>((resolve) => {
          completar = resolve
        }),
    })
    const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
    await abrirConfirmacion(user)

    await user.click(siCancelar())
    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))

    expect(siCancelar().disabled).toBe(true)
    await user.click(siCancelar())
    expect(escrituras(peticiones)).toHaveLength(1)

    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog')).toBeTruthy()

    completar({ status: 200, data: { data: sesion(1, { status: 'cancelada' }) } })
    await waitFor(() => expect(textoEnRol('status', 'Sesión cancelada.')).toBe(true))
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada; mensaje: string; recarga: boolean }>([
    {
      caso: '422 errors.status',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { status: ['La sesión ya está cancelada.'] },
      }),
      mensaje: 'La sesión ya está cancelada.',
      recarga: true,
    },
    {
      caso: '500',
      respuesta: problema(500, 'INTERNAL_ERROR'),
      mensaje: 'No se pudo cancelar la sesión. Inténtalo de nuevo.',
      recarga: false,
    },
  ])(
    'un error al cancelar cierra la confirmación y avisa: $caso',
    async ({ respuesta, mensaje, recarga }) => {
      const peticiones = simularSesiones({ ...conSesiones(sesion(1)), cancelar: () => respuesta })
      const user = renderCalendario('/sesiones?vista=semana&fecha=2026-12-09')
      await abrirConfirmacion(user)

      await user.click(siCancelar())

      await waitFor(() => expect(textoEnRol('alert', mensaje)).toBe(true))
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(textoEnRol('status', 'Sesión cancelada.')).toBe(false)
      if (recarga) await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
    },
  )

  it('al pulsar un día del mes abre el alta con esa fecha', async () => {
    simularSesiones()
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    await user.click(await screen.findByRole('button', { name: `Nueva sesión el ${DIA_9}` }))
    const dialogo = await screen.findByRole('dialog', { name: 'Nueva sesión' })
    await within(dialogo).findByRole('option', { name: 'Álbum Raíces · Luna Rivera' })

    expect(valoresDelFormulario()).toEqual({
      produccion: '',
      fechaInicio: '2026-12-09',
      horaInicio: '',
      fechaFin: '2026-12-09',
      horaFin: '',
    })
  })

  it.each([
    { hora: '18:00', fechaFin: '2026-12-09', horaFin: '19:00', finTrasMoverInicio: '2026-12-11' },
    { hora: '23:00', fechaFin: '2026-12-10', horaFin: '00:00', finTrasMoverInicio: '2026-12-10' },
  ])(
    'al pulsar una hora abre el alta con esa franja: $hora',
    async ({ hora, fechaFin, horaFin, finTrasMoverInicio }) => {
      simularSesiones()
      const user = renderCalendario('/sesiones?vista=dia&fecha=2026-12-09')

      await user.click(
        await screen.findByRole('button', { name: `Nueva sesión el ${DIA_9} a las ${hora}` }),
      )
      const dialogo = await screen.findByRole('dialog', { name: 'Nueva sesión' })
      await within(dialogo).findByRole('option', { name: 'Álbum Raíces · Luna Rivera' })

      expect(valoresDelFormulario()).toEqual({
        produccion: '',
        fechaInicio: '2026-12-09',
        horaInicio: hora,
        fechaFin,
        horaFin,
      })

      // Si la franja ya termina otro día, esa fecha de fin no se pisa.
      await escribir(user, 'Fecha de inicio', '2026-12-11')
      expect(campo('Fecha de fin').value).toBe(finTrasMoverInicio)
    },
  )
})

/*
 * TS-34 (HU-23) — el productor ante una solicitud del artista (spec frontend
 * HU-23 §3.2 y §3.6). El reloj queda fijo el miércoles 2 de diciembre, así la
 * solicitud del jueves 10 es futura y la del martes 1 ya pasó.
 */
const AHORA = '2026-12-02T15:00:00Z'
const AVISO_VENCIDA =
  'Esta solicitud ya pasó sin confirmarse. Confírmala si la sesión se realizó o recházala si no.'

function solicitud(n: number, cambios: Partial<StudioSession> = {}) {
  return sesion(n, {
    status: 'solicitada',
    creator: { role: 'artista', name: 'Vera Solís' },
    ...cambios,
  })
}

/** Terminó ayer sin que nadie la confirmara. */
const VENCIDA = { starts_at: '2026-12-01T19:00:00+00:00', ends_at: '2026-12-01T21:00:00+00:00' }

const MOTIVO = 'Motivo (opcional)'

const RECHAZADA = {
  status: 'rechazada' as const,
  rejected_at: '2026-12-02T16:00:00+00:00',
  rejection_reason: 'Ese día no hay ingeniero.',
}

function fijarReloj() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(AHORA))
}

describe('SessionCalendarPage — solicitudes del artista', () => {
  it('confirma una solicitud', async () => {
    fijarReloj()
    const peticiones = simularSesiones(conSesiones(solicitud(1)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    expect(within(detalle).getByRole('button', { name: 'Rechazar solicitud' })).toBeTruthy()
    expect(within(detalle).queryByRole('button', { name: 'Editar' })).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'Cancelar sesión' })).toBeNull()

    await user.click(within(detalle).getByRole('button', { name: 'Confirmar solicitud' }))

    await waitFor(() => expect(textoEnRol('status', 'Solicitud confirmada.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/confirm`, body: undefined },
    ])
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('no confirma dos veces mientras confirma', async () => {
    fijarReloj()
    let completar: (respuesta: RespuestaSimulada) => void = () => undefined
    const peticiones = simularSesiones({
      ...conSesiones(solicitud(1)),
      confirmar: () =>
        new Promise<RespuestaSimulada>((resolve) => {
          completar = resolve
        }),
    })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)
    const confirmar = () =>
      within(detalle).getByRole<HTMLButtonElement>('button', { name: 'Confirmar solicitud' })

    await user.click(confirmar())
    await waitFor(() => expect(escrituras(peticiones)).toHaveLength(1))

    expect(confirmar().disabled).toBe(true)
    await user.click(confirmar())
    expect(escrituras(peticiones)).toHaveLength(1)

    completar({ status: 200, data: { data: sesion(1) } })
    await waitFor(() => expect(textoEnRol('status', 'Solicitud confirmada.')).toBe(true))
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada; mensaje: string }>([
    {
      caso: '422 errors.starts_at de solape',
      respuesta: problema(422, 'VALIDATION_ERROR', { errors: { starts_at: [MENSAJE_SOLAPE] } }),
      mensaje: MENSAJE_SOLAPE,
    },
    {
      caso: '422 errors.status',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { status: ['Solo se puede confirmar una solicitud.'] },
      }),
      mensaje: 'Solo se puede confirmar una solicitud.',
    },
    {
      caso: '422 errors.production_id',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { production_id: ['El artista de la producción está inactivo.'] },
      }),
      mensaje: 'El artista de la producción está inactivo.',
    },
    {
      caso: '500',
      respuesta: problema(500, 'INTERNAL_ERROR'),
      mensaje: 'No se pudo confirmar la solicitud. Inténtalo de nuevo.',
    },
  ])('un error al confirmar cierra el detalle y avisa: $caso', async ({ respuesta, mensaje }) => {
    fijarReloj()
    const peticiones = simularSesiones({
      ...conSesiones(solicitud(1)),
      confirmar: () => respuesta,
    })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    await user.click(within(detalle).getByRole('button', { name: 'Confirmar solicitud' }))

    await waitFor(() => expect(textoEnRol('alert', mensaje)).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(textoEnRol('status', 'Solicitud confirmada.')).toBe(false)
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('rechaza una solicitud tras confirmar', async () => {
    fijarReloj()
    const peticiones = simularSesiones(conSesiones(solicitud(1)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    await user.click(within(detalle).getByRole('button', { name: 'Rechazar solicitud' }))
    const confirmacion = await screen.findByRole('alertdialog', {
      name: '¿Rechazar esta solicitud?',
    })
    expect(
      within(confirmacion).getByText(
        'El artista la verá como rechazada y podrá pedir otro horario.',
      ),
    ).toBeTruthy()
    expect(within(confirmacion).getByLabelText<HTMLTextAreaElement>(MOTIVO).value).toBe('')
    expect(escrituras(peticiones)).toHaveLength(0)

    // Lo escrito y descartado con «Volver» no reaparece al reabrir.
    await user.type(within(confirmacion).getByLabelText(MOTIVO), 'Borrador')
    await user.click(within(confirmacion).getByRole('button', { name: 'Volver' }))
    await user.click(within(detalle).getByRole('button', { name: 'Rechazar solicitud' }))
    const reabierta = await screen.findByRole('alertdialog', { name: '¿Rechazar esta solicitud?' })
    expect(within(reabierta).getByLabelText<HTMLTextAreaElement>(MOTIVO).value).toBe('')

    await user.click(within(reabierta).getByRole('button', { name: 'Sí, rechazar' }))

    await waitFor(() => expect(textoEnRol('status', 'Solicitud rechazada.')).toBe(true))
    expect(textoEnRol('status', 'Sesión cancelada.')).toBe(false)
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/reject`, body: { reason: null } },
    ])
  })

  it.each([
    {
      caso: 'con motivo',
      escrito: 'Ese día no hay ingeniero.',
      enviado: 'Ese día no hay ingeniero.',
    },
    {
      caso: 'con espacios alrededor',
      escrito: '  Ese día no hay ingeniero.  ',
      enviado: 'Ese día no hay ingeniero.',
    },
    { caso: 'solo espacios', escrito: '   ', enviado: null },
  ])('rechaza con motivo: $caso', async ({ escrito, enviado }) => {
    fijarReloj()
    const peticiones = simularSesiones(conSesiones(solicitud(1)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    await user.click(within(detalle).getByRole('button', { name: 'Rechazar solicitud' }))
    const confirmacion = await screen.findByRole('alertdialog', {
      name: '¿Rechazar esta solicitud?',
    })
    const campo = within(confirmacion).getByLabelText<HTMLTextAreaElement>(MOTIVO)
    expect(campo.maxLength).toBe(500)
    await user.type(campo, escrito)
    await user.click(within(confirmacion).getByRole('button', { name: 'Sí, rechazar' }))

    await waitFor(() => expect(textoEnRol('status', 'Solicitud rechazada.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/reject`, body: { reason: enviado } },
    ])
  })

  it.each<{ caso: string; respuesta: RespuestaSimulada; mensaje: string }>([
    {
      caso: '422 errors.status',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { status: ['Solo se puede rechazar una solicitud.'] },
      }),
      mensaje: 'Solo se puede rechazar una solicitud.',
    },
    {
      caso: '422 errors.reason',
      respuesta: problema(422, 'VALIDATION_ERROR', {
        errors: { reason: ['El motivo no puede superar 500 caracteres.'] },
      }),
      mensaje: 'El motivo no puede superar 500 caracteres.',
    },
    {
      caso: '500',
      respuesta: problema(500, 'INTERNAL_ERROR'),
      mensaje: 'No se pudo rechazar la solicitud. Inténtalo de nuevo.',
    },
  ])('un error al rechazar cierra y avisa: $caso', async ({ respuesta, mensaje }) => {
    fijarReloj()
    const peticiones = simularSesiones({ ...conSesiones(solicitud(1)), rechazar: () => respuesta })
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    const detalle = await abrirDetalle(user, `${TARJETA} (solicitada)`)

    await user.click(within(detalle).getByRole('button', { name: 'Rechazar solicitud' }))
    const confirmacion = await screen.findByRole('alertdialog', {
      name: '¿Rechazar esta solicitud?',
    })
    await user.click(within(confirmacion).getByRole('button', { name: 'Sí, rechazar' }))

    await waitFor(() => expect(textoEnRol('alert', mensaje)).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(textoEnRol('status', 'Solicitud rechazada.')).toBe(false)
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(2))
  })

  it('una rechazada no tiene acciones para el productor', async () => {
    fijarReloj()
    simularSesiones(conSesiones(solicitud(1, RECHAZADA)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, `${TARJETA} (rechazada)`)

    expect(within(detalle).getByText('Rechazada')).toBeTruthy()
    expect(within(detalle).getByText('Ese día no hay ingeniero.')).toBeTruthy()
    expect(
      within(detalle)
        .queryAllByRole('button')
        .map((b) => b.textContent ?? '')
        .filter((nombre) => /editar|cancelar|confirmar|rechazar/i.test(nombre)),
    ).toEqual([])
  })

  it('confirma una solicitud que ya pasó', async () => {
    fijarReloj()
    const peticiones = simularSesiones(conSesiones(solicitud(1, VENCIDA)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, `${TARJETA} (sin confirmar)`)

    expect(within(detalle).getByText('Sin confirmar')).toBeTruthy()
    expect(within(detalle).getByText(AVISO_VENCIDA)).toBeTruthy()
    await user.click(within(detalle).getByRole('button', { name: 'Confirmar solicitud' }))

    await waitFor(() => expect(textoEnRol('status', 'Solicitud confirmada.')).toBe(true))
    expect(escrituras(peticiones)).toEqual([
      { method: 'POST', url: `${URL_SESIONES}/${idDeSesion(1)}/confirm`, body: undefined },
    ])
  })

  it.each<{
    caso: string
    otra: StudioSession
    starts_at: string
    ends_at: string
    horario: string
    ocupado: boolean
  }>([
    {
      caso: 'se cruza a medias',
      otra: sesion(1),
      starts_at: '2026-12-10T20:00:00+00:00',
      ends_at: '2026-12-10T22:00:00+00:00',
      horario: '15:00–17:00',
      ocupado: true,
    },
    {
      caso: 'cae dentro',
      otra: sesion(1),
      starts_at: '2026-12-10T19:30:00+00:00',
      ends_at: '2026-12-10T20:30:00+00:00',
      horario: '14:30–15:30',
      ocupado: true,
    },
    {
      caso: 'contigua después',
      otra: sesion(1),
      starts_at: '2026-12-10T21:00:00+00:00',
      ends_at: '2026-12-10T23:00:00+00:00',
      horario: '16:00–18:00',
      ocupado: false,
    },
    {
      caso: 'contigua antes',
      otra: sesion(1),
      starts_at: '2026-12-10T17:00:00+00:00',
      ends_at: '2026-12-10T19:00:00+00:00',
      horario: '12:00–14:00',
      ocupado: false,
    },
    {
      caso: 'la otra está cancelada',
      otra: sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' }),
      starts_at: '2026-12-10T20:00:00+00:00',
      ends_at: '2026-12-10T22:00:00+00:00',
      horario: '15:00–17:00',
      ocupado: false,
    },
    {
      caso: 'la otra está rechazada',
      otra: solicitud(1, RECHAZADA),
      starts_at: '2026-12-10T20:00:00+00:00',
      ends_at: '2026-12-10T22:00:00+00:00',
      horario: '15:00–17:00',
      ocupado: false,
    },
    {
      caso: 'la otra también es una solicitud',
      otra: solicitud(1),
      starts_at: '2026-12-10T20:00:00+00:00',
      ends_at: '2026-12-10T22:00:00+00:00',
      horario: '15:00–17:00',
      ocupado: false,
    },
  ])(
    'avisa al productor de una solicitud con el horario ocupado: $caso',
    async ({ otra, starts_at, ends_at, horario, ocupado }) => {
      fijarReloj()
      simularSesiones(
        conSesiones(otra, solicitud(2, { ...deProduccion(MAREAS), starts_at, ends_at })),
      )
      const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
      const marca = ocupado ? ' (horario ocupado)' : ' (solicitada)'

      const detalle = await abrirDetalle(user, `${horario} EP Mareas · Sol Vega${marca}`)

      if (ocupado) {
        expect(
          within(detalle).getByText(
            'Choca con una sesión confirmada de 14:00 a 16:00. Recházala para que el artista pida otro horario.',
          ),
        ).toBeTruthy()
      } else {
        expect(within(detalle).queryByText(/Choca con/)).toBeNull()
      }
      expect(within(detalle).getByRole('button', { name: 'Confirmar solicitud' })).toBeTruthy()
    },
  )
})

/*
 * TS-34 (HU-23) — estados de las tarjetas y leyenda (spec frontend HU-23 §3.9,
 * tests 21 y 22). El fondo opaco no se prueba: jsdom no calcula estilos.
 */
const LEYENDA_PRODUCTOR = [
  ['Confirmada', 'confirmada'],
  ['Solicitada', 'solicitada'],
  ['Horario ocupado', 'horario-ocupado'],
  ['Sin confirmar', 'sin-confirmar'],
  ['Cancelada', 'cancelada'],
  ['Rechazada', 'rechazada'],
  ['No podrá asistir', 'no-asistira'],
]

/** Texto y `data-estado` (o `data-asistencia`) de cada elemento de la leyenda, con su muestra oculta. */
function leyenda() {
  return within(screen.getByRole('list', { name: 'Leyenda' }))
    .getAllByRole('listitem')
    .map((item) => {
      const muestra = item.querySelector('[data-estado], [data-asistencia]')
      expect(muestra?.getAttribute('aria-hidden')).toBe('true')
      return [
        item.textContent?.trim(),
        muestra?.getAttribute('data-estado') ?? muestra?.getAttribute('data-asistencia'),
      ]
    })
}

const CASOS_DE_ESTADO = [
  {
    caso: 'confirmada',
    sesiones: [sesion(1)],
    fecha: '2026-12-10',
    tarjeta: TARJETA,
    estado: 'confirmada',
    etiqueta: null,
  },
  {
    caso: 'solicitada',
    sesiones: [solicitud(1)],
    fecha: '2026-12-10',
    tarjeta: `${TARJETA} (solicitada)`,
    estado: 'solicitada',
    etiqueta: 'Solicitada · Luna Rivera',
  },
  {
    caso: 'horario ocupado',
    sesiones: [
      sesion(1),
      solicitud(2, {
        ...deProduccion(MAREAS),
        starts_at: '2026-12-10T20:00:00+00:00',
        ends_at: '2026-12-10T22:00:00+00:00',
      }),
    ],
    fecha: '2026-12-10',
    tarjeta: '15:00–17:00 EP Mareas · Sol Vega (horario ocupado)',
    estado: 'horario-ocupado',
    etiqueta: 'Horario ocupado · Sol Vega',
  },
  {
    caso: 'sin confirmar',
    sesiones: [solicitud(1, VENCIDA)],
    fecha: '2026-12-01',
    tarjeta: `${TARJETA} (sin confirmar)`,
    estado: 'sin-confirmar',
    etiqueta: 'Sin confirmar · Luna Rivera',
  },
  {
    caso: 'cancelada',
    sesiones: [sesion(1, { status: 'cancelada', cancelled_at: '2026-12-02T16:00:00+00:00' })],
    fecha: '2026-12-10',
    tarjeta: `${TARJETA} (cancelada)`,
    estado: 'cancelada',
    etiqueta: null,
  },
  {
    caso: 'rechazada',
    sesiones: [solicitud(1, RECHAZADA)],
    fecha: '2026-12-10',
    tarjeta: `${TARJETA} (rechazada)`,
    estado: 'rechazada',
    etiqueta: 'Rechazada · Luna Rivera',
  },
]

describe('SessionCalendarPage — estados y leyenda', () => {
  it.each(
    CASOS_DE_ESTADO.flatMap((c) => (['mes', 'dia'] as const).map((vista) => ({ ...c, vista }))),
  )(
    'marca el estado de cada tarjeta y lo dice a simple vista: $caso en $vista',
    async ({ sesiones, fecha, tarjeta, estado, etiqueta, vista }) => {
      fijarReloj()
      simularSesiones(conSesiones(...sesiones))
      renderCalendario(`/sesiones?vista=${vista}&fecha=${fecha}`)

      const laTarjeta = await screen.findByRole('button', { name: tarjeta })

      expect(laTarjeta.getAttribute('data-estado')).toBe(estado)
      expect(laTarjeta.hasAttribute('data-state')).toBe(false)
      if (etiqueta) {
        expect(laTarjeta.textContent).toContain(etiqueta)
      } else {
        expect(laTarjeta.textContent).not.toMatch(
          /(Confirmada|Solicitada|Horario ocupado|Sin confirmar|Cancelada|Rechazada) · /,
        )
      }
    },
  )

  it('muestra la leyenda de estados', async () => {
    simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    await screen.findByRole('list', { name: 'Leyenda' })

    expect(leyenda()).toEqual(LEYENDA_PRODUCTOR)
  })
})

/** Elementos marcados como el día de hoy. */
function marcadosComoHoy() {
  return Array.from(document.querySelectorAll('[aria-current="date"]'))
}

describe('SessionCalendarPage — UI Figma (TS-76)', () => {
  it.each([
    { vista: 'mes', titulo: 'diciembre de 2026' },
    { vista: 'semana', titulo: '7–13 de diciembre de 2026' },
    { vista: 'dia', titulo: DIA_9 },
  ])('marca el día de hoy: $vista', async ({ vista, titulo }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T17:00:00Z'))
    simularSesiones()
    renderCalendario(`/sesiones?vista=${vista}&fecha=2026-12-09`)
    await periodo(titulo)

    await waitFor(() => expect(marcadosComoHoy()).toEqual([dia(DIA_9)]))
  })

  it('sin hoy en el periodo no se marca ningún día', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T17:00:00Z'))
    const peticiones = simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2027-02-10')
    await periodo('febrero de 2027')
    await waitFor(() => expect(rangos(peticiones)).toHaveLength(1))
    // Hasta que llegan los datos no hay «hoy»: se espera a que la rejilla los pinte.
    await screen.findByText('No hay sesiones en este periodo.')

    expect(marcadosComoHoy()).toEqual([])
  })

  it('a las 23:00 de Ecuador hoy sigue siendo ese día', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T04:00:00Z'))
    simularSesiones()
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')
    await periodo('diciembre de 2026')

    await waitFor(() => expect(marcadosComoHoy()).toEqual([dia(DIA_9)]))
  })

  it('el panel se cierra con la X', async () => {
    simularSesiones(conSesiones(sesion(1)))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirDetalle(user, TARJETA)
    await user.click(within(detalle).getByRole('button', { name: 'Cerrar' }))

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Detalle de la sesión' })).toBeNull(),
    )
  })
})

const FILA_ASISTENCIA = 'Asistencia del artista'
const MARCA = 'No podrá asistir · '

/** Abre la única sesión del calendario, sin depender del sufijo de su nombre. */
async function abrirLaSesion(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: /Álbum Raíces · Luna Rivera/ }))
  return screen.findByRole('dialog', { name: 'Detalle de la sesión' })
}

describe('SessionCalendarPage — asistencia del artista (TS-102)', () => {
  it.each([
    { respuesta: 'sin_responder' as const, texto: 'Sin responder' },
    { respuesta: 'asistira' as const, texto: 'Asistirá' },
    { respuesta: 'no_asistira' as const, texto: 'No podrá asistir' },
  ])('el detalle muestra la asistencia del artista: $respuesta', async ({ respuesta, texto }) => {
    fijarReloj()
    simularSesiones(conSesiones(sesion(1, { artist_attendance: respuesta })))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirLaSesion(user)

    const fila = within(detalle).getByText(FILA_ASISTENCIA).parentElement
    expect(fila?.textContent).toBe(`${FILA_ASISTENCIA}${texto}`)
    expect(within(detalle).queryByRole('group', { name: '¿Podrás asistir?' })).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'Asistiré' })).toBeNull()
    expect(within(detalle).queryByRole('button', { name: 'No podré asistir' })).toBeNull()
  })

  it.each([
    { caso: 'solicitada', laSesion: solicitud(1, { artist_attendance: 'asistira' }) },
    {
      caso: 'cancelada',
      laSesion: sesion(1, {
        status: 'cancelada',
        cancelled_at: '2026-12-02T16:00:00+00:00',
        artist_attendance: 'no_asistira',
      }),
    },
    { caso: 'rechazada', laSesion: solicitud(1, { ...RECHAZADA, artist_attendance: 'asistira' }) },
  ])('sin fila de asistencia fuera de una confirmada: $caso', async ({ laSesion }) => {
    fijarReloj()
    simularSesiones(conSesiones(laSesion))
    const user = renderCalendario('/sesiones?vista=mes&fecha=2026-12-09')

    const detalle = await abrirLaSesion(user)

    expect(within(detalle).queryByText(FILA_ASISTENCIA)).toBeNull()
  })

  it.each(['mes', 'dia'])('marca la tarjeta cuando el artista no asistirá: %s', async (vista) => {
    fijarReloj()
    simularSesiones(conSesiones(sesion(1, { artist_attendance: 'no_asistira' })))
    renderCalendario(`/sesiones?vista=${vista}&fecha=2026-12-10`)

    const tarjeta = await screen.findByRole('button', { name: `${TARJETA} (no podrá asistir)` })

    expect(tarjeta.getAttribute('data-estado')).toBe('confirmada')
    expect(tarjeta.getAttribute('data-asistencia')).toBe('no-asistira')
    expect(tarjeta.textContent).toContain(`${MARCA}Luna Rivera`)
  })

  it.each([
    { caso: 'confirmada sin responder', laSesion: sesion(1), nombre: TARJETA },
    {
      caso: 'confirmada en asistira',
      laSesion: sesion(1, { artist_attendance: 'asistira' }),
      nombre: TARJETA,
    },
    {
      caso: 'cancelada en no_asistira',
      laSesion: sesion(1, {
        status: 'cancelada',
        cancelled_at: '2026-12-02T16:00:00+00:00',
        artist_attendance: 'no_asistira',
      }),
      nombre: `${TARJETA} (cancelada)`,
    },
  ])('sin marca en el resto: $caso', async ({ laSesion, nombre }) => {
    fijarReloj()
    simularSesiones(conSesiones(laSesion))
    renderCalendario('/sesiones?vista=mes&fecha=2026-12-10')

    const tarjeta = await screen.findByRole('button', { name: nombre })

    expect(tarjeta.hasAttribute('data-asistencia')).toBe(false)
    expect(tarjeta.textContent).not.toContain(MARCA)
  })

  it('la tarjeta compacta conserva la marca', async () => {
    fijarReloj()
    simularSesiones(
      conSesiones(
        sesion(1, {
          ends_at: '2026-12-10T19:30:00+00:00',
          artist_attendance: 'no_asistira',
        }),
      ),
    )
    renderCalendario('/sesiones?vista=dia&fecha=2026-12-10')

    const tarjeta = await screen.findByRole('button', {
      name: '14:00–14:30 Álbum Raíces · Luna Rivera (no podrá asistir)',
    })

    expect(tarjeta.getAttribute('data-asistencia')).toBe('no-asistira')
    expect(tarjeta.textContent).not.toContain(MARCA)
  })
})
