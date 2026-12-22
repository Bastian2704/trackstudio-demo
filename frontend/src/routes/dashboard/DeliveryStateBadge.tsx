import {
  CircleAlert,
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { CHIP_CLASS } from '../artists/artistStyles'
import type { DeliveryState } from './dashboardApi'

const STATES: Record<DeliveryState, { label: string; icon: LucideIcon; className: string }> = {
  overdue: {
    label: 'Vencida',
    icon: CircleAlert,
    className: 'bg-destructive/15 text-destructive',
  },
  late: { label: 'No llega', icon: CircleX, className: 'bg-destructive/15 text-destructive' },
  tight: { label: 'Justo', icon: Clock, className: 'bg-warning/12 text-warning' },
  on_time: { label: 'A tiempo', icon: CircleCheck, className: 'bg-success/12 text-success' },
  insufficient_data: {
    label: 'Sin datos',
    icon: CircleMinus,
    className: 'bg-muted-foreground/10 text-muted-foreground',
  },
}

export default function DeliveryStateBadge({ state }: { state: DeliveryState }) {
  const { label, icon: Icon, className } = STATES[state]

  return (
    <span className={cn(CHIP_CLASS, 'shrink-0 py-1 text-xs whitespace-nowrap', className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      <span>{label}</span>
    </span>
  )
}
