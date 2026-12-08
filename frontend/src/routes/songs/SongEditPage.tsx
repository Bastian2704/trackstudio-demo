import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AxiosError } from 'axios'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

import { noticeFrom } from '@/lib/notice'
import type { ApiErrorBody } from '@/lib/api'
import VersionUpload from '@/routes/versions/VersionUpload'
import VersionHistory from '@/routes/versions/VersionHistory'
import { fetchVersions } from '@/routes/versions/versionApi'
import SongForm from './SongForm'
import { deleteSong, fetchSong, updateSong } from './songApi'
import { SONG_DELETE_DESCRIPTION, type Song, type SongInput } from './songSchema'
import ErrorAlert from '@/components/ErrorAlert'

import { ChevronLeft, Trash2, Upload, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BACK_LINK_CLASS, PANEL_CLASS, TITLE_CLASS } from '../artists/artistStyles'

const HEADER_ACTION = 'gap-2 px-6 text-xs font-bold tracking-[0.6px]'

export default function SongEditPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState(() => noticeFrom(location.state))
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)

  const query = useQuery<Song, AxiosError<ApiErrorBody>>({
    queryKey: ['songs', id],
    queryFn: () => fetchSong(id),
  })

  const versionsQuery = useQuery({
    queryKey: ['versions', 'list', id, 1],
    queryFn: () => fetchVersions(id, 1),
    enabled: query.isSuccess,
  })

  const updateMutation = useMutation({
    mutationFn: (input: SongInput) => updateSong(id, input),
    onSuccess: (song) => {
      queryClient.setQueryData(['songs', id], song)
      setNotice('Cambios guardados.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (_productionId: string) => deleteSong(id),
    onSuccess: (_data, productionId) => {
      void queryClient.invalidateQueries({ queryKey: ['songs', 'list', productionId] })
      void navigate(`/producciones/${productionId}/editar`, {
        state: { notice: 'Canción eliminada.' },
      })
    },
    onError: () => setConfirmOpen(false),
  })

  if (query.isError) {
    const notFound = query.error.response?.data?.code === 'RESOURCE_NOT_FOUND'
    return (
      <main className="space-y-8">
        <h1 className={TITLE_CLASS}>{notFound ? 'Canción no encontrada' : 'Editar canción'}</h1>
        {!notFound && <ErrorAlert>No se pudo cargar la canción.</ErrorAlert>}
      </main>
    )
  }

  return (
    <main className="space-y-8">
      <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="space-y-3">
          {query.isSuccess && (
            <Link
              to={`/producciones/${query.data.production_id}/editar`}
              className={BACK_LINK_CLASS}
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
              Volver a la producción
            </Link>
          )}
          <h1 className={TITLE_CLASS}>Editar canción</h1>
        </div>

        {query.isSuccess && (
          <div className="flex gap-2 max-md:flex-col">
            <Button className={HEADER_ACTION} onClick={() => setUploadOpen(true)}>
              <Upload aria-hidden="true" />
              Subir nueva versión
            </Button>
            <AlertDialog
              open={confirmOpen}
              onOpenChange={(open) => {
                if (!deleteMutation.isPending) setConfirmOpen(open)
              }}
            >
              <AlertDialogTrigger
                render={
                  <Button variant="outline" className={cn(HEADER_ACTION, 'text-destructive')} />
                }
              >
                <Trash2 aria-hidden="true" />
                Eliminar canción
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar canción?</AlertDialogTitle>
                  <AlertDialogDescription>{SONG_DELETE_DESCRIPTION}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleteMutation.isPending}>
                    Cancelar
                  </AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(query.data.production_id)}
                  >
                    Eliminar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {deleteMutation.isError && (
        <ErrorAlert>No se pudo eliminar la canción. Inténtalo de nuevo.</ErrorAlert>
      )}

      {query.isPending ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start">
          <section className={cn(PANEL_CLASS, 'p-6')}>
            <SongForm
              withStatus
              values={{ name: query.data.name, status: query.data.status }}
              submitLabel="Guardar cambios"
              onSubmit={(input) => updateMutation.mutateAsync(input)}
            />
          </section>
          <VersionHistory songId={id} />
        </div>
      )}

      {query.isSuccess && (
        <Dialog
          open={uploadOpen}
          onOpenChange={(open) => {
            // Cerrar a mitad de subida desmontaría el formulario y perdería la subida.
            if (!uploading) setUploadOpen(open)
          }}
        >
          <DialogContent
            aria-label="Subir versión"
            className="max-h-[90vh] max-w-xl gap-0 overflow-y-auto p-0"
          >
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar"
              className="absolute top-3 right-3 size-10"
              disabled={uploading}
              onClick={() => setUploadOpen(false)}
            >
              <X aria-hidden="true" />
            </Button>
            <VersionUpload
              songId={id}
              requiresReason={(versionsQuery.data?.meta.total ?? 0) > 0}
              onBusyChange={setUploading}
            />
          </DialogContent>
        </Dialog>
      )}
    </main>
  )
}
