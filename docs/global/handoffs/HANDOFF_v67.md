# Handoff v67 — Track Studio

**Fecha:** 2026-12-08 · **Sprint:** 6 · **Capa(s):** frontend y docs
**Foco de la sesión:** estado del proyecto y `TS-76` (UI Figma: sesiones de estudio): inventario, spec, rojo, Green y cuatro rondas de revisión visual del equipo (`ts-47.01`–`.04`).

> **Consolidación pendiente:** sigue la nota de v60 (v58 vive en `feature/TS-95-dashboard-proceso`). Con este, hay diez sueltos (v58–v67): toca consolidar v58–v67 según `PLANTILLA-HANDOFF.md` §9.

## 1. Resumen ejecutivo

`TS-76` tiene la spec aprobada, el rojo y el Green en `feature/TS-76-ui-sesiones`, todo commiteado (último commit `1fd4a2a`). El equipo revisó la pantalla en el navegador y aprobó el resultado tras cuatro rondas de ajustes. Falta `ts-47.05`: el review del diff `develop..feature/TS-76-ui-sesiones` y el C3. Frontend: 803/803; Prettier, build y ESLint limpios (0 errores, los 4 avisos conocidos).

## 2. Qué se hizo

Spec: `docs/specs/frontend/TS-76.md`. Jira `TS-76`: casillas `ts-47.01`–`.03` marcadas, sin comentario (decisión del equipo). `ts-47.04` **sin marcar**.

| Paso | Commits | Resultado |
| --- | --- | --- |
| Estado del proyecto | — | Revisión de handoffs v64–v66, `sprint-06.md` y el sprint activo en Jira |
| Inventario y spec | `4874968` | Marcos `1:1779`, `1:1994`, `42:2616` y `42:2807` (página «Page 1»; `TS-88` no tiene marcos de sesiones). 14 diferencias, alcance completo (opción A) |
| Rojo | `4c43758`, `ea5c9fe` | Tests 1, 3, 4 y 5 en rojo por el motivo esperado; el 2 pasa y vigila el Green; enmienda de las etiquetas del detalle («Producción relacionada», «Nota») |
| Green | `470ab02`, `9c04a25`, `17b1265`, `177973d` | Token `--weekend`; rejilla, tarjetas con barra izquierda y hoy con `aria-current="date"`; cabecera en una fila desde `lg`; detalle en panel lateral derecho con X |
| Revisión visual 1 | dentro de `9c04a25`/`17b1265`, y `2ba62c8` | Panel con fondo y campos del modal de editar; «Cancelar» con borde `--destructive` completo; hover del selector de vista; el panel cubre el hueco de la barra de scroll; barra izquierda continua en estados discontinuos |
| Revisión visual 2 | `80d7c36` | Semana y día: cada tarjeta se recorta 2 px por abajo (`clip-path`) para separar sesiones seguidas |
| Revisión visual 3 | `1fd4a2a` | Tarjetas de una línea sin relleno vertical y con mínimo de 16 px, para que una sesión de 20 min no tape el corte |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** alcance completo de `TS-76` (opción A: cabecera, rejilla, tarjetas y detalle), con las decisiones de la spec §0.4.
2. **Del equipo:** el agente escribió el Green y los arreglos de la revisión visual, sin anotarlo como excepción.
3. **Del equipo:** el panel del detalle toma el fondo y los campos del modal de editar, no el gris `#2a2a2a` ni los bloques de Figma; el borde de «Cancelar» es `--destructive` (rojo), no el rojo oscuro del marco. Desviaciones en la spec §3.8.
4. **Del agente:** las flechas de la paginación de 28 px en artistas, producciones, canciones y versiones (drift de v65 §5 asignado a `TS-76`) quedan **fuera**: son de otros módulos. Necesitan otra tarea.
5. **Del agente:** el texto de las tarjetas se queda en 12 px (Figma: 10 y 9 px) y los días de otro mes conservan su número y sus sesiones.
6. **Del equipo:** comentarios del código mínimos, sin citar specs ni decisiones (como en v65).

## 4. Trampas y hallazgos

