import type { ProductionListItem } from '@/routes/productions/productionSchema'
import type { StudioSession } from '@/routes/sessions/sessionApi'

/*
 * TS-33 (HU-22) — dobles de sesiones de estudio (spec frontend HU-22 §4).
 *
 * `sesion(n)` es el `StudioSessionResource` de una `confirmada` (backend HU-22
 * §3.10 y §3.13), registrada por el productor, del jueves 10 de diciembre de
 * 2026 de 14:00 a 16:00 en UTC-5, sin respuesta del artista (backend TS-102
 * §3.5). El id se deriva de `n`, así cada test puede
 * reconstruir la URL sin guardar el objeto.
 */
export function idDeSesion(n: number) {
  return `9d3f0000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

/** Producciones del selector (listado de HU-21 §3.2, con el artista). */
export const RAICES: ProductionListItem = {
  id: '9d3c6a52-1f2b-4c3d-8e4f-5a6b7c8d9e0f',
  artist_id: '9d3b1a40-2e3f-4a5b-8c6d-7e8f9a0b1c2d',
  name: 'Álbum Raíces',
  format: 'album',
  due_date: null,
  created_at: '2026-10-08T14:03:11+00:00',
  updated_at: '2026-10-08T14:03:11+00:00',
  artist: { id: '9d3b1a40-2e3f-4a5b-8c6d-7e8f9a0b1c2d', name: 'Luna Rivera' },
}

export const MAREAS: ProductionListItem = {
  id: '9d3c6a52-1f2b-4c3d-8e4f-000000000002',
  artist_id: '9d3b1a40-2e3f-4a5b-8c6d-000000000002',
  name: 'EP Mareas',
  format: 'ep',
  due_date: null,
  created_at: '2026-10-09T14:03:11+00:00',
  updated_at: '2026-10-09T14:03:11+00:00',
  artist: { id: '9d3b1a40-2e3f-4a5b-8c6d-000000000002', name: 'Sol Vega' },
}

/** Los campos de una sesión que dependen de su producción. */
export function deProduccion(produccion: ProductionListItem) {
  return {
    production_id: produccion.id,
    production: { id: produccion.id, name: produccion.name, artist: produccion.artist },
  }
}

export function sesion(n: number, cambios: Partial<StudioSession> = {}): StudioSession {
  return {
    id: idDeSesion(n),
    ...deProduccion(RAICES),
    starts_at: '2026-12-10T19:00:00+00:00',
    ends_at: '2026-12-10T21:00:00+00:00',
    status: 'confirmada',
    notes: 'Tomas de voz del segundo sencillo.',
    created_by: '9d3a0000-0000-4000-8000-000000000001',
    creator: { role: 'productor', name: null },
    cancelled_at: null,
    rejected_at: null,
    rejection_reason: null,
    artist_attendance: 'sin_responder',
    created_at: '2026-12-02T15:00:00+00:00',
    updated_at: '2026-12-02T15:00:00+00:00',
    ...cambios,
  }
}

/** Un bloque `busy` (backend HU-23 §3.3): solo el horario de una confirmada ajena. */
export interface Ocupado {
  starts_at: string
  ends_at: string
}

export function ocupado(inicio: string, fin: string): Ocupado {
  return { starts_at: inicio, ends_at: fin }
}

/**
 * 200 de GET /api/v1/studio-sessions: colección sin paginar (backend HU-22
 * §3.5) con la clave `busy` de HU-23 §3.3, vacía para el productor.
 */
export function respuestaDeCalendario(sesiones: StudioSession[], busy: Ocupado[] = []) {
  return { status: 200, data: { data: sesiones, busy } }
}
