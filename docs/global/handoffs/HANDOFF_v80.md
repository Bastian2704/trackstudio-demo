# Handoff v80 — Track Studio

**Fecha:** 2026-12-14 · **Sprint:** 6 (último día) · **Capa(s):** frontend, diseño (Figma) y docs
**Foco de la sesión:** `TS-75` completa, salvo la revisión visual del equipo: inventario de Figma, spec, prototipo, tests en rojo, Green (escrito por el agente a petición del equipo) y C3.

> **Rama:** `feature/TS-75-ui-acceso-artista`, al día con `origin`. Commits de la sesión: `b5c03b8` (spec), `96ee84b` (rojo) y `3b91207` (Green). Este handoff y el consolidado v71–v80 van en un commit aparte.

## 1. Resumen ejecutivo

`TS-75` (UI Figma del acceso del artista, HU-20 y HU-21) está implementada. Spec en `docs/specs/frontend/TS-75.md`, aprobada por el equipo tras revisar un prototipo en Figma. Suite del frontend: 894/894. Prettier y build limpios; ESLint sin errores, con las 4 advertencias conocidas de `TS-58`. En el C3, cada mutación tumbó su test. **Lo siguiente:** la revisión visual del equipo (`ts-46.05`) y el PR a `develop`, cuyo texto quedó preparado.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Inventario (`ts-46.01`) | Sin marcos de la invitación ni del panel de acceso. Referencias: login `2101:3`, listado `1:604`, detalle del artista `41:736` y detalle del productor `1:876`. `41:447` (resumen y foto) no se adopta: no tiene RF |
| Spec (`ts-46.02`) | `TS-75.md` con las 6 decisiones del equipo de §0.4 |
| Prototipo en Figma | Sección «TS-75 · Acceso del artista» (`2285:12`, «Page 1»): invitación sin sesión, aceptada y no válida; listado y detalle del artista; edición del productor en dos columnas; componente «Panel · Acceso del artista» (`2285:543`, variantes Vigente y Sin acceso). Aprobado por el equipo |
| Rojo (`ts-46.03`) | 7 tests nuevos en `InvitationPage`, `ProductionDetailPage` y `ProductionAccessPanel`, más la enmienda de §4.1 |
| Green (`ts-46.04`) | `InvitationPage`, `ProductionDetailPage`, `ProductionListPage`, `ProductionAccessPanel`, `ProductionEditPage` y `ProcessSection` (chips del dashboard a tokens) |
| C3 | 6 mutaciones (sin pie, sin migas, sin plural, `data.length` en vez de `meta.total` y sin chip), todas en rojo. Restauración desde una copia en el scratchpad, sin git |
| Specs | Entradas en HU-20 §6 y HU-21 §7 que remiten a `TS-75` |
| PR | Texto en el scratchpad de la sesión (`PR-TS-75.md`, temporal), con la plantilla del repo |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo (spec §0.4):** la invitación lleva la tarjeta del login, con un CTA y una acción secundaria; el detalle del artista, cabecera en panel sin portada ni avance; el listado, las mismas tarjetas acercadas a `1:604`; el panel de acceso, tokens sin marco; la edición, una pantalla con dos columnas desde `xl`; y los chips del dashboard pasan a tokens.
2. **Del equipo:** por debajo de `xl`, el panel de acceso va después de las canciones (spec §3.5).
3. **Del equipo:** prototipo en Figma antes de los tests; aprobado.
4. **Del equipo:** el Green lo escribe el agente («hazlo tú esta vez»), como excepción de la regla 2 solo para esta tarea.
5. **Del agente:** el test 4 se parte en 4 y 4b, para separar el plural del total del servidor.

## 4. Trampas y hallazgos

1. **La tabla de canciones de `1:876` no cabe en 576 px:** al prototipar las dos columnas a 1280 px, sus celdas de ancho fijo se salían. En Figma se quitó «Última actualización», que la app no muestra. En código, la tabla es `SongList` y su aspecto a 1280 px es lo primero que hay que mirar en la revisión visual. Si se ve apretada, se cambia `xl` por `2xl` en `ProductionEditPage.tsx`.
2. **Figma, clonar en vez de dibujar:** el archivo no tiene variables ni librería, solo hexadecimal. Para los prototipos, clonar el marco original y tocar sus nodos es lo más rápido y lo más fiel. Al clonar, `createAutoLayout()` crea los marcos con relleno blanco: vacía `fills` en los contenedores.
3. **Los marcos originales tienen hijos con posición absoluta** (tarjetas de `1:604`, tabla de `1:876`): ocultar un hijo no reacomoda a los demás; hay que mover `y` o volver a dimensionar a mano.
4. **No pude ver la app real:** el inicio de sesión pasa por Auth0. La receta sin Auth0 de `HANDOFF_v71` §9 sigue sirviendo si el equipo prefiere que la revisión la haga el agente.
5. **`graphify` no está en el `PATH`** (salió 127).

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Chips del dashboard en hexadecimal | `TS-75` | Resuelto (§3.6 de la spec) |
| Heredados de v78/v79: checklist de Jira de `TS-82` sin marcar; `TS-94` en «Por hacer» en `jira-key-map.md` | Equipo | Sin cambios |
| Checklist de Jira de `TS-75` (`ts-46.01`–`.04` hechos) sin marcar | Equipo o agente | Pendiente |

## 6. Bloqueos y pendientes

- **Ninguno bloquea.**
- Revisión visual (`ts-46.05`) a 390, 768 y 1280 px contra `2285:12`: tabla de canciones junto al panel, invitación en el móvil, foco en las migas y en «Ya tengo cuenta», contraste del chip «Vigente».
- Archivar los originales v71–v80 en `trackstudio-documentacion/Handoffs` (plantilla §9): el repo no está clonado en esta máquina, así que lo hace el equipo con los comandos que dejó el agente.
- ADR 8.5 y 11.5 siguen ABIERTOS.

## 7. Próximos pasos

1. **Equipo:** revisión visual de `TS-75` y PR a `develop` con `PR-TS-75.md`. Si la tabla se ve apretada, pasar a `2xl` y anotarlo en la spec §6.
2. **Equipo:** CI verde y merge; marcar la checklist de Jira de `TS-75` y pasarla a «Listo».
3. **Equipo:** archivar v71–v80 (§6).
4. Lo que queda del S6: `TS-35`..`TS-37`, `TS-39`, `TS-98` y `TS-104`.

## 8. Cómo retomar el entorno

Como en `HANDOFF_v71-v80_consolidado.md` §9. Tests de esta tarea: `npx vitest run src/routes/invitations src/routes/access src/routes/productions/ProductionDetailPage.test.tsx` en `frontend/`.
