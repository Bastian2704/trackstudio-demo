import { cn } from '@/lib/utils'
import type { IndicatorId } from './dashboardApi'
import { effectOf, formatVariation, type PeriodTexts } from './kpiTexts'

interface Props {
  id: IndicatorId
  variation: number | null
  higherIsBetter: boolean
  texts: PeriodTexts
  // En la tarjeta la cifra lleva «vs. …»; en el detalle la comparación va aparte.
  withVersus?: boolean
  className?: string
}

// El color sale de data-effect; «Sube/Baja» y «(mejora/empeora)» lo dicen sin depender del color.
export default function Variation({
  id,
  variation,
  higherIsBetter,
  texts,
  withVersus,
  className,
}: Props) {
  const effect = effectOf(variation, higherIsBetter)

  let content
  if (variation === null) {
    content = `Sin datos de ${texts.previousName}`
  } else if (variation === 0) {
    content = `Igual que ${texts.previousName}`
  } else {
    const up = variation > 0
    content = (
      <>
        <span className="sr-only">{up ? 'Sube' : 'Baja'} </span>
        <span aria-hidden="true">{up ? '▲' : '▼'}</span> {formatVariation(id, variation)}
        {withVersus && (
          <>
            {' '}
            <span className="font-normal text-placeholder">{texts.versus}</span>
          </>
        )}
        <span className="sr-only"> ({effect === 'better' ? 'mejora' : 'empeora'})</span>
      </>
    )
  }

  return (
    <span
      data-effect={effect}
      className={cn(
        'text-sm font-medium tabular-nums data-[effect=better]:text-success data-[effect=same]:text-muted-foreground data-[effect=worse]:text-destructive',
        withVersus && 'text-xs font-semibold',
        className,
      )}
    >
      {content}
    </span>
  )
}
