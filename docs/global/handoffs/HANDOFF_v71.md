# Handoff v71 — Track Studio

**Fecha:** 2026-12-09 · **Sprint:** 6 · **Capa(s):** frontend y docs
**Foco de la sesión:** consolidación de v51–v70 y preparación de la revisión visual de `TS-102` para una sesión nueva.

## 1. Resumen ejecutivo

Se escribieron `HANDOFF_v51-v60_consolidado.md` y `HANDOFF_v61-v70_consolidado.md`, y los originales v51–v70 se archivaron en `trackstudio-documentacion/Handoffs` (copias verificadas con `cmp` y fila nueva en su `README.md`). El estado de `TS-102` es el de v70 §1, que vive en el consolidado v61–v70. **Corrección a v70 §6:** la revisión visual de `TS-102` no necesita la sesión de Auth0 del equipo. El agente puede hacerla con un arnés temporal (§9). El equipo la deja para una sesión nueva.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Consolidado v51–v60 | Cubre del 2026-11-25 al 2026-12-03; anota que v52 es la v51 renumerada de `TS-44` |
| Consolidado v61–v70 | Cubre del 2026-12-03 al 2026-12-09; la próxima consolidación toca en v80 |
| Archivo | 20 originales copiados, comprobados con `cmp` y borrados de `docs/global/handoffs/`; fila en el `README.md` del archivo |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** la revisión visual de `TS-102` la hace el agente, en una sesión nueva, con la receta de §9.

## 4. Trampas y hallazgos

1. **La revisión visual no exige Auth0:** v57 §8, v61 §9 y v62 §4.2 ya documentaban cómo capturar una vista sin iniciar sesión. Antes de pasarle al equipo una revisión «que necesita sesión», comprueba si el arnés sirve.
2. **Un handoff escrito no se edita** (plantilla §9): la corrección de v70 va aquí.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| v70 §6 decía que la revisión visual de `TS-102` era del equipo | Handoffs | Corregido aquí (§1) |
| Los del consolidado v61–v70 §5 | — | Sin cambios |

## 6. Bloqueos y pendientes

- **Sin bloqueos** para la revisión visual de `TS-102`.
- **PR de `TS-102`** a `develop`: puede abrirse antes o después de la revisión. Si la revisión encuentra algo, el arreglo va en la misma rama.
- Lo demás, como en el consolidado v61–v70 §6.

## 7. Próximos pasos

1. **Agente, sesión nueva: revisión visual de `TS-102`** con la receta de §9 y la lista de §9.3. Resultado en la spec frontend `TS-102` §6 y en un handoff nuevo; si hay que arreglar algo, se arregla en `feature/TS-102-asistencia-artista`.
2. PR a `develop` con las capturas a 390 y 1280 px; tras el merge, `TS-102` a «Listo».
3. Gate R2 el 2026-12-10 y R3 el 2026-12-11.

## 8. Cómo retomar el entorno

Como en el consolidado v61–v70 §9.

## 9. Receta: revisión visual de `TS-102` sin Auth0

Basada en v57 §8, v61 §9 y v62 §4.2. Comprobado el 2026-12-09 que están las herramientas: `chrome-headless-shell` en `~/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/` y `playwright-core` en `~/.npm/_npx/*/node_modules/playwright-core`. Las MCP de navegador no sirven: buscan Chrome en `/opt/google/chrome`.

### 9.1 Arnés temporal (no se commitea)

1. `frontend/zz-scratch.html`, que carga `src/zz-scratch.tsx`.
2. `src/zz-scratch.tsx` monta `SessionCalendarPage` dentro de `AppShell`, con:
   - `Auth0Context.Provider` con un usuario cuyo claim de rol (`VITE_AUTH0_ROLE_CLAIM`) sea `artista` o `productor` según la captura;
   - `api.defaults.adapter` sustituido, que responde `GET /api/v1/studio-sessions` con sesiones de `src/test/sesiones.ts` (`sesion()`, con `artist_attendance` variado) y `PUT …/attendance` con la sesión actualizada;
   - `QueryClientProvider` y `MemoryRouter` con `/sesiones?vista=…&fecha=2026-12-09`.
3. Servir con `npx vite --port 5199 --strictPort` en segundo plano.
4. Capturar con un script de Node que importe `playwright-core` desde la caché de `npx` y lance el `chrome-headless-shell` de arriba (`executablePath`). Con Playwright se puede pulsar la tarjeta para abrir el detalle y tabular para el foco. Sin Playwright, `chrome-headless-shell --screenshot --window-size=390,844 --virtual-time-budget=5000 <url>` y un `setInterval` en el arnés que pulse la tarjeta.
5. Al terminar: parar Vite con `TaskStop` (no `pkill -f`, que mata la shell, v62 §4.3) y borrar `zz-scratch.html` y `src/zz-scratch.tsx`. Comprobar `git status` limpio.

### 9.2 Datos para la captura

- Artista: una `confirmada` del día 10 en `sin_responder` (para el grupo sin pulsar), otra en `no_asistira` (marca en la tarjeta y botón pulsado) y una `confirmada` de 30 min en `no_asistira` (tarjeta compacta en semana y día).
- Productor: las mismas, para ver la fila «Asistencia del artista» y la marca.

### 9.3 Qué mirar, a 390, 768 y 1280 px

| Pieza | Qué comprobar |
| --- | --- |
| «¿Podrás asistir?» | Los dos botones en dos columnas, con el texto completo y 40 px de alto; el pulsado se distingue sin depender solo del color |
| Foco del teclado | Tab llega a los dos botones con contorno visible; tras responder, el foco sigue en el panel |
| Fila «Asistencia del artista» | Media columna, alineada con «Estado» |
| Tarjeta (mes) | Icono `UserX` antes de la hora; etiqueta «No podrá asistir · …» en rojo, truncada sin romper la tarjeta |
| Tarjeta compacta (semana y día) | El icono se ve en la sesión de 30 min |
| Leyenda | «No podrá asistir» después de «Rechazada» (y antes de «Ocupado» para el artista); sin scroll horizontal a 390 px |

Si todo cumple, se anota en la spec frontend `TS-102` §6 y se adjuntan las capturas de 390 y 1280 px al PR.
