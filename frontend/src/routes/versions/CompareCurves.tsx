import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'

import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'
import { formatTimestamp } from '@/routes/comments/commentSchema'

import { DIFF_THRESHOLD_DB, type DiffZone, diffZones, zonesSummary } from './compareSchema'
import { fetchVersionSeries } from './versionApi'
import { formatDb, SERIES_KEYS, type SeriesKey, type Version, versionTitle } from './versionSchema'

interface CompareCurvesProps {
  a: Version
  b: Version
  /** La que suena: su línea se resalta. */
  active: 'a' | 'b'
  positionMs: number
  onSeek: (ms: number) => void
}

const NO_ANALYSIS_NOTE =
  'La escucha A/B funciona igual. Las versiones subidas antes del análisis, las de más de 20 min y las que fallaron quedan así.'

function seriesQuery(version: Version) {
  return {
    queryKey: ['versions', version.id, 'series'],
    queryFn: () => fetchVersionSeries(version.id),
    // Una versión verificada no cambia de análisis.
    staleTime: Infinity,
  }
}

export default function CompareCurves({ a, b, active, positionMs, onSeek }: CompareCurvesProps) {
  const name = useId()
  const [key, setKey] = useState<SeriesKey>('loudness')
  const queryA = useQuery(seriesQuery(a))
  const queryB = useQuery(seriesQuery(b))

  let body

  if (queryA.isError || queryB.isError) {
    body = (
      <div className="space-y-2">
        <ErrorAlert>No se pudieron cargar las curvas.</ErrorAlert>
        <p className="text-sm text-muted-foreground">
          La escucha A/B, el motivo y las diferencias globales siguen funcionando.
        </p>
        <Button
          variant="outline"
          onClick={() => {
            // Solo se repite la que falló: la otra ya está en caché.
            for (const query of [queryA, queryB]) if (query.isError) void query.refetch()
          }}
        >
          Reintentar
        </Button>
      </div>
    )
  } else if (queryA.isPending || queryB.isPending) {
    body = <p role="status">Cargando curvas…</p>
  } else {
    const seriesA = queryA.data.series
    const seriesB = queryB.data.series

    if (!seriesA || !seriesB) {
      const missing =
        !seriesA && !seriesB
          ? 'Ninguna de las dos versiones tiene análisis'
          : `${versionTitle(seriesA ? b : a)} no tiene análisis`

      body = (
        <div className="space-y-1">
          <p className="font-medium">{`${missing}: no hay curvas que comparar`}</p>
          <p className="text-sm text-muted-foreground">{NO_ANALYSIS_NOTE}</p>
        </div>
      )
    } else {
      const zones = diffZones(seriesA[key], seriesB[key])
      const label = SERIES_KEYS.find((s) => s.value === key)?.label ?? ''
      // B se dibuja encima de A: si son iguales, A queda tapada y parece que no cargó.
      const same =
        seriesA[key].length === seriesB[key].length &&
        seriesA[key].every((value, i) => value === seriesB[key][i])

      body = (
        <div className="space-y-3">
          {/* Cada muestra repite el trazo de su elemento en la gráfica. */}
          <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <svg aria-hidden="true" width={20} height={8}>
                <line {...LINE_A} x1={0} y1={4} x2={20} y2={4} />
              </svg>
              {`A · ${versionTitle(a)} (discontinua)`}
            </li>
            <li className="flex items-center gap-1.5">
              <svg aria-hidden="true" width={20} height={8}>
                <line {...LINE_B} x1={0} y1={4} x2={20} y2={4} />
              </svg>
              {`B · ${versionTitle(b)}`}
            </li>
            <li className="flex items-center gap-1.5">
              <svg aria-hidden="true" width={12} height={12}>
                <rect width={12} height={12} className={ZONE_CLASS} />
              </svg>
              {`Diferencia > ${DIFF_THRESHOLD_DB} dB`}
            </li>
          </ul>
          <CurvesChart
            label={`Curva de ${label} de A · ${versionTitle(a)} y B · ${versionTitle(b)}. ${zonesSummary(zones.length).replace(/:$/, '')}`}
            seriesA={seriesA[key]}
            seriesB={seriesB[key]}
            zones={zones}
            active={active}
            positionMs={positionMs}
          />
          <p className="text-sm">{zonesSummary(zones.length)}</p>
          {same && <p className="text-sm text-muted-foreground">Las dos curvas coinciden.</p>}
          {zones.length > 0 && (
            <>
              <ul className="flex flex-wrap gap-2">
                {zones.map((zone) => {
                  const from = formatTimestamp(zone.startMs)
                  const delta = `${formatDb(zone.deltaDb)} dB`

                  return (
                    <li key={zone.startMs}>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Escuchar desde ${from}, B ${delta}`}
                        onClick={() => onSeek(zone.startMs)}
                      >
                        {`${from}–${formatTimestamp(zone.endMs)}`}
                        <span className="text-muted-foreground">{delta}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
              <p className="text-xs text-muted-foreground">
                Pulsa un tramo para escucharlo desde su inicio
              </p>
            </>
          )}
        </div>
      )
    }
  }

  return (
    <div className="space-y-3">
      <fieldset className="flex flex-wrap items-center gap-3">
        <legend className="mr-2 font-semibold">Curvas</legend>
        {SERIES_KEYS.map((series) => (
          <label key={series.value} className="flex items-center gap-1 text-sm">
            <input
              type="radio"
              name={name}
              value={series.value}
              checked={key === series.value}
              onChange={() => setKey(series.value)}
            />
            {series.label}
          </label>
        ))}
      </fieldset>
      {body}
    </div>
  )
}

const WIDTH = 640
const HEIGHT = 200
const LEFT = 44
const RIGHT = 8
const TOP = 8
const PLOT_HEIGHT = 160
// El SVG escala su texto con el ancho: por debajo de WIDTH se dibuja al ancho real y,
// por encima, el tamaño se corrige para que en pantalla nunca baje de MIN_FONT_PX.
const FONT_SIZE = 10
const MIN_FONT_PX = 11
const DB_STEP = 6

const LINE_A = { stroke: 'currentColor', strokeWidth: 1.5, strokeDasharray: '4 3' }
const LINE_B = { className: 'stroke-primary', strokeWidth: 2 }
const ZONE_CLASS = 'fill-yellow-500/20'

/** Un `points` por racha sin silencio: un null corta la línea en vez de unirla a 0. */
function toPolylines(
  series: (number | null)[],
  x: (s: number) => number,
  y: (v: number) => number,
) {
  const lines: string[] = []
  let current: string[] = []

  series.forEach((value, i) => {
    if (value === null) {
      if (current.length > 0) lines.push(current.join(' '))
      current = []
      return
    }
    current.push(`${x(i + 0.5)},${y(value)}`)
  })
  if (current.length > 0) lines.push(current.join(' '))

  return lines
}

interface CurvesChartProps {
  label: string
  seriesA: (number | null)[]
  seriesB: (number | null)[]
  zones: DiffZone[]
  active: 'a' | 'b'
  positionMs: number
}

/** Ancho en píxeles del elemento; 0 hasta medirlo o sin ResizeObserver. */
function useWidth<T extends Element>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return [ref, width] as const
}

function CurvesChart({ label, seriesA, seriesB, zones, active, positionMs }: CurvesChartProps) {
  const [svg, measured] = useWidth<SVGSVGElement>()
  const width = measured > 0 && measured < WIDTH ? measured : WIDTH
  const fontSize = measured > 0 ? Math.max(FONT_SIZE, (MIN_FONT_PX * width) / measured) : FONT_SIZE
  const plotWidth = width - LEFT - RIGHT
  const seconds = Math.max(seriesA.length, seriesB.length, 1)
  const values = [...seriesA, ...seriesB].filter((v): v is number => v !== null)
  const top = values.length > 0 ? Math.ceil(Math.max(...values) / DB_STEP) * DB_STEP : 0
  // Con una curva plana top y bottom coinciden: se fuerza al menos un escalón.
  const bottom =
    values.length > 0
      ? Math.min(Math.floor(Math.min(...values) / DB_STEP) * DB_STEP, top - DB_STEP)
      : top - DB_STEP

  const x = (s: number) => LEFT + (s / seconds) * plotWidth
  const y = (v: number) => TOP + ((top - v) / (top - bottom)) * PLOT_HEIGHT

  const dbTicks: number[] = []
  for (let db = top; db >= bottom; db -= DB_STEP) dbTicks.push(db)
  const minuteTicks = Array.from({ length: Math.floor(seconds / 60) + 1 }, (_, m) => m * 60)

  return (
    <svg
      role="img"
      aria-label={label}
      ref={svg}
      viewBox={`0 0 ${width} ${HEIGHT}`}
      className="h-auto w-full text-muted-foreground"
    >
      {zones.map((zone) => (
        <rect
          key={zone.startMs}
          data-testid="diff-zone"
          x={x(zone.startMs / 1000)}
          y={TOP}
          width={((zone.endMs - zone.startMs) / 1000 / seconds) * plotWidth}
          height={PLOT_HEIGHT}
          className={ZONE_CLASS}
        />
      ))}
      {dbTicks.map((db) => (
        <text
          key={db}
          x={LEFT - 6}
          y={y(db)}
          textAnchor="end"
          dominantBaseline="middle"
          fontSize={fontSize}
          fill="currentColor"
        >
          {`${formatDb(db).replace('+', '')} dB`}
        </text>
      ))}
      {minuteTicks.map((s) => (
        <text
          key={s}
          x={x(s)}
          y={HEIGHT - 6}
          textAnchor="middle"
          fontSize={fontSize}
          fill="currentColor"
        >
          {formatTimestamp(s * 1000)}
        </text>
      ))}
      {/* La activa va al final para quedar encima; la otra se atenúa. */}
      {(active === 'a' ? (['b', 'a'] as const) : (['a', 'b'] as const)).map((side) =>
        toPolylines(side === 'a' ? seriesA : seriesB, x, y).map((points) => (
          <polyline
            key={`${side}-${points}`}
            data-testid={`curve-${side}`}
            points={points}
            fill="none"
            opacity={side === active ? undefined : 0.4}
            {...(side === 'a' ? LINE_A : LINE_B)}
          />
        )),
      )}
      <line
        x1={x(positionMs / 1000)}
        x2={x(positionMs / 1000)}
        y1={TOP}
        y2={TOP + PLOT_HEIGHT}
        className="stroke-foreground"
        strokeWidth={1}
      />
    </svg>
  )
}
