import { Calendar, CircleAlert, Clock, Mail, Upload, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { cn } from '@/lib/utils'
import type { PendingTask } from './dashboardApi'
import { pendingTexts } from './todayTexts'

const ICONS: Record<PendingTask['type'], { icon: LucideIcon; className: string }> = {
  delivery: { icon: CircleAlert, className: 'text-destructive' },
  review_overdue: { icon: Clock, className: 'text-warning' },
  changes_requested: { icon: Upload, className: 'text-accent-foreground' },
  session_request: { icon: Calendar, className: 'text-accent-foreground' },
  invitation_expired: { icon: Mail, className: 'text-accent-foreground' },
}

export default function PendingRow({ task, today }: { task: PendingTask; today: string }) {
  const { icon: Icon, className } = ICONS[task.type]
  const { what, detail, action, to } = pendingTexts(task, today)

  return (
    <li className="border-t border-[#2e2e2e]">
      {/* Los {' '} separan los textos para el lector de pantalla. */}
      <Link
        to={to}
        className="flex min-h-11 items-center gap-3 py-3 hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <Icon aria-hidden="true" className={cn('size-[18px] shrink-0', className)} />
        <span className="min-w-0 flex-1 space-y-1 break-words">
          <span className="block text-sm font-semibold">{what}</span>{' '}
          <span className="block text-xs text-muted-foreground">{detail}</span>
        </span>{' '}
        <span className="shrink-0 text-sm font-semibold text-accent-foreground">{action}</span>
      </Link>
    </li>
  )
}
