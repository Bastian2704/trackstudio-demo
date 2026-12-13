import { useSyncExternalStore } from 'react'

const PHONE_QUERY = '(max-width: 767.98px)'

// Sin matchMedia (jsdom) no hay pantalla que consultar: se pinta la versión de escritorio.
const phoneQuery = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null

function subscribe(onChange: () => void) {
  const query = phoneQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

const isPhone = () => phoneQuery()?.matches ?? false

/** Por debajo de `md`; cambia al girar el teléfono o al redimensionar la ventana. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false)
}
