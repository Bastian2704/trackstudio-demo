# Handoff v74 — Track Studio

**Fecha:** 2026-12-11 · **Sprint:** 6 · **Capa(s):** frontend (Green y C3) y docs
**Foco de la sesión:** fase Green de `TS-103` (por encargo del equipo, sin marcarla como excepción) y auditoría C3 completa.

## 1. Resumen ejecutivo

El Green de `TS-103` está commiteado (7 commits, de `30978ea` a `48bd9c9`). El C3 está hecho: el barrido de 120 capturas sale limpio, la tabla de §3.8 de la spec cumple pieza por pieza y el «Después» del canvas está relleno. Del C3 salen dos ajustes de código y un hallazgo nuevo (R10, la fila A/B de Comparar), que el equipo decidió arreglar en esta tarea. **Lo siguiente:** commitear R10, hacer el review y abrir el PR a `develop`.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Green | `useIsPhone`, R1–R6, R9, Semana y Mes en el teléfono, «Nueva sesión» con el día elegido. Los 11 casos de la spec (#1–#11 y #8b) pasan. La lista del Mes espera a los datos (spec §3.6) |
| Barrido C3 | 24 rutas × 5 anchos: 0 fallos (antes, 30). `scrollWidth` igual al viewport en todas |
| Tabla §3.8 | Medida por pieza a 360/393/412/768/1024/1280 px: encabezado, barra lateral, Proceso, canciones, Editar canción, curvas, Semana (tira de 44 × 55 px como mínimo; 7 × 92 px a 768), Mes (31 días de 44 × 44 px) y Día |
| R9 | Secuencia grabada a 393 px (bajar, abrir el menú, bajar más) con el reproductor abierto |
| Ajustes del C3 | `AppShell`: el panel del menú pasa a `z-20`. `CompareCurves`: la fuente nunca baja de 11 px en pantalla |
| Canvas | Página «Hallazgos»: el «Después» de R1–R10 con capturas y medidas. https://claude.ai/artifact/LyVpTFRg8HtH9WDTUYXweA |
| C3 de mutaciones | 13 mutaciones sobre `useIsPhone`, `CalendarViews` y `SessionCalendarPage`: todas ponen en rojo su caso (#1–#11 y #8b). Script en el scratchpad (`mutar.py`), con respaldo `.bak` y sin git |
| Review (metodología §5) | 2 hallazgos, arreglados: comentario del encabezado desfasado tras el `z-20` del panel (`AppShell.tsx`) y `key={letter + i}` redundante (`CalendarViews.tsx`). Sin código muerto ni bugs estáticos |
| Spec | `TS-103.md`: R9 enmendado (panel en `z-20`), registro del Green y del C3, estado «implementada» |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** el agente implementa el Green de `TS-103` sin marcarlo como excepción, con comentarios mínimos y sin citar specs ni decisiones.
2. **Del equipo:** R10 (fila A/B a 360 px) entra en `TS-103`, con `min-w-0` en el control de posición.
3. **Del agente, registradas en la spec §6:** R5 por `viewBox` con umbral en 640 px y una fuente mínima de 11 px en pantalla; el panel del menú en `z-20`; la tira de la Semana muestra «+n» como el Mes.

## 4. Trampas y hallazgos

1. **Con el menú abierto, el reproductor fijo lo tapaba:** los dos estaban en `z-10` y la barra va después en el DOM. Arreglado con el panel en `z-20`.
2. **En el arnés, la barra del reproductor no tiene recorrido `sticky`:** el audio simulado no carga y la sección mide lo mismo que su barra. Para medir R9 se añade dentro de la sección un relleno de 1400 px (`r9c.mjs`).
3. **Fila A/B de Comparar a 360 px (R10, hallado en el C3):** «3:33» se sale 11 px de la tarjeta porque el `input type="range"` no se encoge por debajo de su ancho mínimo. Arreglado como R10: `min-w-0` en el input de `AbPlayer.tsx`. Medido con el código real: cabe a 360, 393, 412 y 768 px, y el barrido sigue con 0 fallos.
4. **Con Vite y el navegador abiertos, la suite completa tiene *timeouts* de 5 s** en tests distintos cada vez (`main.*`, `audioAnalysis`, `SessionCalendarPage`). Ejecutados aparte pasan (128/128).
5. El detector del barrido solo mide desbordes respecto al viewport, no respecto a la tarjeta que contiene el elemento. Por eso no vio el punto 3.

## 5. Drift detectado

Sin cambios respecto a v73 §5.

## 6. Bloqueos y pendientes

- Commitear R10 y los arreglos del Review, y abrir el PR de `TS-103` a `develop`.
- Resto del S6, como en v73 §6.

## 7. Próximos pasos

1. **Equipo:** commitear R10 y los arreglos del Review, y abrir el PR con el texto que dejó el agente (comandos al final del chat).
2. **Agente:** Jira `TS-103` a revisión cuando el PR esté abierto.

## 8. Cómo retomar el entorno

Como en el consolidado v61–v70 §9, con el arnés de v73 §4.1. Las copias de esta sesión (`zz-scratch.tsx`, `capturar.mjs`, `tabla.mjs`, `r9c.mjs`, `despues.mjs`) están en el scratchpad de la sesión (temporal). El arnés ya se borró del repo.
