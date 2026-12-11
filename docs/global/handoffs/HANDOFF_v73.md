# Handoff v73 — Track Studio

**Fecha:** 2026-12-11 · **Sprint:** 6 · **Capa(s):** frontend (spec y rojo) y docs
**Foco de la sesión:** `TS-103` cambia de alcance a una pasada de responsive por toda la app. Sketch, barrido, spec aprobada y fase RED.

## 1. Resumen ejecutivo

`TS-103` está en «En curso» en `TS Sprint 6`, en la rama `feature/TS-103-responsive`. La spec (`docs/specs/frontend/TS-103.md`) está **aprobada** y la fase RED está **escrita y verificada**. **Lo siguiente es la fase Green, que hace el equipo**, en el orden de la spec §5. Después viene la auditoría C3 del agente: repetir el barrido y rellenar la columna «Después» del canvas.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Estado del S6 | Jira: Listo TS-33, 34, 38, 73, 74, 76, 92–95, 99, 100, 102. Pendientes TS-35 (en curso), 36, 37, 39, 75, 98, 104 |
| Sketch del calendario en el teléfono | Canvas «TS-103 · Calendario en el teléfono»: https://claude.ai/artifact/LyVpTFRg8HtH9WDTUYXweA (página «Sketch»: Semana con tira + agenda del día, Mes con puntos + lista; aprobado) |
| Barrido responsive | 24 rutas × 5 anchos (360/393/412/768/1024) = 120 capturas, productor y artista. Hallazgos R1–R8 (spec §3.1) |
| Página «Hallazgos · antes y después» | En el mismo canvas: R1–R9 con la causa, el arreglo y la captura del «Antes». El «Después» queda vacío hasta el C3 |
| Spec frontend | `TS-103.md`, aprobada el 2026-12-11 (R1–R9 y 5 decisiones en §7) |
| Rojo (C2) | `src/test/pantalla.ts` (doble de `matchMedia`), `src/hooks/useIsPhone.test.ts` (#1–#3), `src/routes/sessions/SessionCalendarPhone.test.tsx` (#4–#11 y #8b). Caen 10 por el motivo esperado; #11 es la guarda en verde |
| Test de paso | `SessionCalendarPage.test.tsx › abre el detalle…: 'la registró el artista'` fallaba en `develop` desde el 10-dic (bomba de fecha). Ahora fija el reloj en `AHORA`. Suite del calendario: 97/97 |
| Jira | `TS-103`: título, descripción, criterios de aceptación y checklist con el alcance nuevo; movida a `TS Sprint 6` (id 74) y a «En curso» |
| Docs | `sprint-06.md` (frontera de alcance y línea de sincronización con Jira) y CLAUDE.md §5 (nota del 2026-12-11) |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** `TS-103` pasa a ser una pasada de responsive por toda la app, dentro del S6 y fuera de los 38 SP.
2. **Del equipo:** el gate R3 no tiene que ser obligatoriamente el 2026-12-11.
3. **Del equipo:** el flujo del código es spec (agente) → aprobación (equipo) → rojo (agente) → Green (equipo) → auditoría (agente).
4. **Del equipo (aprobadas con la spec, §7):** barra lateral desde `lg`; «Nueva sesión» con el día elegido en el teléfono; `useIsPhone()` por JS; recuento separado de sesiones y horarios ocupados en el nombre accesible; encabezado fijo solo por debajo de `lg` (R9, pedido del equipo).
5. **Del equipo:** la bomba de fecha del test del calendario se arregla dentro de `TS-103`, anotada en la spec §6.

## 4. Trampas y hallazgos

1. **Arnés para toda la app sin Auth0:** monta `App` (no una página suelta) dentro de `MemoryRouter initialEntries={[ruta]}` y `Auth0Context.Provider` (usuario con el claim de rol). Además, `QueryClientProvider` y un `api.defaults.adapter` que responde todas las rutas GET con datos de `src/test/sesiones.ts`, `versiones.ts` y `comentarios.ts`, que no importan `vitest`. Se sirve con `zz-scratch.html` → `src/zz-scratch.tsx` y Vite en el 5199. El script de Playwright mide el `scrollWidth`, los elementos fuera del viewport y los botones desbordados. Las copias del arnés y del script quedaron en el scratchpad de la sesión (temporal); si se pierden, se rehacen con esta descripción y v71 §9.
2. **Una captura `fullPage` guarda el ancho real del scroll** (373, 796, 811 px). Sirve para mostrar el desborde con una línea en el borde del viewport.
3. **A 768 px, la causa de los fallos era la barra lateral:** el contenido medía 448 px, pero las páginas ya pintaban su versión `md:`. Con la barra desde `lg`, la tablet ve 704 px, igual que hoy 1024, donde no hay fallos.
4. **El reproductor ya es `sticky top-0`:** con el encabezado fijo tiene que bajar a `max-lg:top-16` (spec R9).
5. **Bombas de fecha en los tests:** cualquier test con sesiones del 8–11 de diciembre sin reloj fijo cambia de estado al pasar la fecha. El del productor ya está arreglado; si aparece otro, se arregla igual.
6. **Con la suite completa, `main.redirect` y `audioAnalysis` fallaron una vez por carga.** Pasan si se ejecutan solos.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| La descripción de `TS-35` en Jira da el ADR 11.4 por cerrado el 2026-12-10 (sin umbral); el ADR lo sigue mostrando `ABIERTO` (línea ~772) | ADR | Pendiente: pasarlo al ADR al cerrar `TS-35` |
| `develop` va 138 commits por delante de `main` (último merge: 2026-12-02) | Equipo | Pendiente, depende del gate R3 |
| PRs #53, #54 y #55 (TS-35/36/37) abiertos desde el 2-nov; la rama de TS-35 va 251 commits por detrás | Equipo | Pendiente: cerrarlos y sustituirlos |

## 6. Bloqueos y pendientes

- **Sin bloqueos** para el Green de `TS-103`.
- **ESLint y `tsc` marcan la importación de `@/hooks/useIsPhone`** hasta que exista el hook. Es el rojo esperado; el CI de la rama fallará hasta el Green.
- Resto del S6: `TS-35` (en curso), `TS-36`, `TS-37`, `TS-39`, `TS-75`, `TS-98` y `TS-104` (infraestructura, del equipo).

## 7. Próximos pasos

1. **Equipo:** commitear lo de esta sesión (comandos al final del chat) y hacer el Green de `TS-103`, en el orden de la spec §5, mirando cada pieza a 393 y 1280 px.
2. **Agente, tras el Green:** C3. Ejecutar los tests, repetir el barrido (§3.1) con el arnés, comprobar la tabla de §3.8, grabar la secuencia de R9 y rellenar el «Después» en el canvas. Luego review, registro en la spec y PR a `develop`.
3. `TS-35`: pasar el ADR 11.4 a cerrado y escribir las unitarias que pide su descripción redefinida.

## 8. Cómo retomar el entorno

Como en el consolidado v61–v70 §9. El arnés del barrido se describe en §4.1.
