import { useAuth0 } from '@auth0/auth0-react'
import { AudioWaveform, CalendarClock, Disc3, LayoutDashboard, Menu, Users } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import LogoutButton from '@/components/LogoutButton'
import NotificationBell from '@/components/notifications/NotificationBell'
import { useRoles } from '@/hooks/useRole'
import { cn } from '@/lib/utils'

const NAV_ID = 'nav-principal'
const foco = 'focus-visible:outline-2 focus-visible:outline-ring'
const PRODUCCIONES = { to: '/producciones', label: 'Producciones', Icon: Disc3 }
const SESIONES = { to: '/sesiones', label: 'Sesiones', Icon: CalendarClock }
const ENLACES_PRODUCTOR = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/artistas', label: 'Artistas', Icon: Users },
  PRODUCCIONES,
  SESIONES,
]
const ENLACES_ARTISTA = [PRODUCCIONES, SESIONES]

export default function AppShell() {
  const { user } = useAuth0()
  const roles = useRoles()
  const esProductor = roles.includes('productor')
  const enlaces = esProductor ? ENLACES_PRODUCTOR : roles.includes('artista') ? ENLACES_ARTISTA : []
  const nombre = user?.name ?? user?.email
  const [abierto, setAbierto] = useState(false)

  return (
    <div className="flex min-h-screen">
      {/* El panel del menú tapa las barras fijas de las páginas, como la del reproductor. */}
      <aside
        className={cn(
          abierto ? 'flex' : 'hidden',
          'fixed inset-x-0 top-16 bottom-0 z-20 flex-col gap-2 border-r border-sidebar-border bg-sidebar px-4 py-6',
          'lg:static lg:flex lg:w-64 lg:shrink-0',
        )}
      >
        <div className="hidden items-center gap-2 px-2 pb-6 lg:flex">
          <AudioWaveform className="size-6 text-sidebar-primary" />
          <div>
            <p className="text-2xl leading-6 font-bold text-sidebar-primary">Track Studio</p>
            <p className="text-xs font-semibold tracking-[0.6px] text-muted-foreground">
              {esProductor ? 'Pro Audio Suite' : 'Studio Mode'}
            </p>
          </div>
        </div>

        {enlaces.length > 0 && (
          <nav id={NAV_ID} aria-label="Principal" className="flex flex-col gap-1">
            {enlaces.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setAbierto(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-4 rounded px-4 py-2 text-xs font-semibold tracking-[0.6px] text-sidebar-foreground hover:bg-sidebar-accent',
                    foco,
                    isActive &&
                      'border-r-2 border-sidebar-primary bg-sidebar-accent text-sidebar-primary',
                  )
                }
              >
                <Icon className="size-5" />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Fijo arriba; el panel del menú se abre justo debajo (top-16). */}
        <header className="flex h-16 items-center gap-3 border-b border-sidebar-border px-4 max-lg:sticky max-lg:top-0 max-lg:z-20 max-lg:bg-background lg:justify-end lg:gap-6 lg:border-b-0 lg:px-8">
          <div className="flex items-center gap-2 lg:hidden">
            <AudioWaveform className="size-5 text-sidebar-primary" />
            <span className="text-lg font-bold whitespace-nowrap text-sidebar-primary">
              Track Studio
            </span>
          </div>
          <span className="ml-auto hidden text-sm text-muted-foreground lg:ml-0 lg:inline">
            Bienvenido, {nombre}
          </span>
          {/* Abrir la campana cierra el menú; abrir el menú la cierra porque cuenta como clic fuera. */}
          {enlaces.length > 0 && <NotificationBell onOpen={() => setAbierto(false)} />}
          <LogoutButton />
          {enlaces.length > 0 && (
            <button
              type="button"
              aria-label="Abrir menú"
              aria-expanded={abierto}
              aria-controls={NAV_ID}
              onClick={() => setAbierto((a) => !a)}
              className={cn('rounded p-1 text-muted-foreground lg:hidden', foco)}
            >
              <Menu className="size-6" />
            </button>
          )}
        </header>

        <div className="px-4 pt-4 pb-8 md:px-8 md:pt-8">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
