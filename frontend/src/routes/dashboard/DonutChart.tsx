import type { LucideIcon } from 'lucide-react'
import { createContext, useContext, useMemo, useState } from 'react'
import { Pie, PieChart, Sector, type PieSectorShapeProps } from 'recharts'

import { cn } from '@/lib/utils'
import { percentText } from './kpiTexts'

const SIZE = 128
const FADE_CLASS = 'transition-opacity duration-150 motion-reduce:transition-none'

export interface DonutPart {
  key: string
  label: string
  // Va bajo la cifra del centro, en minúscula.
  centerLabel: string
  value: number
  color: string
  icon: LucideIcon
  iconClass: string
}

interface Props {
  title: string
  column: string
  valueColumn: string
  parts: DonutPart[]
  center: { value: string; label: string }
  partValue: (part: DonutPart) => string
}

const ActiveKey = createContext<string | null>(null)

const isDimmed = (active: string | null, key: string) => active !== null && active !== key

export default function DonutChart({
  title,
  column,
  valueColumn,
  parts,
  center,
  partValue,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  // Una parte en 0 no está en el anillo: no hay nada que resaltar.
  const active = parts.find((part) => part.key === hovered && part.value > 0)
  const activeKey = active?.key ?? null
  const shown = active ? { value: partValue(active), label: active.centerLabel } : center

  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const description = parts
    .map((part) => `${part.centerLabel}, ${part.value}, ${percentText(part.value, total)}`)
    .join('; ')

  // Recharts rehace los sectores si cambia cualquier prop, y se perdería la transición.
  // Por eso el dibujo se memoriza y la parte activa le llega por contexto.
  const chart = useMemo(() => {
    const drawn = parts.filter((part) => part.value > 0)
    return (
      <PieChart width={SIZE} height={SIZE} accessibilityLayer={false}>
        <Pie
          // La parte va anidada: Recharts esparce cada dato como props, y `key` no puede ir ahí.
          data={drawn.map((part) => ({ part, value: part.value }))}
          dataKey="value"
          innerRadius={47}
          outerRadius={SIZE / 2}
          startAngle={90}
          endAngle={-270}
          paddingAngle={2}
          stroke="none"
          isAnimationActive={false}
          rootTabIndex={-1}
          shape={DonutSector}
          onMouseEnter={(_, index) => setHovered(drawn[index].key)}
          onMouseLeave={() => setHovered(null)}
        />
      </PieChart>
    )
  }, [parts])

  return (
    <div className="space-y-3">
      <div role="img" aria-label={`${title}: ${description}`} className="relative mx-auto size-32">
        <ActiveKey value={activeKey}>{chart}</ActiveKey>
        <div
          data-testid="centro"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        >
          <span className="text-2xl/7 font-bold tabular-nums">{shown.value}</span>{' '}
          <span className="text-[11px] text-placeholder">{shown.label}</span>
        </div>
      </div>

      {/* La leyenda es también la tabla que recorre el lector de pantalla. */}
      <table className="w-full text-[13px]">
        <caption className="sr-only">{title}</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">{column}</th>
            <th scope="col">{valueColumn}</th>
          </tr>
        </thead>
        <tbody>
          {parts.map((part) => (
            <tr
              key={part.key}
              data-dimmed={isDimmed(activeKey, part.key)}
              onMouseEnter={() => setHovered(part.key)}
              onMouseLeave={() => setHovered(null)}
              className={cn(FADE_CLASS, isDimmed(activeKey, part.key) && 'opacity-40')}
            >
              <th scope="row" className="py-1.5 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: part.color }}
                  />
                  <part.icon aria-hidden="true" className={cn('size-4 shrink-0', part.iconClass)} />
                  {part.label}
                </span>
              </th>
              <td className="py-1.5 text-right font-semibold whitespace-nowrap tabular-nums">
                {`${part.value} · ${percentText(part.value, total)}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DonutSector(props: PieSectorShapeProps) {
  const active = useContext(ActiveKey)
  const { part } = props.payload as { part: DonutPart }
  const dimmed = isDimmed(active, part.key)

  return (
    <g
      data-testid={`parte-${part.key}`}
      data-dimmed={dimmed}
      className={cn(FADE_CLASS, dimmed && 'opacity-40')}
    >
      <Sector {...props} fill={part.color} />
    </g>
  )
}
