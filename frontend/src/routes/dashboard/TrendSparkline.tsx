import { Line, LineChart, Tooltip, YAxis } from 'recharts'

import type { KpiIndicator } from './dashboardApi'
import { trendLabel, trendValue, type PeriodTexts } from './kpiTexts'

// El lector de pantalla oye las cifras del contenedor; el SVG y el tooltip son solo dibujo.
export default function TrendSparkline({ kpi, texts }: { kpi: KpiIndicator; texts: PeriodTexts }) {
  return (
    <div role="img" aria-label={trendLabel(kpi, texts)} className="mt-auto h-8 w-full">
      {/* El punto activo asoma por los bordes del dibujo en el primer y el último periodo. */}
      <div aria-hidden="true" className="[&_.recharts-surface]:overflow-visible">
        <LineChart
          responsive
          data={kpi.trend}
          style={{ width: '100%', height: 32 }}
          margin={{ top: 2, right: 2, bottom: 2, left: 2 }}
          accessibilityLayer={false}
        >
          <YAxis hide domain={['dataMin', 'dataMax']} />
          {/* Sin filterNull={false}, un periodo sin datos no tendría tooltip. */}
          <Tooltip
            cursor={false}
            isAnimationActive={false}
            filterNull={false}
            position={{ y: -32 }}
            content={({ payload }) => {
              const point = payload[0]?.payload as KpiIndicator['trend'][number] | undefined
              if (!point) return null
              return (
                <p className="rounded-[6px] border border-border bg-[#2a2a2a] px-2 py-1 text-xs whitespace-nowrap text-muted-foreground">
                  {`${texts.trendEntry(point.start)} · `}
                  <span className="font-semibold text-foreground">
                    {trendValue(kpi.id, point.value)}
                  </span>
                </p>
              )
            }}
          />
          {/* Un periodo sin datos queda como hueco, no se une con sus vecinos. */}
          <Line
            type="linear"
            dataKey="value"
            dot={false}
            activeDot={{ r: 5, fill: '#9887ef', stroke: '#131313', strokeWidth: 2 }}
            isAnimationActive={false}
            connectNulls={false}
            stroke="#9887ef"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </LineChart>
      </div>
    </div>
  )
}
