import type { PeriodType } from './dashboardApi'
import SegmentedControl from './SegmentedControl'

const OPTIONS = [
  ['month', 'Este mes'],
  ['week', 'Esta semana'],
] as const

interface Props {
  value: PeriodType
  onChange: (period: PeriodType) => void
}

export default function PeriodSelector({ value, onChange }: Props) {
  return (
    <SegmentedControl
      label="Periodo"
      options={OPTIONS}
      value={value}
      onChange={onChange}
      className="sm:shrink-0 [&>button]:px-4"
    />
  )
}
