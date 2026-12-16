import type { PeriodType } from './dashboardApi'

const OPTIONS: [PeriodType, string][] = [
  ['month', 'Este mes'],
  ['week', 'Esta semana'],
]

interface Props {
  value: PeriodType
  onChange: (period: PeriodType) => void
}

export default function PeriodSelector({ value, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Periodo"
      className="grid grid-cols-2 rounded-lg border border-border bg-muted p-1 sm:shrink-0"
    >
      {OPTIONS.map(([option, label]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className="min-h-11 rounded-md px-4 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-background aria-pressed:text-foreground"
        >
          {label}
        </button>
      ))}
    </div>
  )
}
