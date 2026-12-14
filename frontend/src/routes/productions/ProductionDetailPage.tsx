import { useQuery } from '@tanstack/react-query'
import type { AxiosError } from 'axios'
import { ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import ErrorAlert from '@/components/ErrorAlert'
import type { ApiErrorBody } from '@/lib/api'
import { cn } from '@/lib/utils'
import { PANEL_CLASS, TITLE_CLASS } from '@/routes/artists/artistStyles'
import SongList from '@/routes/songs/SongList'
import { fetchSongs } from '@/routes/songs/songApi'
import { fetchProduction } from './productionApi'
import { FORMAT_LABELS, type Production } from './productionSchema'

export default function ProductionDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery<Production, AxiosError<ApiErrorBody>>({
    queryKey: ['productions', id],
    queryFn: () => fetchProduction(id),
  })
  // Misma clave que SongList: comparten la respuesta y sale una sola petición.
  const songsQuery = useQuery({
    queryKey: ['songs', 'list', id, 1],
    queryFn: () => fetchSongs(id, 1),
    enabled: query.isSuccess,
  })

  let body
  if (query.isPending) {
    body = <p className="text-sm text-muted-foreground">Cargando producción…</p>
  } else if (query.isError) {
    const code = query.error.response?.data?.code
    if (code === 'FORBIDDEN') body = null
    else if (code === 'RESOURCE_NOT_FOUND')
      body = <h1 className={TITLE_CLASS}>Producción no encontrada</h1>
    else body = <ErrorAlert>No se pudo cargar la producción.</ErrorAlert>
  } else {
    const total = songsQuery.data?.meta.total
    const label = FORMAT_LABELS[query.data.format]
    body = (
      <>
        <header className={cn(PANEL_CLASS, 'p-6 md:p-8')}>
          <p className="mb-2 text-xs font-semibold tracking-[1.2px] text-muted-foreground uppercase">
            {total === undefined
              ? label
              : `${label} · ${total} ${total === 1 ? 'canción' : 'canciones'}`}
          </p>
          <h1 className={cn(TITLE_CLASS, 'md:text-5xl/[1.1]')}>{query.data.name}</h1>
        </header>
        <SongList productionId={id} readOnly />
      </>
    )
  }

  return (
    <main className="space-y-8">
      <nav aria-label="Migas de pan">
        <ol className="flex items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link to="/producciones" className="underline-offset-4 hover:underline">
              Producciones
            </Link>
          </li>
          {query.isSuccess && (
            <li className="flex min-w-0 items-center gap-2">
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
              <span aria-current="page" className="truncate font-semibold text-foreground">
                {query.data.name}
              </span>
            </li>
          )}
        </ol>
      </nav>
      {body}
    </main>
  )
}
