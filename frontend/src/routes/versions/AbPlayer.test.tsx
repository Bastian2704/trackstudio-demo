import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import AbPlayer from '@/routes/versions/AbPlayer'
import type { Version, VersionSeries } from '@/routes/versions/versionSchema'
import { problema, restaurarApi, simularApi, type RespuestaSimulada } from '@/test/api'
import { simularReproduccion } from '@/test/audio'
import { respuestaDeSeries, seriesPlanas, versionVerificada } from '@/test/versiones'

/*
 * TS-93 — ts-amp-ab.06, spec frontend TS-93 §4.4 tests 20 a 27, 37, 38 y 39 (§3.5).
 *
 * Contratos: GET /api/v1/versions/{version}/playback-url (backend HU-16 §3.5)
 * para cada versión y GET …/series (backend TS-93 §3.3), que aquí responde sin
 * análisis para que las curvas no intervengan. jsdom no carga audio: los
 * eventos del <audio> se disparan a mano y play()/pause() son dobles
 * (simularReproduccion); `mock.contexts` dice sobre qué <audio> se llamaron.
 */
const A = versionVerificada(1, { duration_ms: 221000 })
const B = versionVerificada(2, { duration_ms: 222000 })

const urlFirmadaDe = (v: Version, n: number) =>
  `https://bucket-de-prueba.s3.amazonaws.com/${v.id}.wav?X-Amz-Signature=firma-${n}`
const urlDeReproduccion = (v: Version) => `/api/v1/versions/${v.id}/playback-url`

afterEach(() => {
  cleanup()
  restaurarApi()
})

/**
 * Cada versión responde con su URL n-ésima (1, 2, 3…), salvo lo que el caso
 * sobrescriba. Las series vuelven sin análisis salvo que el caso pase `series`.
 */
function simularAb(
  propias: Partial<
    Record<string, (n: number) => RespuestaSimulada | Promise<RespuestaSimulada>>
  > = {},
  series: VersionSeries['series'] = null,
) {
  const cuenta: Record<string, number> = {}

  return simularApi(({ url }) => {
    const version = [A, B].find((v) => url.includes(v.id)) as Version
    if (url.endsWith('/series')) return respuestaDeSeries(version, series)

    cuenta[version.id] = (cuenta[version.id] ?? 0) + 1
    const n = cuenta[version.id]

    return (
      propias[version.id]?.(n) ?? {
        status: 200,
        data: { data: { url: urlFirmadaDe(version, n), expires_at: '2026-12-01T20:00:00+00:00' } },
      }
    )
  })
}

function renderAb() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <AbPlayer a={A} b={B} />
      {/* Fuera del reproductor: donde las teclas A y B no deben cambiar de versión. */}
      <textarea aria-label="Notas" />
      <div role="alertdialog" aria-label="Diálogo de prueba">
        <button type="button">Dentro del diálogo</button>
      </div>
    </QueryClientProvider>,
  )

  return userEvent.setup()
}

const audioDe = (v: Version) =>
  document.querySelector<HTMLAudioElement>(`audio[aria-label="Audio de v${v.version_number}"]`)

async function audioConUrl(v: Version, n: number) {
  await waitFor(() => expect(audioDe(v)?.getAttribute('src')).toBe(urlFirmadaDe(v, n)))
  return audioDe(v) as HTMLAudioElement
}

/** El navegador vuelve al inicio al cargar un src nuevo; jsdom no lo hace solo. */
function cargarMetadatos(elemento: HTMLAudioElement) {
  elemento.currentTime = 0
  fireEvent.loadedMetadata(elemento)
}

async function audiosCargados() {
  const audioA = await audioConUrl(A, 1)
  const audioB = await audioConUrl(B, 1)
  cargarMetadatos(audioA)
  cargarMetadatos(audioB)
  return { audioA, audioB }
}

/** El <audio> suena en `segundos`: así lo ve el componente por sus eventos. */
function sonandoEn(elemento: HTMLAudioElement, segundos: number) {
  fireEvent.play(elemento)
  elemento.currentTime = segundos
  fireEvent.timeUpdate(elemento)
}

const radio = (nombre: string) => screen.getByRole<HTMLInputElement>('radio', { name: nombre })
const anuncio = (texto: string) =>
  screen.getAllByRole('status').some((nodo) => nodo.textContent === texto)

