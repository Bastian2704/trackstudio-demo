import { CircleCheck, CircleMinus, CircleX, Clock, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { CHIP_CLASS } from '../artists/artistStyles'
import type { SessionAttendance } from '../sessions/sessionApi'
import type { TodaySession } from './dashboardApi'

interface Badge {
  label: string
  icon: LucideIcon
  className: string
}

const REQUESTED: Badge = {
  label: 'Por responder',
  icon: Clock,
  className: 'bg-warning/12 text-warning',
}

const ATTENDANCE: Record<SessionAttendance, Badge> = {
  asistira: { label: 'Viene', icon: CircleCheck, className: 'bg-success/12 text-success' },
  no_asistira: {
    label: 'No viene',
    icon: CircleX,
    className: 'bg-destructive/15 text-destructive',
  },
  sin_responder: {
    label: 'No confirma',
    icon: CircleMinus,
    className: 'bg-muted-foreground/10 text-muted-foreground',
  },
}

export default function AttendanceBadge({ session }: { session: TodaySession }) {
  // En una solicitud quien falta por responder es el productor, no el artista.
  const badge = session.status === 'solicitada' ? REQUESTED : ATTENDANCE[session.artist_attendance]
  const { label, icon: Icon, className } = badge

  return (
    <span className={cn(CHIP_CLASS, 'shrink-0 py-1 text-xs whitespace-nowrap', className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      <span>{label}</span>
    </span>
  )
}
