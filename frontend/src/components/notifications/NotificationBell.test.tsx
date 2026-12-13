import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AppNotification } from '@/components/notifications/notificationApi'
import NotificationBell from '@/components/notifications/NotificationBell'
import { formatDateTime } from '@/lib/dates'
import {
  problema,
  restaurarApi,
  simularApi,
  type PeticionRegistrada,
  type RespuestaSimulada,
} from '@/test/api'
import { ID_CANCION, aviso, avisoDeSesion, idDeAviso, listaDeAvisos } from '@/test/notificaciones'

/*
 * TS-82 — ts-82.08, spec frontend TS-82 §4.1 tests 1 a 21.
 *
 * Contrato: spec backend TS-82 §3.5 (GET /notifications) y §3.6 (marcar uno y
 * todos). La campana se monta fuera de las rutas, como en AppShell, para que
 * siga viva al navegar y se vea la consulta que sigue a cada escritura.
 */
const URL_AVISOS = '/api/v1/notifications'
const URL_TODAS = `${URL_AVISOS}/read-all`
const urlLeido = (n: number) => `${URL_AVISOS}/${idDeAviso(n)}/read`

const LEIDO = '2026-12-12T16:00:00+00:00'
const HORARIO = 'martes, 15 de diciembre de 2026 · 14:00–16:00'
const PIE = `Álbum Aurora · ${formatDateTime('2026-12-12T15:42:00+00:00')}`
const ERROR_TODAS = 'No se pudieron marcar como leídas. Inténtalo de nuevo.'

type Respuesta = RespuestaSimulada | Promise<RespuestaSimulada>
type Caso = (p: PeticionRegistrada) => Respuesta | undefined

/** Servidor por defecto con `items`; `caso` responde antes lo que el test quiera. */
function servidor(items: AppNotification[], caso: Caso = () => undefined) {
  return (p: PeticionRegistrada): Respuesta => {
    const propia = caso(p)
    if (propia !== undefined) return propia
    if (p.method === 'GET') return listaDeAvisos(items)
    if (p.url === URL_TODAS) return { status: 200, data: { meta: { unread_count: 0 } } }
    const leido = items.find((a) => p.url === `${URL_AVISOS}/${a.id}/read`) ?? items[0]
    return { status: 200, data: { data: { ...leido, read_at: LEIDO } } }
  }
}

function pendiente() {
  let resolver!: (r: RespuestaSimulada) => void
  const promesa = new Promise<RespuestaSimulada>((r) => {
    resolver = r
  })
  return { promesa, resolver }
}

function Cancion() {
  const { id } = useParams()
  return <p>canción {id}</p>
}

function Sesiones() {
  const { search } = useLocation()
  return <p>sesiones {search}</p>
}