describe('AbPlayer', () => {
  it('empieza en B y reproduce la activa', async () => {
    const { play } = simularReproduccion()
    const peticiones = simularAb()
    const user = renderAb()

    const { audioB } = await audiosCargados()

    expect(peticiones.map((p) => p.url)).toEqual(
      expect.arrayContaining([urlDeReproduccion(A), urlDeReproduccion(B)]),
    )
    expect(radio('B · v2').checked).toBe(true)
    expect(radio('A · v1').checked).toBe(false)
    expect(anuncio('Escuchando B · v2')).toBe(true)
    // Al montar no reproduce: espera a «Reproducir».
    expect(play).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Reproducir' }))

    expect(play.mock.contexts).toEqual([audioB])
  })

  it('pasar a A conserva el segundo exacto y sigue sonando', async () => {
    const { play, pause } = simularReproduccion()
    simularAb()
    const user = renderAb()
    const { audioA, audioB } = await audiosCargados()

    sonandoEn(audioB, 83.4)
    expect(screen.getByRole('button', { name: 'Pausar' })).toBeTruthy()

    await user.click(radio('A · v1'))

    expect(pause.mock.contexts).toContain(audioB)
    expect(audioA.currentTime).toBe(83.4)
    expect(play.mock.contexts).toEqual([audioA])
    expect(radio('A · v1').checked).toBe(true)
    expect(anuncio('Escuchando A · v1')).toBe(true)
  })

  it('en pausa, cambiar de versión no reproduce', async () => {
    const { play } = simularReproduccion()
    simularAb()
    const user = renderAb()
    const { audioA, audioB } = await audiosCargados()

    sonandoEn(audioB, 40)
    fireEvent.pause(audioB)

    await user.click(radio('A · v1'))

    expect(audioA.currentTime).toBe(40)
    expect(play).not.toHaveBeenCalled()
  })

  it('las teclas A y B cambian de versión salvo al escribir, con modificadores o en un diálogo', async () => {
    simularReproduccion()
    simularAb()
    const user = renderAb()
    await audiosCargados()

    await user.keyboard('a')
    expect(radio('A · v1').checked).toBe(true)
    expect(anuncio('Escuchando A · v1')).toBe(true)

    await user.keyboard('B')
    expect(radio('B · v2').checked).toBe(true)

    await user.click(screen.getByRole('textbox', { name: 'Notas' }))
    await user.keyboard('a')
    expect(radio('B · v2').checked).toBe(true)

    await user.click(document.body)
    await user.keyboard('{Control>}a{/Control}')
    expect(radio('B · v2').checked).toBe(true)

    screen.getByRole('button', { name: 'Dentro del diálogo' }).focus()
    await user.keyboard('a')
    expect(radio('B · v2').checked).toBe(true)
  })

  it('tras renovar la URL caducada vuelve al segundo y el cambio lo conserva', async () => {
    const { play } = simularReproduccion()
    const peticiones = simularAb()
    const user = renderAb()
    const { audioB } = await audiosCargados()

    sonandoEn(audioB, 61)
    fireEvent.error(audioB)

    const renovado = await audioConUrl(B, 2)
    expect(peticiones.filter((p) => p.url === urlDeReproduccion(B))).toHaveLength(2)

    cargarMetadatos(renovado)

    expect(renovado.currentTime).toBe(61)
    expect(play.mock.contexts).toContain(renovado)

    await user.click(radio('A · v1'))

    expect((audioDe(A) as HTMLAudioElement).currentTime).toBe(61)
  })

  it('un segundo error seguido deja el aviso y deshabilita esa versión', async () => {
    const { play } = simularReproduccion()
    simularAb()
    const user = renderAb()
    const { audioB } = await audiosCargados()

    fireEvent.error(audioB)
    fireEvent.error(await audioConUrl(B, 2))

    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo reproducir v2.')
    expect(radio('B · v2').disabled).toBe(true)
    expect(radio('A · v1').disabled).toBe(false)

    await user.click(radio('A · v1'))
    await user.click(screen.getByRole('button', { name: 'Reproducir' }))

    expect(play.mock.contexts).toEqual([audioDe(A)])
  })

  it('una versión que ya no existe lo dice y no bloquea la otra', async () => {
    const { play } = simularReproduccion()
    simularAb({ [A.id]: () => problema(404, 'RESOURCE_NOT_FOUND') })
    const user = renderAb()

    expect((await screen.findByRole('alert')).textContent).toContain('v1 ya no está disponible.')
    expect(radio('A · v1').disabled).toBe(true)

    const audioB = await audioConUrl(B, 1)
    cargarMetadatos(audioB)
    await user.click(screen.getByRole('button', { name: 'Reproducir' }))

    expect(play.mock.contexts).toEqual([audioB])
  })

  // TS-93 — spec frontend TS-93 §4.4 test 38 (§3.5), enmienda tras la review del PR #78.
  it('si la activa no está disponible, pasa a la otra en pausa: URL en 404', async () => {
    const { play } = simularReproduccion()
    simularAb({ [B.id]: () => problema(404, 'RESOURCE_NOT_FOUND') })
    const user = renderAb()

    expect((await screen.findByRole('alert')).textContent).toContain('v2 ya no está disponible.')
    await waitFor(() => expect(radio('A · v1').checked).toBe(true))
    expect(anuncio('Escuchando A · v1')).toBe(true)

    const audioA = await audioConUrl(A, 1)
    cargarMetadatos(audioA)
    await user.click(screen.getByRole('button', { name: 'Reproducir' }))

    expect(play.mock.contexts).toEqual([audioA])
  })

  it('si la activa no está disponible, pasa a la otra en pausa: dos errores mientras suena', async () => {
    const { play } = simularReproduccion()
    simularAb()
    const user = renderAb()
    const { audioA, audioB } = await audiosCargados()

    await user.click(screen.getByRole('button', { name: 'Reproducir' }))
    sonandoEn(audioB, 61)
    fireEvent.error(audioB)
    fireEvent.error(await audioConUrl(B, 2))

    await waitFor(() => expect(radio('A · v1').checked).toBe(true))
    expect(anuncio('Escuchando A · v1')).toBe(true)
    expect(audioA.currentTime).toBe(61)
    // En pausa: nadie escucha A creyendo que es B.
    expect(play.mock.contexts).toEqual([audioB])

    await user.click(screen.getByRole('button', { name: 'Reproducir' }))

    expect(play.mock.contexts).toEqual([audioB, audioA])
  })

  // TS-93 — spec frontend TS-93 §4.4 test 39 (§3.5), enmienda tras la review del PR #78.
  it('sin audio en la activa, Reproducir y la barra no se pueden usar: mientras carga', async () => {
    simularReproduccion()
    let soltarB: (respuesta: RespuestaSimulada) => void = () => {}
    simularAb({
      [B.id]: () =>
        new Promise((resolve) => {
          soltarB = resolve
        }),
    })
    renderAb()

    const boton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Reproducir' })
    const barra = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Posición' })

    // A ya tiene audio; B, la activa, sigue esperando su URL.
    await audioConUrl(A, 1)
    expect(boton().disabled).toBe(true)
    expect(barra().disabled).toBe(true)
    expect(anuncio('Cargando audio…')).toBe(true)

    soltarB({
      status: 200,
      data: { data: { url: urlFirmadaDe(B, 1), expires_at: '2026-12-01T20:00:00+00:00' } },
    })
    await audioConUrl(B, 1)

    expect(boton().disabled).toBe(false)
    expect(barra().disabled).toBe(false)
    expect(anuncio('Cargando audio…')).toBe(false)
  })

  it('sin audio en la activa, Reproducir y la barra no se pueden usar: las dos caídas', async () => {
    simularReproduccion()
    simularAb({
      [A.id]: () => problema(404, 'RESOURCE_NOT_FOUND'),
      [B.id]: () => problema(404, 'RESOURCE_NOT_FOUND'),
    })
    renderAb()

    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))

    // Con las dos caídas no hay a dónde cambiar.
    expect(radio('B · v2').checked).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reproducir' }).disabled).toBe(
      true,
    )
    expect(screen.getByRole<HTMLInputElement>('slider', { name: 'Posición' }).disabled).toBe(true)
    expect(anuncio('Cargando audio…')).toBe(false)
  })

  // TS-93 — spec frontend TS-93 §4.4 test 37 (§3.5, §3.6).
  it('la curva de la versión activa se resalta', async () => {
    simularReproduccion()
    simularAb({}, seriesPlanas(30))
    const user = renderAb()
    await audiosCargados()
    await screen.findAllByTestId('curve-a')

    const opacidad = (id: string) => screen.getByTestId(id).getAttribute('opacity')
    const ultimaLinea = () =>
      [...document.querySelectorAll('svg[role="img"] polyline')].at(-1)?.getAttribute('data-testid')

    expect(opacidad('curve-a')).toBe('0.4')
    expect(opacidad('curve-b')).toBeNull()
    expect(ultimaLinea()).toBe('curve-b')

    await user.keyboard('a')

    expect(opacidad('curve-a')).toBeNull()
    expect(opacidad('curve-b')).toBe('0.4')
    expect(ultimaLinea()).toBe('curve-a')
  })

  it('la barra de posición mueve la versión activa', async () => {
    simularReproduccion()
    simularAb()
    renderAb()
    const { audioA, audioB } = await audiosCargados()

    sonandoEn(audioB, 83.4)

    const barra = screen.getByRole('slider', { name: 'Posición' })
    expect(barra.getAttribute('aria-valuetext')).toBe('1:23 de 3:42')

    fireEvent.change(barra, { target: { value: '30' } })

    expect(audioB.currentTime).toBe(30)
    expect(audioA.currentTime).toBe(0)
  })
})
