import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'

import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import type { ApiErrorBody } from '@/lib/api'
import { formatTimestamp } from '@/routes/comments/commentSchema'

import CompareCurves from './CompareCurves'
import { fetchPlaybackUrl } from './versionApi'
import { type Version, versionTitle } from './versionSchema'

type Side = 'a' | 'b'

const SIDES: Side[] = ['a', 'b']

// Donde las teclas A y B se escriben o deciden otra cosa, no cambian de versión.
const TYPING_TARGET =
  'textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="alertdialog"], input:not([type="radio"]):not([type="range"])'

let mounts = 0

function playbackQuery(version: Version, mount: number) {
  return {
    // 'ab' la separa de la del reproductor del historial, que lleva su propio contador.
    queryKey: ['versions', version.id, 'playback-url', 'ab', mount],
    queryFn: () => fetchPlaybackUrl(version.id),
    staleTime: Infinity,
    gcTime: 0,
    retry: false as const,
  }
}

/**
 * Dos <audio> con una sola posición: solo suena la versión activa y, al
 * cambiar, la otra entra en el mismo punto. La posición vive en un ref y no en
 * el <audio>, así sobrevive a la renovación de una URL caducada.
 */
export default function AbPlayer({ a, b }: { a: Version; b: Version }) {
  const versions: Record<Side, Version> = { a, b }
  const name = useId()
  const [mount] = useState(() => ++mounts)
  const urls = {
    a: useQuery(playbackQuery(a, mount)),
    b: useQuery(playbackQuery(b, mount)),
  }

  const audios = useRef<Record<Side, HTMLAudioElement | null>>({ a: null, b: null })
  // Los manejadores del <audio> y del teclado leen la activa sin esperar a un render.
  const activeRef = useRef<Side>('b')
  const positionRef = useRef(0)
  const wantsToPlay = useRef(false)
  const renewing = useRef<Record<Side, boolean>>({ a: false, b: false })

  const [active, setActive] = useState<Side>('b')
  const [playing, setPlaying] = useState(false)
  // Redondeada al segundo: solo sirve para pintar.
  const [positionMs, setPositionMs] = useState(0)
  const [broken, setBroken] = useState<Record<Side, boolean>>({ a: false, b: false })

  function problem(side: Side): string | null {
    const title = versionTitle(versions[side])
    const query = urls[side]

    if (broken[side]) return `No se pudo reproducir ${title}.`
    if (!query.isError) return null

    const notFound =
      isAxiosError<ApiErrorBody>(query.error) &&
      query.error.response?.data.code === 'RESOURCE_NOT_FOUND'

    return notFound ? `${title} ya no está disponible.` : `No se pudo reproducir ${title}.`
  }

  function setPlayingTo(next: boolean) {
    wantsToPlay.current = next
    setPlaying(next)
  }

  function switchTo(side: Side) {
    if (side === activeRef.current || problem(side) !== null) return

    const leaving = audios.current[activeRef.current]
    const entering = audios.current[side]

    leaving?.pause()
    activeRef.current = side
    setActive(side)

    if (entering) {
      entering.currentTime = positionRef.current
      if (wantsToPlay.current) entering.play().catch(() => {})
    }
  }

  function seekTo(ms: number, play = true) {
    positionRef.current = ms / 1000
    setPositionMs(Math.floor(ms / 1000) * 1000)

    const audio = audios.current[activeRef.current]
    if (!audio) return

    audio.currentTime = ms / 1000
    if (play) {
      setPlayingTo(true)
      audio.play().catch(() => {})
    }
  }

  function togglePlay() {
    const audio = audios.current[activeRef.current]
    if (!audio) return

    const next = !wantsToPlay.current
    setPlayingTo(next)
    if (next) audio.play().catch(() => {})
    else audio.pause()
  }

  // Si la activa deja de estar disponible y la otra no, se pasa a la otra en
  // pausa: que no siga sonando una versión mientras se cree que es la otra.
  const other: Side = active === 'a' ? 'b' : 'a'
  if (problem(active) !== null && problem(other) === null) {
    setActive(other)
    setPlaying(false)
  }

  useEffect(() => {
    // switchTo ya deja el ref al día: solo llega aquí el cambio automático.
    if (activeRef.current === active) return

    activeRef.current = active
    wantsToPlay.current = false
    const entering = audios.current[active]
    if (entering) entering.currentTime = positionRef.current
  }, [active])

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return

    const side = event.key.toLowerCase()
    if (side !== 'a' && side !== 'b') return
    if (event.target instanceof Element && event.target.closest(TYPING_TARGET)) return

    switchTo(side)
  })

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  function renderAudio(side: Side) {
    const query = urls[side]
    if (!query.data || broken[side]) return null

    // Solo los eventos de la activa mueven el estado: la otra está en pausa esperando.
    const isActive = () => activeRef.current === side

    return (
      <audio
        // Una URL renovada puede ser idéntica (S3 firma por segundos): la key
        // monta otro <audio> para que el navegador vuelva a cargar.
        key={query.dataUpdatedAt}
        ref={(element) => {
          audios.current[side] = element
        }}
        src={query.data.url}
        preload="metadata"
        controlsList="nodownload"
        aria-label={`Audio de ${versionTitle(versions[side])}`}
        onContextMenu={(event) => event.preventDefault()}
        onPlay={() => {
          if (isActive()) setPlayingTo(true)
        }}
        onPause={() => {
          if (isActive()) setPlayingTo(false)
        }}
        onTimeUpdate={(event) => {
          // Durante la renovación el <audio> nuevo está en 0 hasta loadedmetadata.
          if (!isActive() || renewing.current[side]) return

          positionRef.current = event.currentTarget.currentTime
          setPositionMs(Math.floor(event.currentTarget.currentTime) * 1000)
        }}
        onLoadedMetadata={(event) => {
          renewing.current[side] = false
          if (!isActive()) return

          event.currentTarget.currentTime = positionRef.current
          if (wantsToPlay.current) event.currentTarget.play().catch(() => {})
        }}
        onError={() => {
          // Un segundo error seguido no es una URL caducada: se deja de intentar.
          if (renewing.current[side]) {
            setBroken((prev) => ({ ...prev, [side]: true }))
            return
          }

          renewing.current[side] = true
          void query.refetch()
        }}
      />
    )
  }

  const activeTitle = versionTitle(versions[active])
  const maxSeconds = Math.ceil(Math.max(a.duration_ms ?? 0, b.duration_ms ?? 0) / 1000)
  const activeDuration = formatTimestamp(versions[active].duration_ms ?? 0)
  const hasAudio = urls[active].isSuccess && !broken[active]

  return (
    <section aria-label="Comparación A/B" className="space-y-4 rounded-lg border p-4">
      {SIDES.map((side) => {
        const message = problem(side)
        return message && <ErrorAlert key={side}>{message}</ErrorAlert>
      })}

      <div className="flex flex-wrap items-center gap-3">
        <fieldset className="flex items-center gap-3">
          <legend className="mr-2 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
            Escuchando
          </legend>
          {SIDES.map((side) => (
            <label key={side} className="flex w-full items-center gap-1 text-sm sm:w-auto">
              <input
                type="radio"
                name={name}
                value={side}
                checked={active === side}
                disabled={problem(side) !== null}
                onChange={() => switchTo(side)}
              />
              {`${side.toUpperCase()} · ${versionTitle(versions[side])}`}
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Tecla A o B: cambia de versión en el mismo segundo
        </p>
      </div>

      <p role="status" className="sr-only">
        {`Escuchando ${active.toUpperCase()} · ${activeTitle}`}
      </p>

      {urls[active].isPending && <p role="status">Cargando audio…</p>}

      <div className="flex items-center gap-3">
        <Button onClick={togglePlay} disabled={!hasAudio}>
          {playing ? 'Pausar' : 'Reproducir'}
        </Button>
        <span className="text-sm tabular-nums">{formatTimestamp(positionMs)}</span>
        <input
          type="range"
          aria-label="Posición"
          aria-valuetext={`${formatTimestamp(positionMs)} de ${activeDuration}`}
          min={0}
          max={maxSeconds}
          step={1}
          disabled={!hasAudio}
          value={positionMs / 1000}
          onChange={(event) => seekTo(Number(event.target.value) * 1000, false)}
          // Sin min-w-0 el range no baja de su ancho nativo y empuja la duración fuera.
          className="min-w-0 flex-1"
        />
        <span className="text-sm tabular-nums">{activeDuration}</span>
      </div>

      {/* Un contenedor por versión: las key de los dos <audio> pueden coincidir. */}
      {SIDES.map((side) => (
        <div key={side}>{renderAudio(side)}</div>
      ))}

      <CompareCurves a={a} b={b} active={active} positionMs={positionMs} onSeek={seekTo} />
    </section>
  )
}
