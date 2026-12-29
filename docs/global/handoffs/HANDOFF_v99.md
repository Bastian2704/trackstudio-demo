# Handoff v99 — Track Studio

**Fecha:** 2026-12-29 · **Sprint:** 7 · **Capa(s):** backend / frontend
**Foco de la sesión:** `TS-120` (ajustes del dashboard): specs, tests, código y review

## 1. Resumen ejecutivo

Los cinco criterios de `TS-120` están implementados en `feature/TS-120-dashboard-ajustes`. Backend: 1612 tests en verde y 3 omitidos, con Pint y Larastan limpios. Frontend: 1163 en verde, con formato, tipos, lint y build correctos. Los marcos de Figma están al día. Faltan el PR a `develop` y la comprobación con sesión real.

## 2. Qué se hizo

- **«Entregadas a tiempo»** solo cuenta las producciones cuya fecha ya llegó, en el KPI, el detalle y la tendencia.
- **KPIs y Entregas** se piden siempre al volver y conservan sus datos si falla una actualización. El modal ⓘ de los KPIs, igual en cada apertura.
- **«Vencen esta semana»** es ahora «Vencen en 3 a 7 días», y **«Para hoy»** va justo después del resumen.
- **Accesibilidad:** «Reintentar» y la flecha de las canciones miden 44 px, y el anillo de foco de las filas de «Entregas» va por fuera del texto.
- **Figma:** etiqueta nueva en el componente del contador, «Para hoy» encima de «Entregas» en los marcos 51, 52, 56, 57, 63 y 64, la nota del 51 y el botón del 43.
- **Specs enmendadas:** `TS-105` (las dos capas), `TS-106`, `TS-107` y `TS-109` (frontend), y el diseño de `TS-101`.
- **C3:** 14 mutaciones, todas detectadas. **Capturas** a 390, 768 y 1280 px con respuestas simuladas.
- **Jira:** solo se ha leído.

## 3. Decisiones tomadas en esta sesión

Aprobadas por el equipo el 2026-12-29:

- Una producción que vence hoy cuenta si ya está terminada; si no, espera a mañana.
- El detalle del modal sigue las mismas reglas de caché y de error que los KPIs.
- «Qué mide» de «Entregadas a tiempo» dice «…y cuya fecha ya llegó».
- Los dos botones de menos de 44 px y el foco de «Entregas» entran en `TS-120`.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **`isSuccess` es falso cuando falla una actualización, aunque queden datos.** `DashboardPage` perdía la línea del periodo y el pie. Hay que mirar `data`.
- **jsdom no mide tamaños ni pinta el foco.** Los tres ajustes de accesibilidad se midieron en el navegador antes y después, y no tienen test automático. Chrome sin ventana solo pinta `:focus-visible` con `Emulation.setFocusEmulationEnabled`.

## 5. Drift detectado

- `HANDOFF_v98` §6 dice que `TS-120` recoge dos botones de menos de 44 px. El ticket todavía no los menciona: falta añadir el criterio en Jira.
- Sigue sin corregir lo de `HANDOFF_v96` §5.

## 6. Bloqueos y pendientes

- **Equipo:** añadir a `TS-120` en Jira el criterio de accesibilidad (44 px y foco).
- **Sin tarea:** «Reintentar» sigue en 32 px fuera del dashboard (comentarios, notificaciones, comparación e invitación).
- **Equipo:** comprobar `TS-106` a `TS-109` y `TS-120` con sesión real y en un teléfono, y renovar los datos de demostración (`HANDOFF_v95` §8).

## 7. Próximos pasos

1. PR de `TS-120` a `develop`.
2. Actualizar la checklist y el estado en Jira, con aprobación del equipo.
3. Lo que queda para el R3 (`TS-110`), en `docs/backlog/roadmap-cierre.md`.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios. Los contenedores de Sail quedaron levantados.
