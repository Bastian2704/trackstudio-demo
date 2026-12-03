import { useAuth0 } from '@auth0/auth0-react'
import { api, attachAuthInterceptor, attachErrorInterceptor } from '@/lib/api'
import { useEffect, useEffectEvent } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import AppShell from './components/AppShell'
import AuthCard from './components/AuthCard.tsx'
import LoginButton from './components/LoginButton.tsx'
import RequireAuth from './routes/RequireAuth'
import RequireRole from './routes/RequireRole'
import Home from './routes/Home'
import Forbidden from './routes/Forbidden'
import MePage from './routes/Me.tsx'
import ProducerOnly from './routes/ProducerOnly.tsx'
import ArtistCreatePage from './routes/artists/ArtistCreatePage.tsx'
import DashboardPage from './routes/dashboard/DashboardPage.tsx'
import ArtistEditPage from './routes/artists/ArtistEditPage.tsx'
import ArtistListPage from './routes/artists/ArtistListPage.tsx'
import ProductionCreatePage from './routes/productions/ProductionCreatePage.tsx'
import ProductionDetailPage from './routes/productions/ProductionDetailPage.tsx'
import ProductionEditPage from './routes/productions/ProductionEditPage.tsx'
import ProductionListPage from './routes/productions/ProductionListPage.tsx'
import SongDetailPage from './routes/songs/SongDetailPage.tsx'
import VersionComparePage from './routes/versions/VersionComparePage.tsx'
import SongCreatePage from './routes/songs/SongCreatePage.tsx'
import SongEditPage from './routes/songs/SongEditPage.tsx'
import InvitationPage from './routes/invitations/InvitationPage.tsx'
import SessionCalendarPage from './routes/sessions/SessionCalendarPage.tsx'

function App() {
  const { isLoading, error, getAccessTokenSilently, loginWithRedirect } = useAuth0()
  const navigate = useNavigate()
  // navigate cambia en cada navegación: si fuera dependencia del efecto, los interceptores se
  // quitarían y volverían a poner, y las peticiones de la página nueva saldrían sin token.
  const onForbidden = useEffectEvent(() => {
    void navigate('/403', { replace: true })
  })

  useEffect(() => {
    const authId = attachAuthInterceptor(getAccessTokenSilently)
    const errorId = attachErrorInterceptor({
      onUnauthenticated: () => void loginWithRedirect(),
      onForbidden: () => onForbidden(),
    })

    return () => {
      api.interceptors.request.eject(authId)
      api.interceptors.response.eject(errorId)
    }
  }, [getAccessTokenSilently, loginWithRedirect])

  if (isLoading) {
    return <div className="grid min-h-dvh place-items-center text-muted-foreground">Cargando…</div>
  }

  if (error) {
    return (
      <AuthCard
        title="¡Algo salió mal!"
        subtitle={
          <>
            <p>No se pudo completar el inicio de sesión.</p>
            <p className="mt-1 text-xs text-placeholder">{`Detalle: ${error.message}`}</p>
          </>
        }
      >
        <LoginButton>Reintentar inicio de sesión</LoginButton>
      </AuthCard>
    )
  }
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/403" element={<Forbidden />} />
      <Route path="/invitacion/:token" element={<InvitationPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route element={<RequireRole allowed={['productor', 'artista']} />}>
            <Route path="/me" element={<MePage />} />
            <Route path="/producciones" element={<ProductionListPage />} />
            <Route path="/producciones/:id" element={<ProductionDetailPage />} />
            <Route path="/canciones/:id" element={<SongDetailPage />} />
            <Route path="/canciones/:id/comparar" element={<VersionComparePage />} />
          </Route>
          <Route element={<RequireRole allowed={['productor']} />}>
            <Route path="/productor" element={<ProducerOnly />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/sesiones" element={<SessionCalendarPage />} />
            <Route path="/artistas" element={<ArtistListPage />}>
              <Route path="nuevo" element={<ArtistCreatePage />} />
            </Route>
            <Route path="/artistas/:id/editar" element={<ArtistEditPage />} />
            <Route path="/producciones/nueva" element={<ProductionCreatePage />} />
            <Route path="/producciones/:id/editar" element={<ProductionEditPage />} />
            <Route
              path="/producciones/:productionId/canciones/nueva"
              element={<SongCreatePage />}
            />
            <Route path="/canciones/:id/editar" element={<SongEditPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
