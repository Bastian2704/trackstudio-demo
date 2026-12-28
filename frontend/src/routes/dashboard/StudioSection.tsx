import { useQuery } from '@tanstack/react-query'
import {
  CircleCheck,
  CircleMinus,
  CloudAlert,
  HardDrive,
  Mail,
  MailPlus,
  MailWarning,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'

import { cn } from '@/lib/utils'
import { PANEL_CLASS } from '../artists/artistStyles'
import { fetchDashboardStudio, type DashboardStudio } from './dashboardApi'
import SectionError from './SectionError'
import { BLOCK_CLASS, BLOCK_TITLE_CLASS, COLUMNS_CLASS } from './sectionStyles'
import SegmentedControl from './SegmentedControl'
import { formatBytes, othersText, quotaText, type UsageView } from './studioTexts'

const IN_USE_COLOR = 'var(--primary)'
const DELETED_COLOR = '#77738a'
const DIVIDER_CLASS = 'border-t border-[#2e2e2e] pt-3'

export default function StudioSection() {
  const query = useQuery({ queryKey: ['dashboard', 'studio'], queryFn: fetchDashboardStudio })

  let body
  if (query.isPending) {
    body = <Skeleton />
  } else if (query.isLoadingError) {
    // Solo sin datos: si falla una actualización, lo ya cargado sigue a la vista.
    body = (
      <SectionError
        message="No pudimos cargar el estado de tu estudio."
        onRetry={() => void query.refetch()}
      />
    )
  } else {
    body = <Studio data={query.data} />
  }

  return (
    <section
      aria-label="Estudio"
      aria-busy={query.isPending || undefined}
      className={cn(PANEL_CLASS, 'space-y-4 p-4 md:p-6')}
    >
      <h2 className="text-lg font-semibold">Estudio</h2>
      {body}
    </section>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true" className={COLUMNS_CLASS}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-48 animate-pulse rounded bg-placeholder/15" />
      ))}
    </div>
  )
}

function Studio({ data: { storage, top, artists } }: { data: DashboardStudio }) {
  const { in_use_bytes, deleted_bytes, failed_bytes } = storage
  const totalArtists =
    artists.active +
    artists.invited +
    artists.invitation_expired +
    artists.not_invited +
    artists.inactive

  if (in_use_bytes + deleted_bytes + failed_bytes + totalArtists === 0) {
    return (
      <div className="space-y-1">
        <p className="text-sm font-semibold">Todavía no hay audio ni artistas.</p>
        <p className="text-[13px] text-muted-foreground">
          Registra un artista y sube una versión para ver aquí cómo está tu estudio.
        </p>
      </div>
    )
  }

  return (
    <>
      <p className="-mt-3 text-xs text-placeholder">
        Cuánto espacio ocupa tu audio y cómo están tus artistas.
      </p>
      <div className={COLUMNS_CLASS}>
        <Storage storage={storage} />
        <TopUsage top={top} hasAudio={in_use_bytes > 0} />
        <Artists artists={artists} total={totalArtists} />
      </div>
    </>
  )
}

function BigFigure({ value, label }: { value: string; label: string }) {
  return (
    <p>
      <span className="text-2xl/7 font-bold tabular-nums">{value}</span>{' '}
      <span className="ml-1 text-[13px] text-placeholder">{label}</span>
    </p>
  )
}

interface FigureRowProps {
  icon: LucideIcon
  iconClass?: string
  // Color de su tramo en la barra, si lo tiene.
  swatch?: string
  label: string
  value: string | number
  className?: string
}

function FigureRow({
  icon: Icon,
  iconClass = 'text-muted-foreground',
  swatch,
  label,
  value,
  className,
}: FigureRowProps) {
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <dt className="flex min-w-0 items-center gap-2">
        {swatch && (
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: swatch }}
          />
        )}
        <Icon aria-hidden="true" className={cn('size-4 shrink-0', iconClass)} />
        {label}
      </dt>
      <dd className="font-semibold whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  )
}

function Storage({ storage }: { storage: DashboardStudio['storage'] }) {
  const { quota_bytes, in_use_bytes, deleted_bytes, failed_bytes } = storage
  const total = in_use_bytes + deleted_bytes
  // Si se pasa de la cuota, la barra se llena y los tramos se reparten el total.
  const scale = Math.max(quota_bytes, total)
  const segments = [
    { color: IN_USE_COLOR, bytes: in_use_bytes },
    { color: DELETED_COLOR, bytes: deleted_bytes },
  ].filter(({ bytes }) => bytes > 0)

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>Espacio usado</h3>
      <BigFigure value={formatBytes(total)} label={quotaText(quota_bytes)} />
      <div
        aria-hidden="true"
        className="flex h-3 gap-0.5 overflow-hidden rounded-[4px] bg-[#2e2e2e]"
      >
        {segments.map(({ color, bytes }) => (
          <div
            key={color}
            data-testid="tramo-espacio"
            className="min-w-0.5"
            style={{ width: `${(bytes / scale) * 100}%`, backgroundColor: color }}
          />
        ))}
      </div>
      <dl className="space-y-3 text-[13px]">
        <FigureRow
          icon={HardDrive}
          swatch={IN_USE_COLOR}
          label="En uso"
          value={formatBytes(in_use_bytes)}
        />
        <FigureRow
          icon={Trash2}
          swatch={DELETED_COLOR}
          label="Borrado, aún ocupa espacio"
          value={formatBytes(deleted_bytes)}
        />
        <FigureRow
          icon={CloudAlert}
          iconClass="text-destructive"
          label="Subidas que fallaron"
          value={`${failed_bytes > 0 ? 'hasta ' : ''}${formatBytes(failed_bytes)}`}
          className={DIVIDER_CLASS}
        />
      </dl>
      <p className="text-xs text-placeholder">
        Es una aproximación con los datos de la aplicación. Las subidas que fallaron no se suman:
        pocas llegan a guardarse.
      </p>
    </div>
  )
}

