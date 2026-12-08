# Handoff v66 — Track Studio

**Fecha:** 2026-12-08 · **Sprint:** 6 · **Capa(s):** frontend y docs
**Foco de la sesión:** `TS-74` completo: spec e inventario de Figma, tests en rojo, Green, dos enmiendas del equipo tras verlo en el navegador y C3.

> **Consolidación pendiente:** sigue la nota de v60 (v58 vive en `feature/TS-95-dashboard-proceso`). Con este, hay nueve sueltos (v58–v66).

## 1. Resumen ejecutivo

`TS-74` está lista para el PR a `develop` desde `feature/TS-74-ui-comentarios` (último commit `4b42242`). El reproductor del historial tiene controles propios y una sola pista con los marcadores de comentarios encima. Los comentarios van en su propia tarjeta. Una versión se abre en pausa al pulsar su tarjeta, y cada marcador abre un globo con sus comentarios. Frontend: 796/796; Prettier, ESLint (0 errores) y build limpios. Falta la comparación lado a lado con Figma (`ts-45.05`).

## 2. Qué se hizo

Spec: `docs/specs/frontend/TS-74.md`. Jira `TS-74`: `ts-45.01`..`ts-45.04` marcados; comentarios `10209` (rojo) y `10210` (Green y C3).

| Paso | Commits | Resultado |
| --- | --- | --- |
| Spec e inventario de Figma | `785508d` | Marcos 16, 18, 9, 8, 10 y 17–17c; siete decisiones de §0.4 aprobadas por el equipo |
| Rojo | `512eb38`, `90768f8` | Tests 1-6 y enmiendas de §4.1: 12 casos en rojo por el motivo esperado |
| Green | `f34f28f`, `be55d3c`, `7d02f8b`, `ddc01df` | Controles propios (botón, tiempo, `range` invisible sobre la línea dibujada, duración), `CommentTimeline` como capa de marcadores, conteo en `CommentForm`, `CommentList` en tarjeta propia con esqueleto y «Reintentar» dentro del aviso |
| Enmienda 1 | `b5bcd3e`, `79546db`, `83414e7`, `73ba5b5` | La tarjeta de una versión abre el reproductor en pausa (§3.8); marcadores sobre la línea, con borde oscuro y estado escuchado/pendiente (§3.3). Tests 7-10 |
| Enmienda 2 | `8482317`, `156c7b1`, `952cf3a`, `ad801b3` | Globo de comentarios por marcador con `Popover` de Base UI y etiqueta del segundo al pasar el ratón (§3.9); fila del listado pulsable (§3.5). Tests 11 y 12 |
| C3 | `c96fdfc`, `ed9fade`, `2830127`, `4b42242` | 27 mutaciones; tras los arreglos, todas en rojo. Hallazgos en §4 |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** las siete de la spec §0.4. Entre ellas: sin barra fija sobre el historial (4) y se mantiene `formatDateTime` (5).
2. **Del equipo:** el agente escribió el Green y las dos enmiendas, sin anotarlo como excepción.
3. **Del equipo:** la tarjeta abre en pausa; el botón «Reproducir» sigue reproduciendo desde cero. La tarjeta no entra en el orden del tabulador: con teclado se abre con «Reproducir».
4. **Del equipo:** al pulsar un marcador salta y reproduce (lo que ya pedía HU-19) **y** abre el globo. Flecha exactamente sobre el punto; cuerpo con alto máximo `min(18rem, --available-height - 4rem)` y scroll; ancho `min(20rem, 100vw - 2rem)` en móvil. El globo no tiene marco en Figma: desviación anotada en §3.7.
5. **Del equipo:** la etiqueta con el segundo de la canción solo aparece al pasar el ratón o con el foco, nunca siempre visible, y no aparece por debajo de `sm`.
6. **Del equipo:** comentarios en el comparador A/B (`AbPlayer`): fuera de `TS-74`. Idea para el backlog: marcadores de la versión activa, solo lectura, con enlace al historial.
7. **Del agente:** se quita el `title` de los marcadores; saldría a la vez que la etiqueta del segundo.

## 4. Trampas y hallazgos

1. **Los clics de un portal suben por el árbol de React.** Un `AlertDialog` dentro de un `li` con `onClick` dispara el clic de la tarjeta aunque el diálogo esté fuera en el DOM. El filtro es `event.currentTarget.contains(event.target)`. Para probarlo hay que pulsar algo del diálogo que **no** sea un control (título o texto): los botones ya los descarta el filtro `closest('a, button, …')`, y con ellos el test no puede fallar.
2. **En `CommentList` el diálogo de borrado no está dentro de la fila**, así que ese mismo filtro era código muerto. Se borró; el test queda como vigilancia.
3. **El conteo de `CommentForm` hace un GET más.** Los tests viejos que contaban todas las peticiones fallaron (13). `simularEnvios` responde el GET con la lista vacía y registra solo los POST.
4. **`react-hooks/immutability` prohíbe reasignar una variable dentro de un `map` del render.** Para repartir los comentarios por grupo se calcula el inicio de cada grupo con `slice` + `reduce`, sin `let`.
5. **`peer-*` solo mira hacia atrás:** el cabezal y la etiqueta del segundo van después de su `input`/disparador en el DOM.
6. **Margen entre tarjetas:** `space-y-4` del padre y `mt-6` del hijo se colapsan a 24 px porque el padre es un bloque, no un `flex`.
7. **GateGuard frena `rm -rf`** aunque sea en el scratchpad: pide listar los archivos, el modo de deshacerlo y la instrucción del usuario antes de reintentar.
8. **`graphify` sigue sin estar en el `PATH`.** No se ejecutó `graphify update .`.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Si una versión no tiene `duration_ms`, el reproductor usa la duración del audio, pero `CommentTimeline` no pinta marcadores | HU-18 §3.6 (`sin duración no hay barra`) | Sin cambiar; comportamiento previo. Revisar si el equipo quiere marcadores con la duración del audio |
| El globo y la etiqueta del segundo no tienen marco | Figma (`TS-88`) | Desviación aprobada en TS-74 §3.7 |
| Prettier marca los `.md` de `docs/` | v62 §5 | Sin tocar |

## 6. Bloqueos y pendientes

- **`ts-45.05`:** comparación lado a lado con los marcos 16, 18, 9 y 8 a 390, 768 y 1280 px, contraste y foco. En especial: la flecha del globo sobre un punto pegado a un extremo, el scroll con 6-8 comentarios en un punto y que el globo no se salga a 390 px.
- **Backlog:** comentarios en el comparador A/B (§3, decisión 6).
- Siguen los pendientes de v63 §6 a v65 §6. ABIERTOS del ADR: 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos

1. PR de `TS-74` a `develop`, con CI en verde y 1 review. Cuerpo del PR preparado en el scratchpad de esta sesión.
2. Cerrar `ts-45.05` con la revisión visual y pasar `TS-74` a Listo tras el merge.
3. `TS-75` (detalle de producción) y `TS-76` (necesita el marco `42:2807` actualizado). Gate R2 el 2026-12-10; R3 el 2026-12-11.
4. Consolidar v58–v66 cuando toque v70, o antes si el equipo lo pide.

## 8. Cómo retomar el entorno

Igual que en v61 §8. Frontend: `cd frontend && npm test`.
