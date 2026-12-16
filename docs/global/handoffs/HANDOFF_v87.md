# Handoff v87 — Track Studio

**Fecha:** 2026-12-16 · **Sprint:** fuera de sprint · **Capa(s):** frontend, docs y Jira
**Foco de la sesión:** review frontend de `TS-105` con C3 (`ts-dash1.09`).

> **Rama:** `feature/TS-105-dashboard-kpis`. Antes del PR sigue valiendo el v83 §4.1 (`git fetch origin` y `git rebase origin/develop`).

## 1. Resumen ejecutivo

C3 cerrada: de 56 mutaciones mueren 55, y la que sobrevive es equivalente y está justificada. Se reforzaron dos tests. Las capturas a 390, 768 y 1280 px no muestran desbordes ni errores. La spec frontend queda `[x]` implementada. En Jira, `ts-dash1.09` está en `[x]`, con el comentario `10219`. **Lo siguiente es del equipo:** `ts-dash1.10`, el PR a `develop`.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Mutaciones | 56, una por cada entrada de la columna C3 de la spec §4, con un script que muta, corre el archivo de test y restaura. Mueren 55 |
| Superviviente equivalente | Quitar `finalFocus` (#21): en jsdom, Base UI devuelve el foco al elemento que lo tenía al abrir. Se mantiene por Safari, donde un clic no enfoca el botón |
| Test reforzado #20 | El fixture de entregas (`src/test/kpis.ts`) pone una producción sin terminar con menos días de atraso que una terminada. Ningún umbral sobre `days_late` imita a `finished_on` |
| Test nuevo #23 | Abrir en mes, cambiar a semana y reabrir: el modal carga (`aria-busy`) y no muestra el detalle del mes. Mata la clave de caché sin periodo |
| `connectNulls={false}` | Comprobado leyendo `TrendSparkline.tsx` |
| Capturas | Mes, semana, sin datos, cargando, error y modal (cerrado y con «Ver todas»), a 390, 768 y 1280 px. Sin desborde horizontal ni errores de JS |
| Spec | `docs/specs/frontend/TS-105.md`: estado implementada y registro de la C3 en §6 |

## 3. Decisiones tomadas en esta sesión

1. Se mantiene `finalFocus` aunque en jsdom sea redundante (superviviente equivalente).

## 4. Trampas y hallazgos

1. **Hallazgos visuales menores, sin arreglar:**
   - el esqueleto de carga apenas se distingue del fondo: las tarjetas vacías usan el mismo `bg-card`;
   - a 1280 px, el valor de la tarjeta queda más abajo cuando su título ocupa dos líneas («Aprobadas sin cambios»).

   Son de pulido. Se arreglan antes del PR solo si el equipo lo pide.
2. **Arnés de capturas** (v71-v80 §66): los dobles de `src/test/*.ts` importan `vitest`. En el navegador se resuelve con un `zz-vite.config.ts` que lleva un alias de `vitest` a un stub (`vi.fn` = identidad). En Playwright, cambiar solo el hash de la URL no recarga la página: cada caso necesita un parámetro de búsqueda distinto.
3. **Bundle de 1,38 MB** (v86 §4.2): se propone una Task aparte con carga diferida por ruta. No toca `TS-105`.

## 5. Drift detectado

- Ninguno nuevo.

## 6. Bloqueos y pendientes

- **Equipo:** `ts-dash1.10` (PR con CI verde y comprobación en staging).
- **Equipo:** decidir sobre los dos hallazgos visuales (§4.1) y la Task del bundle (§4.3).
- Siguen abiertos los pendientes del v84 §6 y del v85 §6.

## 7. Próximos pasos

1. **Equipo:** `ts-dash1.10`, el PR a `develop`, con el título y el cuerpo en español.
2. **Después:** `TS-106`..`TS-109`, cada una con su marco en Figma antes de la spec frontend.

## 8. Cómo retomar el entorno

Sin cambios respecto al v85 §8.
