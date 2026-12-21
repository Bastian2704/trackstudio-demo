import { useAuth0 } from '@auth0/auth0-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AxiosError } from 'axios'
import { ArrowRight } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'

import AuthCard from '@/components/AuthCard'
import LogoutButton from '@/components/LogoutButton'
import { Button, buttonVariants } from '@/components/ui/button'
import { useRoles } from '@/hooks/useRole'
import type { ApiErrorBody } from '@/lib/api'
import { acceptInvitation } from '@/routes/access/accessApi'
import type { Artist } from '@/routes/artists/artistSchema'

const FOOTER = 'Acceso exclusivo para miembros autorizados.'
// Marcador fijo para la Action de Auth0 (spec TS-97 §3.1): el token nunca viaja a /authorize.
const INVITATION_PARAM = { ts_invitation: '1' }

export default function InvitationPage() {
  const { token = '' } = useParams()
  const { isAuthenticated, loginWithRedirect } = useAuth0()
  const queryClient = useQueryClient()
  const returnTo = `/invitacion/${token}`
  // Sin rol, el accept daría 403: antes hay que pasar por Auth0 con el marcador (spec TS-97 §3.4).
  const roles = useRoles()
  const canAccept = isAuthenticated && roles.length > 0

  const mutation = useMutation<Artist, AxiosError<ApiErrorBody>>({
    mutationFn: () => acceptInvitation(token),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })
  const { mutate } = mutation

  // StrictMode monta, desmonta y vuelve a montar: el primer temporizador se cancela y solo sale un POST.
  // Un useRef no sirve la mutación lanzada antes del desmontaje simulado pierde a su observador.
  useEffect(() => {
    if (!canAccept) return
    const id = setTimeout(() => mutate())
    return () => clearTimeout(id)
  }, [canAccept, mutate])
  if (!isAuthenticated) {
    return (
      <AuthCard
        title="Te invitaron a Track Studio"
        subtitle="Crea tu cuenta o inicia sesión para ver la producción que compartieron contigo."
        footer={FOOTER}
      >
        <Button
          size="cta"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: { screen_hint: 'signup', ...INVITATION_PARAM },
              appState: { returnTo },
            })
          }
        >
          Crear cuenta
          <ArrowRight aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: INVITATION_PARAM,
              appState: { returnTo },
            })
          }
        >
          Ya tengo cuenta
        </Button>
      </AuthCard>
    )
  }

  if (!canAccept) {
    return (
      <AuthCard
        title="Activa tu acceso"
        subtitle="Tu cuenta todavía no tiene acceso de artista. Continúa para activarlo con esta invitación."
        footer={FOOTER}
      >
        <Button
          size="cta"
          onClick={() =>
            void loginWithRedirect({
              authorizationParams: INVITATION_PARAM,
              appState: { returnTo },
            })
          }
        >
          Continuar
          <ArrowRight aria-hidden="true" />
        </Button>
        <LogoutButton />
      </AuthCard>
    )
  }

  if (mutation.isSuccess) {
    return (
      <AuthCard title="Invitación aceptada" subtitle="Tu cuenta ya está vinculada." footer={FOOTER}>
        <Link to="/producciones" className={buttonVariants({ size: 'cta' })}>
          Ver mis producciones
          <ArrowRight aria-hidden="true" />
        </Link>
      </AuthCard>
    )
  }

  if (mutation.isError) {
    const body = mutation.error.response?.data
    const homeLink = (
      <Link to="/" className={buttonVariants({ variant: 'outline', size: 'cta' })}>
        Ir al inicio
      </Link>
    )

    if (body?.code === 'RESOURCE_NOT_FOUND') {
      return (
        <AuthCard
          title="Invitación no válida"
          subtitle="El enlace no es válido o ya caducó. Pide al productor que te envíe una nueva invitación."
          footer={FOOTER}
        >
          {homeLink}
        </AuthCard>
      )
    }

    if (body?.code === 'VALIDATION_ERROR') {
      return (
        <AuthCard
          title="No se pudo aceptar"
          subtitle={body.errors?.token?.[0] ?? 'Inténtalo de nuevo más tarde.'}
          footer={FOOTER}
        >
          {homeLink}
        </AuthCard>
      )
    }

    return (
      <AuthCard title="No se pudo aceptar" subtitle="Inténtalo de nuevo más tarde." footer={FOOTER}>
        <Button size="cta" onClick={() => mutate()}>
          Reintentar
        </Button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Aceptando invitación" subtitle="Estamos vinculando tu cuenta." footer={FOOTER}>
      <p className="text-center text-sm text-muted-foreground">Un momento…</p>
    </AuthCard>
  )
}
