# Handoff v94 — Track Studio

**Fecha:** 2026-12-22 · **Sprint:** 7 · **Capa(s):** backend / frontend / global
**Foco de la sesión:** `TS-107`: los tres comentarios del code review del PR #102

## 1. Resumen ejecutivo

Los tres comentarios del code review están resueltos y subidos a `feature/TS-107-dashboard-hoy-sesiones`. Backend: 1526 tests en verde y 3 omitidos. Frontend: 1086 en verde. El PR #102 sigue abierto, con `lint`, `build`, `static-analysis` y `test` en verde, y espera la aprobación del equipo. No se ha comprobado en el navegador.

## 2. Qué se hizo

- **Invitación vencida:** `invitation_expired` lleva la producción desde la que se renueva, y la fila enlaza a `/producciones/{id}/editar`. No sale si el acceso se revocó o la producción se borró.
- **Fallo al actualizar:** «Para hoy» y «Sesiones» conservan los datos ya cargados (`isLoadingError` en vez de `isError`).
- **`DemoSeeder`:** «Marco Ríos» tiene acceso a una producción nueva, «Primera toma», sin fecha ni canciones.
- **C3:** cuatro mutaciones de la consulta de invitaciones; mueren todas. Los tests de frontend se vieron en rojo antes del cambio.
- **Docs:** enmendadas las specs de `TS-107` (las dos capas) y `TS-106` (backend), y el diseño de `TS-101` §6.5.

## 3. Decisiones tomadas en esta sesión

Aprobadas por el equipo, en §7 de las specs de `TS-107`:

- **Con varios accesos vigentes se enlaza el más reciente.** Hay un solo aviso por artista.
- **La fila dice la producción en el detalle y su acción es «Abrir»**, como las demás que llevan a esa página.
- **«Primera toma» se añade a los datos de demostración.** Sale en «Entregas» entre las producciones sin fecha.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **Una invitación no se renueva desde `/artistas`.** Solo desde la producción: revocar el acceso y volver a darlo. La spec enlazaba a `/artistas` y los tests lo daban por bueno.
- **Un artista `invitado` sin acceso ya no da aviso.** Quien prepare datos de prueba necesita también la fila de `production_access`.
- **En TanStack Query, `isError` también es verdadero cuando falla una actualización y hay datos en la caché.** `isLoadingError` solo lo es sin datos.

## 5. Drift detectado

- `HANDOFF_v90.md` sigue suelto en `docs/global/handoffs/` aunque existe `HANDOFF_v81-v90_consolidado.md`. Según `PLANTILLA-HANDOFF.md` §9 va al repo de documentación.
- Siguen pendientes los de `HANDOFF_v93` §5.

## 6. Bloqueos y pendientes

- **Equipo:** aprobar y fusionar el PR #102.
- **Equipo:** comprobar `TS-106` y `TS-107` en staging, con sesión real de productor y de artista, y en un teléfono.
- **Equipo:** si staging ya tiene los datos del `DemoSeeder`, vaciarlos y volver a ejecutarlo. Con los anteriores, el aviso de «Marco Ríos» no sale.
- **Sin tarea:** `KpiSection`, `DeliveriesSection`, `IndicatorDialog` y `DashboardPage` siguen con `isError`, así que un fallo al actualizar también esconde sus datos. Se nota menos porque su caché dura 30 s.
- **Sin tarea:** el foco de teclado de las filas de «Entregas» (`HANDOFF_v93` §6).

## 7. Próximos pasos

1. **Equipo:** fusionar el PR #102 a `develop` (`ts-dash3.10`).
2. **`TS-108`**, la siguiente del dashboard (`docs/backlog/roadmap-cierre.md`, fase 1c). Primero, sus marcos en Figma y la spec backend.
3. En paralelo, la fase 1 de seguridad del mismo documento.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios respecto a `HANDOFF_v91` §8.
