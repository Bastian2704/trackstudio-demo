# Handoff v93 — Track Studio

**Fecha:** 2026-12-22 · **Sprint:** 7 · **Capa(s):** frontend / backend / global
**Foco de la sesión:** `TS-107` («Para hoy» y «Sesiones»): frontend completo, arreglo del `DemoSeeder` y texto del PR

## 1. Resumen ejecutivo

`TS-107` está implementada y revisada con C3 en las dos capas, en la rama `feature/TS-107-dashboard-hoy-sesiones`. Backend: 1523 tests en verde y 3 omitidos. Frontend: 1084 en verde. Falta abrir el PR a `develop` (`ts-dash3.10`) y comprobar la historia en staging.

## 2. Qué se hizo

- **`ts-dash3.06` y `.07`:** `docs/specs/frontend/TS-107.md`, aprobada con sus ocho propuestas, y tests en rojo.
- **`ts-dash3.08` (Green):** `TodaySection`, `SessionsSection`, `PendingRow`, `AttendanceBadge` y `todayTexts.ts`. El pie cuenta también las sesiones.
- **`ts-dash3.09` (review con C3):** 86 mutaciones, mueren 84. Las dos que viven cambian un color que jsdom no ve; se comprobó en el navegador. Dos hallazgos arreglados (spec §6).
- **`DemoSeeder`:** omite las sesiones confirmadas de demostración que chocan con una confirmada que ya existe (spec backend §3.9, test S6).

## 3. Decisiones tomadas en esta sesión

- **Las filas dicen «Producción» o «Canción»** (equipo): solo con el nombre no se distinguían. Los marcos 51-53 muestran los textos anteriores; manda la spec.
- **Los enlaces del dashboard a una producción van a `/producciones/{id}/editar`** (equipo). `/producciones/{id}` es la vista de lectura, y desde ella no se pueden añadir canciones. Anotado en `TS-95`, `TS-105`, `TS-106` y `TS-107`.
- **Jira no se actualiza** (equipo).

## 4. Trampas y hallazgos (lo que costó tiempo)

- **`/producciones/{id}` no es la página de gestión del productor.** La spec enlazaba ahí y los tests lo daban por bueno; se vio al usarlo con datos reales. Para el productor, el destino es `/editar`.
- **El `DemoSeeder` no se amplía.** Si ya existe su usuario de demostración, avisa y termina. Para ver datos nuevos hay que vaciar antes los de demostración.
- **Una sesión cancelada necesita `cancelled_at`** en los tests: sin él, la base la rechaza y el rojo sale por otra causa.
- **`main.redirect.test.tsx` agotó una vez los 5 s** en una pasada completa, con la máquina cargada. No se ha repetido. Si pasa en CI, es ese test y no `TS-107`.
- **Capturas sin sesión de Auth0:** una vista previa de Vite con `AppShell` y `DashboardPage` reales, un alias para `@auth0/auth0-react` y `api.defaults.adapter` simulado con los datos de `src/test/`. Vive fuera del repo.

## 5. Drift detectado

- **`HANDOFF_v92` §6 dice que ADR 8.5 y 11.5 siguen ABIERTOS, y no es así:** están DECIDIDOS desde el 2026-12-16. `CLAUDE.md` §1 y §5 tienen el mismo error, ya anotado en `HANDOFF_v81-v90_consolidado.md` §5.
- Siguen pendientes los demás de esa tabla.

## 6. Bloqueos y pendientes

- **Equipo:** comprobar `TS-106` y `TS-107` en staging, con sesión real de productor y de artista, y en un teléfono.
- **Equipo:** si staging ya tiene los datos del `DemoSeeder`, vaciarlos antes de volver a ejecutarlo.
- **Sin tarea:** el foco de teclado de las filas de «Entregas» (`TS-106`) se dibuja por dentro, como el que se corrigió aquí. No se ha comprobado si también pisa el texto.
- `TS-107` no es evidencia de RNF-03; su medición es la de D11.5.

## 7. Próximos pasos

1. **Equipo:** abrir el PR de `TS-107` a `develop` y fusionarlo (`ts-dash3.10`).
2. **`TS-108`**, la siguiente del dashboard (`docs/backlog/roadmap-cierre.md`, fase 1c). Primero, sus marcos en Figma y la spec backend.
3. En paralelo, la fase 1 de seguridad del mismo documento.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios respecto a `HANDOFF_v91` §8.