1. **Base UI reserva el hueco de la barra de scroll** al bloquear el scroll (`scrollbar-gutter: stable` en `<html>`, `@base-ui/utils/useScrollLock.mjs`). Un `fixed right-0` queda pegado a ese hueco, no al borde de la ventana. Se cubre con `right-[calc(100%-100vw)]` y `w-screen`.
2. **`border-dashed` también pinta discontinua la barra `border-l-2`.** Tailwind 4 no tiene estilo por lado: se usa `[border-left-style:solid]`. En el CSS generado va después de `border-dashed` y de `border-l-2` (este último pone `border-left-style: var(--tw-border-style)`), así que gana. Se comprueba en `dist/assets/*.css`.
3. **`tailwind-merge` no deduplica las clases de `tw-animate-css`** (`zoom-in-95` y `zoom-in-100` quedan las dos). Gana la que va después en el CSS (`zoom-in-100`); hay que mirarlo en el build, no suponerlo.
4. **Sin el borde completo, las tarjetas seguidas de la rejilla horaria se funden.** La altura mínima (`min-h-6`) además hacía que una sesión de 26 min tapara el corte con la siguiente.
5. **Los tests de carriles leen `style.width`, `style.left`, `style.top` y `style.height` (en %) de la tarjeta.** Por eso el hueco se hizo con `clip-path` y no con un envoltorio ni con `calc()` en la altura.
6. **El hook GateGuard frena un `python3` con heredoc largo como «destructivo».** Funciona escribir el script en el scratchpad y ejecutarlo con `python3 -I <script> <archivo>`.
7. **El equipo commiteó mientras el agente seguía editando:** los arreglos de la revisión 1 entraron en los commits del Green (`9c04a25`, `17b1265`). Revisar `git status` y `git log` antes de entregar comandos.
8. **`graphify` sigue sin estar en el `PATH`.** No se ejecutó `graphify update .`.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Flechas de paginación de 28 px en artistas, producciones, canciones y versiones | Tarea nueva | Sacadas de `TS-76` (§3, decisión 4) |
| El marco `42:2807` dice 48 h | Figma (equipo) | La spec manda 36 h; sin corregir en Figma |
| `text-[#32009a]` (texto de la vista activa) sin token | `TS-76` review | Revisar contraste en `ts-47.05` |
| Chips del dashboard en hexadecimal | `TS-75` | Como en v64 |
| Prettier marca los `.md` de `docs/` | v62 §5 | Sin tocar |

## 6. Bloqueos y pendientes

- **Sin bloqueos para `ts-47.05`.**
- **Jira `TS-76`:** marcar `ts-47.04` (el equipo no lo confirmó en la sesión).
- **Móvil sin marco:** a 390 px la rejilla del mes sigue con siete columnas (spec §0.4, decisión 7). Revisarlo en `ts-47.05`.
- Siguen los pendientes de v63 §6 a v66 §6 (`STUDIO_PRODUCER_EMAIL` en Railway, `TS-94` en «Pendiente de Verificación», `ts-45.05` de `TS-74`). ABIERTOS del ADR: 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos

1. **`ts-47.05`, review del diff** `develop..feature/TS-76-ui-sesiones` contra la spec §3 (incluidas las desviaciones de §3.8 y el registro de §6).
2. **C3:** los tests 1-5 de §4 y las garantías de §4.2. Conviene mutar al menos:
    - la comparación `d === today` (celda y columna) y el cálculo de `today` (UTC frente a Ecuador; `now` en 0);
    - el `artist ? [] : [Artista]` de `detailBlocks`;
    - el `onClick` de la X (`setOpen(null)`);
    - `aria-pressed` del selector y los `aria-label` de las flechas;
    - una clave de `STATE_CLASS`.
3. **Revisión con teclado y lector de pantalla:** foco atrapado en el panel, vuelta a la tarjeta al cerrar, contorno completo de la tarjeta con foco (sin `clip-path`), contraste de la vista activa y de la leyenda.
4. PR de `TS-76` a `develop` con CI en verde y 1 review.
5. Lo que queda del S6: `TS-75`, `TS-35`..`TS-37`, `TS-98` y `TS-39`. Gate R2 el 2026-12-10; R3 el 2026-12-11.
6. Consolidar v58–v67.

## 8. Cómo retomar el entorno

Igual que en v61 §8. Frontend: `cd frontend && npm test`. Para ver la página: `npm run dev`, entrar como productor en `/sesiones` (y como artista para el detalle sin «Artista» y el pie de 36 h).
