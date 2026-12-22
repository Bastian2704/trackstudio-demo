import { X } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

interface Props {
  title: string
  subtitle: string
  open: boolean
  onOpenChange: (open: boolean) => void
  // Se abre sin Dialog.Trigger: al cerrar, el foco vuelve aquí a mano.
  returnFocus: RefObject<HTMLButtonElement | null>
  children: ReactNode
}

export default function DetailDialog({
  title,
  subtitle,
  open,
  onOpenChange,
  returnFocus,
  children,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        finalFocus={returnFocus}
        className="max-h-[calc(100dvh-2rem)] max-w-[560px] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1 break-words">
            <DialogTitle>{title}</DialogTitle>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}
