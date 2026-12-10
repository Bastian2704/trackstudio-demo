# Handoff v72 — Track Studio

**Fecha:** 2026-12-09 · **Sprint:** 6 · **Capa(s):** frontend (solo revisión) y docs
**Foco de la sesión:** revisión visual de `TS-102` con la receta de v71 §9.

## 1. Resumen ejecutivo

La revisión visual de `TS-102` está hecha y **todo cumple** (lista de v71 §9.3, a 390, 768 y 1280 px, como artista y como productor). No hay que tocar código. El resultado está en la spec frontend `TS-102` §6. Queda abrir el PR a `develop`.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Arnés temporal | `frontend/zz-scratch.html` + `src/zz-scratch.tsx`, con el rol por query (`?rol=artista\|productor&vista=…&fecha=…`); borrados al terminar |
| Capturas | 36 PNG con Playwright y `chrome-headless-shell`, más métricas: `scrollWidth`, tamaño de los botones, posición de las filas y foco |
| Spec | Entrada nueva en `docs/specs/frontend/TS-102.md` §6 |

## 3. Decisiones tomadas en esta sesión

Ninguna.

## 4. Trampas y hallazgos

1. **Una captura justo después de Tab no muestra el foco:** el botón lleva `transition-all` y el anillo aún no se ha pintado. Espera unos 400 ms antes de capturar, o mira `getComputedStyle(...).boxShadow`.
2. **Mejor medir con el script:** sacar `scrollWidth`, `getBoundingClientRect` y `:focus-visible` en el mismo script que hace las capturas resuelve la tabla de §9.3 sin depender del ojo.

## 5. Drift detectado

Ninguno nuevo.

## 6. Bloqueos y pendientes

- **Sin bloqueos.**
- Las capturas de 390 y 1280 px para el PR están en el scratchpad de la sesión (temporal): `artista-{390,1280}-mes.png`, `artista-{390,1280}-respondido.png` y `productor-{390,1280}-detalle-sin.png`. Si se pierden, se regeneran con la receta de v71 §9.

## 7. Próximos pasos

1. PR de `feature/TS-102-asistencia-artista` a `develop` con las capturas; tras el merge, `TS-102` a «Listo».
2. Gate R2 el 2026-12-10 y R3 el 2026-12-11.

## 8. Cómo retomar el entorno

Como en el consolidado v61–v70 §9.