const VIEWS = [
  ['by_production', 'Por producción'],
  ['by_artist', 'Por artista'],
] as const

const VIEW_TEXTS: Record<UsageView, { caption: string; column: string }> = {
  by_production: { caption: 'Qué ocupa más por producción', column: 'Producción' },
  by_artist: { caption: 'Qué ocupa más por artista', column: 'Artista' },
}

function TopUsage({ top, hasAudio }: { top: DashboardStudio['top']; hasAudio: boolean }) {
  const [view, setView] = useState<UsageView>('by_production')
  const { items, others } = top[view]
  const { caption, column } = VIEW_TEXTS[view]

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>Qué ocupa más</h3>
      {!hasAudio ? (
        <p className="text-sm text-muted-foreground">Todavía no hay audio en uso.</p>
      ) : (
        <>
          <SegmentedControl label="Qué ocupa más" options={VIEWS} value={view} onChange={setView} />
          <table className="w-full text-[13px]">
            <caption className="sr-only">{caption}</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">{column}</th>
                <th scope="col">Espacio</th>
              </tr>
            </thead>
            <tbody>
              {items.map(({ id, name, bytes }) => (
                <tr key={id}>
                  <th scope="row" className="w-full py-1.5 text-left font-normal">
                    <span className="flex items-center gap-2.5">
                      <span className="w-[104px] shrink-0 wrap-anywhere">{name}</span>
                      <span
                        aria-hidden="true"
                        data-testid="barra-ocupa"
                        className="h-2 flex-1 overflow-hidden rounded-[4px] bg-[#2e2e2e]"
                      >
                        {/* Vienen de más a menos: la primera marca el 100 %. */}
                        <span
                          className="block h-full rounded-[4px] bg-primary"
                          style={{ width: `${(bytes / items[0].bytes) * 100}%` }}
                        />
                      </span>
                    </span>
                  </th>
                  <UsageSize bytes={bytes} />
                </tr>
              ))}
              {others.count > 0 && (
                <tr className="border-t border-[#2e2e2e]">
                  <th scope="row" className="py-3 text-left font-normal text-muted-foreground">
                    {othersText(view, others.count)}
                  </th>
                  <UsageSize bytes={others.bytes} />
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

function UsageSize({ bytes }: { bytes: number }) {
  return (
    <td className="pl-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
      {formatBytes(bytes)}
    </td>
  )
}

function Artists({ artists, total }: { artists: DashboardStudio['artists']; total: number }) {
  // La lista trae 5 nombres como mucho: se dice cuántos faltan.
  const unnamed = artists.invitation_expired - artists.not_accepted.length

  return (
    <div className={BLOCK_CLASS}>
      <h3 className={BLOCK_TITLE_CLASS}>Artistas</h3>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no tienes artistas.</p>
      ) : (
        <>
          <BigFigure value={String(total)} label={total === 1 ? 'artista' : 'artistas'} />
          <dl className="space-y-3 text-[13px]">
            <FigureRow
              icon={CircleCheck}
              iconClass="text-success"
              label="Activos"
              value={artists.active}
            />
            <FigureRow icon={Mail} label="Invitados" value={artists.invited} />
            <FigureRow
              icon={MailWarning}
              iconClass="text-warning"
              label="Invitación vencida"
              value={artists.invitation_expired}
            />
            <FigureRow icon={MailPlus} label="Sin invitar" value={artists.not_invited} />
            <FigureRow icon={CircleMinus} label="Inactivos" value={artists.inactive} />
          </dl>
          {artists.not_accepted.length > 0 && (
            <div className={cn(DIVIDER_CLASS, 'space-y-1 text-[13px]')}>
              <p className="text-muted-foreground">No aceptaron la invitación</p>
              <ul className="space-y-1">
                {artists.not_accepted.map(({ id, name }) => (
                  <li key={id} className="font-semibold wrap-anywhere">
                    {name}
                  </li>
                ))}
                {unnamed > 0 && <li className="text-muted-foreground">{`y ${unnamed} más`}</li>}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  )
}
