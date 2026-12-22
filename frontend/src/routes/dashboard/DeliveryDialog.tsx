import type { ReactNode, RefObject } from 'react'

import type { DashboardDeliveries, Delivery } from './dashboardApi'
import DeliveryStateBadge from './DeliveryStateBadge'
import {
  approvedCount,
  approvedLabel,
  dialogSubtitle,
  finishText,
  pendingText,
  stateReason,
  weeklyPace,
} from './deliveryTexts'
import DetailDialog from './DetailDialog'
import { dateText } from './kpiTexts'

interface Props {
  delivery: Delivery
  rules: DashboardDeliveries['rules']
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocus: RefObject<HTMLButtonElement | null>
}

export default function DeliveryDialog({ delivery, rules, today, ...dialog }: Props) {
  const { days_elapsed, pace_per_week, estimated_finish } = delivery.forecast

  return (
    <DetailDialog
      title={`«${delivery.name}»`}
      subtitle={dialogSubtitle(delivery, today)}
      {...dialog}
    >
      <Block title="Qué mide">
        <p>Si la producción llega a su fecha al ritmo al que se aprueban sus canciones.</p>
      </Block>

      <Block title="Cómo sale la fecha">
        <dl className="space-y-2">
          <Fact label={approvedLabel(days_elapsed)}>{approvedCount(delivery)}</Fact>
          <Fact label="Ritmo">
            {pace_per_week === null ? (
              <>
                <span aria-hidden="true">—</span>
                <span className="sr-only">Sin ritmo todavía</span>
              </>
            ) : (
              weeklyPace(pace_per_week)
            )}
          </Fact>
          <Fact label="Faltan">{pendingText(delivery)}</Fact>
        </dl>
        <div className="pt-1.5">
          {estimated_finish === null ? (
            <p aria-hidden="true" className="text-[26px]/8 font-bold">
              —
            </p>
          ) : (
            <p className="text-[26px]/8 font-bold">{dateText(estimated_finish, today, 'long')}</p>
          )}
          <p className="text-[13px] text-placeholder">{finishText(delivery, today)}</p>
        </div>
      </Block>

      <Block title="Por qué este estado">
        <DeliveryStateBadge state={delivery.state} />
        <p>{stateReason(delivery, rules)}</p>
      </Block>
    </DetailDialog>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-[8px] border border-[#2e2e2e] bg-background px-3.5 py-3 text-sm">
      <h3 className="text-[11px] font-semibold tracking-[0.6px] text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
    </div>
  )
}