function renderCampana(
  responder: (p: PeticionRegistrada) => Respuesta,
  onOpen?: () => void,
): { peticiones: PeticionRegistrada[]; user: UserEvent } {
  const peticiones = simularApi(responder)
  // Como la app: sin reconsultar al recuperar el foco, salvo que la consulta lo pida.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  })
  const user = userEvent.setup(
    vi.isFakeTimers() ? { advanceTimers: (ms) => vi.advanceTimersByTime(ms) } : {},
  )

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <NotificationBell onOpen={onOpen} />
        <button type="button">fuera</button>
        <Routes>
          <Route path="/" element={<p>inicio</p>} />
          <Route path="/canciones/:id" element={<Cancion />} />
          <Route path="/sesiones" element={<Sesiones />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return { peticiones, user }
}

const campana = () => screen.getByRole('button', { name: /^Notificaciones/ })
const encabezado = () => screen.queryByRole('heading', { name: 'Notificaciones' })
const gets = (peticiones: PeticionRegistrada[]) =>
  peticiones.filter((p) => p.method === 'GET' && p.url === URL_AVISOS)
const posts = (peticiones: PeticionRegistrada[]) => peticiones.filter((p) => p.method === 'POST')

/** Abre la lista y espera a que estén los avisos. */
async function abrirConAvisos(user: UserEvent) {
  await user.click(campana())
  return screen.findAllByRole('link')
}

afterEach(() => {
  cleanup()
  restaurarApi()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
})

describe('NotificationBell', () => {
  describe('campana y contador', () => {
    it.each([
      ['0 sin leer', 0, '', 'Notificaciones'],
      ['3 sin leer', 3, '3', 'Notificaciones, 3 sin leer'],
      ['25 sin leer', 25, '9+', 'Notificaciones, 25 sin leer'],
    ])('muestra el número de no leídos (%s)', async (_, n, visible, nombre) => {
      // Dos filas sin leer y otro contador: la cifra sale de meta.unread_count.
      const { user } = renderCampana(() => listaDeAvisos([aviso(1), aviso(2)], n))

      await abrirConAvisos(user)

      const boton = screen.getByRole('button', { name: nombre })
      expect(boton.textContent).toBe(visible)
    })

    it.each([
      ['3 sin leer', 3, '3 notificaciones sin leer'],
      ['0 sin leer', 0, ''],
    ])('anuncia los no leídos (%s)', async (_, n, texto) => {
      const { user } = renderCampana(() => listaDeAvisos([aviso(1)], n))

      await abrirConAvisos(user)

      const region = document.querySelector('[aria-live="polite"]')
      expect(region).not.toBeNull()
      expect(region?.textContent).toBe(texto)
    })

    it('consulta al montar sin abrir la lista', async () => {
      const { peticiones, user } = renderCampana(servidor([aviso(1)]))

      await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })
      expect(encabezado()).toBeNull()
      expect(gets(peticiones)).toHaveLength(1)

      await abrirConAvisos(user)
      expect(gets(peticiones)).toHaveLength(1)
    })

    it('vuelve a consultar cada minuto', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      let items = [aviso(1)]
      const { peticiones } = renderCampana(() => listaDeAvisos(items))
      await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })
      items = [aviso(1), aviso(2), aviso(3), aviso(4)]

      await act(() => vi.advanceTimersByTimeAsync(59_000))
      expect(gets(peticiones)).toHaveLength(1)

      await act(() => vi.advanceTimersByTimeAsync(1_000))
      await screen.findByRole('button', { name: 'Notificaciones, 4 sin leer' })
      expect(gets(peticiones)).toHaveLength(2)
    })

    it('no consulta con la pestaña oculta', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const { peticiones } = renderCampana(servidor([aviso(1)]))
      await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })

      act(() => focusManager.setFocused(false))
      await act(() => vi.advanceTimersByTimeAsync(120_000))
      expect(gets(peticiones)).toHaveLength(1)

      act(() => focusManager.setFocused(true))
      await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
    })
  })

  describe('abrir y cerrar', () => {
    it.each([
      ['volver a pulsar la campana', (user: UserEvent) => user.click(campana()), false],
      [
        'Escape',
        async (user: UserEvent) => {
          await user.tab()
          await user.keyboard('{Escape}')
        },
        true,
      ],
      [
        'clic fuera',
        (user: UserEvent) => user.click(screen.getByRole('button', { name: 'fuera' })),
        false,
      ],
    ])('abre y cierra la lista (%s)', async (_, cerrar, focoEnCampana) => {
      const { user } = renderCampana(servidor([aviso(1)]))
      await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })

      await user.click(campana())
      expect(campana().getAttribute('aria-expanded')).toBe('true')
      expect(encabezado()).not.toBeNull()

      await cerrar(user)

      expect(campana().getAttribute('aria-expanded')).toBe('false')
      expect(encabezado()).toBeNull()
      if (focoEnCampana) expect(document.activeElement).toBe(campana())
    })

    it('avisa al abrirse', async () => {
      const onOpen = vi.fn()
      const { user } = renderCampana(servidor([aviso(1)]), onOpen)
      await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' })

      await user.click(campana())
      expect(onOpen).toHaveBeenCalledTimes(1)

      await user.click(campana())
      expect(onOpen).toHaveBeenCalledTimes(1)
    })
  })

  describe('avisos', () => {
    const base = aviso(1)
    const comentarioDelProductor = aviso(1, {
      comment: { ...base.comment!, author_name: null },
    })

    it.each([
      [
        'comentario del artista',
        aviso(1),
        [
          'Luna Rivera comentó en «Noche de Neón» · v3',
          '“En 1:22 la voz queda baja frente al bajo.”',
          PIE,
        ],
        [],
      ],
      [
        'comentario del productor',
        comentarioDelProductor,
        ['El productor comentó en «Noche de Neón» · v3', PIE],
        ['Luna Rivera'],
      ],
      [
        'solicitada',
        avisoDeSesion(1, 'sesion_solicitada'),
        ['Nueva solicitud de sesión', HORARIO, PIE],
        [],
      ],
      [
        'confirmada',
        avisoDeSesion(1, 'sesion_confirmada'),
        ['Sesión confirmada', HORARIO, PIE],
        [],
      ],
      [
        'rechazada con motivo',
        avisoDeSesion(1, 'sesion_rechazada', {
          rejection_reason: 'El estudio está ocupado ese día.',
        }),
        ['Sesión rechazada', HORARIO, 'Motivo: “El estudio está ocupado ese día.”', PIE],
        [],
      ],
      [
        'rechazada sin motivo',
        avisoDeSesion(1, 'sesion_rechazada'),
        ['Sesión rechazada', HORARIO, PIE],
        ['Motivo'],
      ],
    ])('pinta cada tipo de aviso (%s)', async (_, item, presentes, ausentes) => {
      const { user } = renderCampana(servidor([item]))

      const [enlace] = await abrirConAvisos(user)

      for (const texto of presentes) expect(enlace.textContent).toContain(texto)
      for (const texto of ausentes) expect(enlace.textContent).not.toContain(texto)
    })

    it('distingue los no leídos', async () => {
      const { user } = renderCampana(servidor([aviso(1), aviso(2, { read_at: LEIDO })]))

      const [sinLeer, leido] = await abrirConAvisos(user)

      expect(sinLeer.getAttribute('data-leido')).toBe('false')
      expect(leido.getAttribute('data-leido')).toBe('true')
      expect(screen.getAllByRole('link', { name: /^Sin leer: / })).toEqual([sinLeer])
    })

    it.each([
      ['comentario', aviso(1), `/canciones/${ID_CANCION}`, `canción ${ID_CANCION}`],
      [
        'sesión de las 14:00',
        avisoDeSesion(1, 'sesion_confirmada'),
        '/sesiones?fecha=2026-12-15',
        'sesiones ?fecha=2026-12-15',
      ],
      [
        'sesión de las 23:30 en UTC-5',
        avisoDeSesion(1, 'sesion_confirmada', {
          starts_at: '2026-12-16T04:30:00+00:00',
          ends_at: '2026-12-16T05:30:00+00:00',
        }),
        '/sesiones?fecha=2026-12-15',
        'sesiones ?fecha=2026-12-15',
      ],
    ])('cada aviso lleva a su pantalla (%s)', async (_, item, href, destino) => {
      const { user } = renderCampana(servidor([{ ...item, read_at: LEIDO }]))

      const [enlace] = await abrirConAvisos(user)
      expect(enlace.getAttribute('href')).toBe(href)

      await user.click(enlace)

      expect(await screen.findByText(destino)).toBeDefined()
      expect(encabezado()).toBeNull()
    })
  })

  describe('marcar como leído', () => {
    it('abrir un aviso sin leer lo marca como leído', async () => {
      const marcar = pendiente()
      const { peticiones, user } = renderCampana(
        servidor([aviso(1)], (p) => (p.url === urlLeido(1) ? marcar.promesa : undefined)),
      )

      const [enlace] = await abrirConAvisos(user)
      await user.click(enlace)

      // El destino se ve con la respuesta todavía pendiente.
      expect(await screen.findByText(`canción ${ID_CANCION}`)).toBeDefined()
      expect(posts(peticiones)).toEqual([{ method: 'POST', url: urlLeido(1), body: undefined }])
      expect(gets(peticiones)).toHaveLength(1)

      marcar.resolver({ status: 200, data: { data: { ...aviso(1), read_at: LEIDO } } })
      await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
    })

    it('abrir un aviso leído no envía nada', async () => {
      const { peticiones, user } = renderCampana(servidor([aviso(1, { read_at: LEIDO })]))

      const [enlace] = await abrirConAvisos(user)
      await user.click(enlace)

      expect(await screen.findByText(`canción ${ID_CANCION}`)).toBeDefined()
      expect(posts(peticiones)).toEqual([])
    })

    it.each([
      ['500', problema(500, 'INTERNAL_ERROR')],
      ['error de red', 'error de red' as const],
    ])('si no se puede marcar, navega igual (%s)', async (_, fallo) => {
      const { peticiones, user } = renderCampana(
        servidor([aviso(1)], (p) => (p.method === 'POST' ? fallo : undefined)),
      )

      const [enlace] = await abrirConAvisos(user)
      await user.click(enlace)

      expect(await screen.findByText(`canción ${ID_CANCION}`)).toBeDefined()
      await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  describe('marcar todas como leídas', () => {
    it('marca todas como leídas', async () => {
      let items = [aviso(1), aviso(2)]
      const { peticiones, user } = renderCampana((p) => {
        if (p.method === 'GET') return listaDeAvisos(items)
        items = items.map((a) => ({ ...a, read_at: LEIDO }))
        return { status: 200, data: { meta: { unread_count: 0 } } }
      })

      await abrirConAvisos(user)
      await user.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }))

      await screen.findByRole('button', { name: 'Notificaciones' })
      expect(posts(peticiones)).toEqual([{ method: 'POST', url: URL_TODAS, body: undefined }])
      expect(gets(peticiones)).toHaveLength(2)
      expect(campana().textContent).toBe('')
      expect(encabezado()).not.toBeNull()
      expect(screen.queryByRole('button', { name: 'Marcar todas como leídas' })).toBeNull()
    })

    it('sin no leídos no ofrece marcar todas', async () => {
      const { user } = renderCampana(
        servidor([aviso(1, { read_at: LEIDO }), aviso(2, { read_at: LEIDO })]),
      )

      await abrirConAvisos(user)

      expect(screen.queryByRole('button', { name: 'Marcar todas como leídas' })).toBeNull()
    })

    it('no marca todas dos veces mientras guarda', async () => {
      const marcar = pendiente()
      const { peticiones, user } = renderCampana(
        servidor([aviso(1)], (p) => (p.url === URL_TODAS ? marcar.promesa : undefined)),
      )

      await abrirConAvisos(user)
      const boton = screen.getByRole('button', { name: 'Marcar todas como leídas' })
      await user.click(boton)
      await user.click(boton)

      expect((boton as HTMLButtonElement).disabled).toBe(true)
      expect(posts(peticiones)).toHaveLength(1)

      marcar.resolver({ status: 200, data: { meta: { unread_count: 0 } } })
      await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
    })

    it.each([
      ['500', problema(500, 'INTERNAL_ERROR')],
      ['error de red', 'error de red' as const],
    ])('avisa si no puede marcar todas (%s)', async (_, fallo) => {
      const { user } = renderCampana(
        servidor([aviso(1), aviso(2)], (p) => (p.url === URL_TODAS ? fallo : undefined)),
      )

      await abrirConAvisos(user)
      await user.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }))

      expect((await screen.findByRole('alert')).textContent).toContain(ERROR_TODAS)
      expect(encabezado()).not.toBeNull()
      expect(screen.getByRole('button', { name: 'Notificaciones, 2 sin leer' })).toBeDefined()
    })
  })

  describe('estados', () => {
    it('muestra la lista vacía', async () => {
      const { peticiones, user } = renderCampana(servidor([]))
      await waitFor(() => expect(gets(peticiones)).toHaveLength(1))

      await user.click(campana())

      expect(await screen.findByText('No tienes notificaciones.')).toBeDefined()
      expect(screen.queryByRole('button', { name: 'Marcar todas como leídas' })).toBeNull()
    })

    it('muestra la carga', async () => {
      const lista = pendiente()
      const { user } = renderCampana(() => lista.promesa)

      await user.click(campana())

      const carga = screen.getByText('Cargando notificaciones…')
      expect(carga.closest('[role="status"]')).not.toBeNull()
      expect(screen.queryAllByRole('link')).toEqual([])

      lista.resolver(listaDeAvisos([]))
    })

    it.each([
      ['500', problema(500, 'INTERNAL_ERROR')],
      ['error de red', 'error de red' as const],
    ])('muestra el error y reintenta (%s)', async (_, fallo) => {
      let fallar = true
      const { peticiones, user } = renderCampana(() => (fallar ? fallo : listaDeAvisos([aviso(1)])))

      await user.click(campana())

      expect((await screen.findByRole('alert')).textContent).toContain(
        'No se pudieron cargar las notificaciones.',
      )
      expect(screen.getByRole('button', { name: 'Notificaciones' }).textContent).toBe('')

      fallar = false
      await user.click(screen.getByRole('button', { name: 'Reintentar' }))

      expect(await screen.findAllByRole('link')).toHaveLength(1)
      expect(gets(peticiones)).toHaveLength(2)
    })

    it('conserva los datos si falla una consulta periódica', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      let fallar = false
      const { peticiones, user } = renderCampana(() =>
        fallar ? problema(500, 'INTERNAL_ERROR') : listaDeAvisos([aviso(1)]),
      )
      await abrirConAvisos(user)

      fallar = true
      await act(() => vi.advanceTimersByTimeAsync(60_000))
      await waitFor(() => expect(gets(peticiones)).toHaveLength(2))
      await act(() => vi.advanceTimersByTimeAsync(10))

      expect(screen.getAllByRole('link')).toHaveLength(1)
      expect(screen.getByRole('button', { name: 'Notificaciones, 1 sin leer' })).toBeDefined()
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })
})
