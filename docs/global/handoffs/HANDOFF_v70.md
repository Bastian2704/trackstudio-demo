# Handoff v70 — Track Studio

**Fecha:** 2026-12-09 · **Sprint:** 6 · **Capa(s):** frontend y docs
**Foco de la sesión:** `TS-102` (asistencia del artista a las sesiones): spec frontend, rojo, Green, review y C3.

> **Consolidación pendiente:** con este, hay trece sueltos (v58–v70). v70 es múltiplo de 10: toca crear `HANDOFF_v61-v70_consolidado.md` y archivar los originales según `PLANTILLA-HANDOFF.md` §9. v58–v60 siguen la nota de v60.

## 1. Resumen ejecutivo

`TS-102` está completa en código en la rama `feature/TS-102-asistencia-artista`: backend (v69) y frontend, cada uno con su spec, rojo, Green, review y C3. Frontend: 831 tests en verde; Prettier, ESLint (0 errores, las 4 advertencias de `TS-58`) y build limpios. Faltan la revisión visual del equipo a 390, 768 y 1280 px y el PR a `develop`.

## 2. Qué se hizo

Spec: `docs/specs/frontend/TS-102.md` (aprobada e implementada). Jira `TS-102`: casillas marcadas hasta «Review frontend con C3»; queda «Integración y cierre».

| Paso | Resultado |
| --- | --- |
| Spec frontend | Aprobada por el equipo, decisiones 1 a 6 tal como estaban |
| Rojo | 20 failed de 831, todos por la causa prevista; #5 (casos «no»), #9 y #11 nacen en verde como guardas |
| Green | Lo escribió el agente a petición del equipo, sin anotarlo como excepción: `respondAttendance` y `SessionAttendance` (`sessionApi.ts`), `isAbsent` (`calendar.ts`), marca e icono en tarjetas y leyenda (`CalendarViews.tsx`), fila del productor y «¿Podrás asistir?» (`SessionCalendarPage.tsx`) |
| C3 | 28 mutaciones, todas en rojo |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** se aprueba la spec frontend con las decisiones 1 a 6: sin marco de Figma; dos botones con `aria-pressed` que guardan al pulsarlos; el panel sigue abierto tras responder; la fila del productor solo en confirmadas; solo se marca «No podrá asistir»; la marca va en `data-asistencia` y entra en la leyenda.
2. **Del equipo:** el agente escribe el Green del frontend, con comentarios mínimos y sin citar specs ni decisiones.

## 4. Trampas y hallazgos

1. **Una mutación mal planteada parece un hueco.** «Cerrar el panel tras responder» sobrevivió la primera vez porque solo cambiaba la rama de otra sesión, que ningún test recorre. Con la rama de la misma sesión cae el #2. Antes de dar un hueco por bueno, comprobar que la mutación pasa por el camino que el test ejercita.
2. **`tsc -b` falla en la fase roja** si los dobles usan un campo que el tipo aún no tiene. Vitest no comprueba tipos y los tests corren; se arregla en el primer paso del Green.
3. **El helper `leyenda()`** de los dos archivos de test mira ahora `data-estado` o `data-asistencia`: la entrada «No podrá asistir» no es un estado.
4. **`graphify` sigue sin estar en el `PATH`.**

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| La spec backend decía «Contraparte: (pendiente)» | `backend/TS-102.md` | Corregido |
| Los de v68 §5 | — | Sin cambios |

## 6. Bloqueos y pendientes

- **Revisión visual de `TS-102` (equipo):** a 390, 768 y 1280 px, los dos botones de «¿Podrás asistir?» con el texto entero, el icono en las tarjetas compactas, la leyenda sin scroll horizontal y el foco del teclado en los botones.
- **Jira:** `TS-94` sigue en «Pendiente de Verificación».
- Siguen los pendientes de v63 §6 a v69 §6. ABIERTOS del ADR: 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos

1. Revisión visual del equipo y PR de `feature/TS-102-asistencia-artista` a `develop` (CI en verde y 1 review). En staging, comprobar tras el despliegue que las sesiones que creó el artista quedan en `asistira`.
2. Tras el merge, `TS-102` a «Listo».
3. Consolidar v61–v70 y archivar los originales (§9 de la plantilla).

## 8. Cómo retomar el entorno

Igual que en v61 §8. Frontend: `cd frontend && npm ci && npm test`. Backend: `cd backend && ./vendor/bin/sail up -d && ./vendor/bin/sail artisan migrate`.
