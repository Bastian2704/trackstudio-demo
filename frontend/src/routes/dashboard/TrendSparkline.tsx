import { Line, LineChart, YAxis } from 'recharts'

import type { KpiIndicator } from './dashboardApi'
import { trendLabel, type PeriodTexts } from './kpiTexts'

// El lector de pantalla oye las cifras del contenedor; el SVG es solo dibujo.
export default function TrendSparkline({ kpi, texts }: { kpi: KpiIndicator; texts: PeriodTexts }) {
  return (
    <div role="img" aria-label={trendLabel(kpi, texts)} className="mt-auto h-8 w-full">
      <LineChart
        responsive
        data={kpi.trend}
        style={{ width: '100%', height: 32 }}
        margin={{ top: 2, right: 2, bottom: 2, left: 2 }}
        accessibilityLayer={false}
      >
        <YAxis hide domain={['dataMin', 'dataMax']} />
        {/* Un periodo sin datos queda como hueco, no se une con sus vecinos. */}
        <Line
          type="linear"
          dataKey="value"
          dot={false}
          isAnimationActive={false}
          connectNulls={false}
          stroke="#9887ef"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </LineChart>
    </div>
  )
}
