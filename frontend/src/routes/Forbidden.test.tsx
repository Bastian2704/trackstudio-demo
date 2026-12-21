import { useAuth0 } from '@auth0/auth0-react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Forbidden from '@/routes/Forbidden'
import { contextoAuth0 } from '@/test/auth0'

/*
 * TS-97 — spec frontend TS-97 §4 test 2.
 *
 * Una cuenta sin rol termina siempre en /403: «Volver al inicio» la devuelve
 * aquí, así que la pantalla tiene que ofrecer cerrar la sesión de Auth0.
 */
vi.mock('@auth0/auth0-react', () => ({ useAuth0: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Forbidden', () => {
  it('ofrece cerrar sesión y conserva «Volver al inicio»', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)
    vi.mocked(useAuth0).mockReturnValue(contextoAuth0({ logout }))

    render(
      <MemoryRouter>
        <Forbidden />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Volver al inicio' }).getAttribute('href')).toBe('/')

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(logout).toHaveBeenCalledWith({ logoutParams: { returnTo: window.location.origin } })
  })
})
