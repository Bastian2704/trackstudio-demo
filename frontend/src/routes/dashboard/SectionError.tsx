import ErrorAlert from '@/components/ErrorAlert'
import { Button } from '@/components/ui/button'

interface Props {
  message: string
  onRetry: () => void
}

// Cada sección falla por su cuenta: el aviso aclara que las demás siguen.
export default function SectionError({ message, onRetry }: Props) {
  return (
    <div className="space-y-3">
      <ErrorAlert>
        <p>{message}</p>
        <p>El resto del dashboard sigue funcionando. Vuelve a intentarlo en un momento.</p>
      </ErrorAlert>
      <Button type="button" variant="outline" className="h-11" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  )
}
