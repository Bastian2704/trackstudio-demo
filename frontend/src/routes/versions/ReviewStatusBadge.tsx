import { cn } from '@/lib/utils'
import { CHIP_CLASS } from '@/routes/artists/artistStyles'

import { reviewStatusLabel, type ReviewStatus } from './versionSchema'

const STATUS_CLASS: Record<ReviewStatus, string> = {
  en_revision: 'bg-accent text-accent-foreground',
  cambios_pedidos: 'bg-[rgba(251,191,36,0.1)] text-warning',
  aprobada: 'bg-[rgba(52,211,153,0.1)] text-success',
  superada: 'bg-secondary text-muted-foreground',
}

export default function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span className={cn(CHIP_CLASS, STATUS_CLASS[status])}>
      {/* El punto solo repite el color; el estado lo dice el texto. */}
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {reviewStatusLabel(status)}
    </span>
  )
}
