# Handoff v85 — Track Studio

**Fecha:** 2026-12-16 · **Sprint:** fuera de sprint · **Capa(s):** frontend, docs y Jira
**Foco de la sesión:** frontend de `TS-105`: spec (`ts-dash1.06`), aprobación del equipo y tests en rojo (`ts-dash1.07`).

> **Rama:** `feature/TS-105-dashboard-kpis`. Antes del PR sigue valiendo el v83 §4.1 (`git fetch origin` y `git rebase origin/develop`).

## 1. Resumen ejecutivo

La spec frontend de `TS-105` está escrita y aprobada por el equipo, con sus nueve decisiones de §7 sin cambios. Los tests frontend están en rojo y commiteados, y Recharts 3.11.3 está instalado. En Jira, `ts-dash1.06` y `.07` están en `[x]`, con los comentarios `10216` y `10217`. **Lo siguiente es del equipo:** `ts-dash1.08`, el código frontend hasta verde. Después, `.09` (agente, review con C3).

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Spec | `docs/specs/frontend/TS-105.md`, sobre los marcos 39-43. Tipos y API (§3.1), formatos en `kpiTexts.ts` (§3.2), cabecera con el selector en la URL, sección «Indicadores», tarjeta y tendencia, resumen por reglas, pie, modal ⓘ, tabla responsive 390/768/1280 y 23 tests con su forma de ponerlos en rojo |
| Contraparte | `docs/specs/backend/TS-105.md` enlaza ya la spec frontend |
| Diseño | `ts101-dashboard-diseno.md` §8.3 corregido (drift de §5) |
| Recharts | `recharts@^3.3` instalado por el equipo: lockfile en 3.11.3 (`2fee472`) |
| Rojo | `src/test/kpis.ts` (dobles y API simulada por URL); `DashboardPage.test.tsx` (#1-8, 14 casos en rojo; los 21 de `TS-85`/`TS-95` siguen en verde); `KpiSection.test.tsx` (#9-16) e `IndicatorDialog.test.tsx` (#17-23), rojos al importar `KpiSection` |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** se aprueban las nueve propuestas de §7 de la spec frontend: la línea del periodo sale de la respuesta; Recharts directo, sin el `chart` de shadcn hasta las donas; textos de variación 0 y nula; «Ver todas» alterna con «Ver menos»; tendencia accesible con `role="img"`; plantillas del resumen; periodo inválido como mes; textos del modal; y el #1 de `TS-85` pasa a `toContainEqual`.

## 4. Trampas y hallazgos

1. **`cd` y rutas en los comandos de git:** el bloque `cd frontend && npm install …` seguido de `git add frontend/package.json` falla, porque desde `frontend/` esa ruta no existe. Los comandos de git se entregan siempre desde la raíz, y el `npm install` en una línea aparte con `(cd frontend && …)`.
2. **ESLint en el rojo:** los tests importan tipos de `dashboardApi.ts` que aún no existen, así que `typescript-eslint` da ~70 errores `no-unsafe-*` y uno de aserción innecesaria en `src/test/kpis.ts` (`as IndicatorId`). Desaparecen cuando el equipo escribe los tipos. No se quita la aserción.
3. **`getByText` solo mira los nodos de texto propios:** una frase con `<strong>` o un enlace dentro no la encuentra. Para eso está `conTexto()` en `src/test/kpis.ts`, que busca el elemento más interno con ese texto completo.
4. **`npm audit` tras instalar Recharts:** las 4 vulnerabilidades de producción son de follow-redirects, react-router y zod, previas. Ninguna llega con Recharts.

## 5. Drift detectado

- **Corregido:** el diseño §8.3 decía que el proyecto «ya usa» el componente de gráficas de shadcn. No existía (`components/ui/` sin `chart.tsx`, `recharts` sin instalar).
- Heredados del v84 §5: `DashboardProcessTest` #12 (`toContain` variádico), seeder con un solo usuario, `jira-key-map.md` desfasado y checklist de `TS-82` sin marcar.

## 6. Bloqueos y pendientes

- **Equipo:** `ts-dash1.08`. Orden recomendado: `dashboardApi.ts` (tipos, `fetchDashboardKpis`, `fetchIndicatorDetail`, `kpisQuery`), `kpiTexts.ts`, `KpiSection`/`KpiCard`/`TrendSparkline`, `IndicatorDialog` y, al final, `PeriodSelector`, la cabecera, el pie y los estados separados en `DashboardPage`. Revisión por pieza a 390 y 1280 px.
- **Equipo (del v84 §6, siguen abiertos):** dónde van los datos de staging con historia; el límite de la `due_date` editable; la tarea para `DashboardProcessTest` #12.
- ADR 8.5 y 11.5 siguen ABIERTOS. No bloquean.

## 7. Próximos pasos

1. **Equipo:** `ts-dash1.08` hasta que `npx vitest run src/routes/dashboard` quede en verde, con la cadena de `frontend/CLAUDE.md` §2 limpia.
2. **Agente:** `ts-dash1.09`, review con C3:
   - mutar el código de `.08` según la columna «Cómo se prueba que FALLA» de la spec §4;
   - comprobar `connectNulls={false}` leyendo el código;
   - tomar capturas con el navegador a 390, 768 y 1280 px, con un periodo con datos y otro sin ellos (spec §5).
3. **Equipo:** `ts-dash1.10`, PR a `develop` (título y cuerpo en español) con CI verde y comprobación en staging.

## 8. Cómo retomar el entorno

Sin cambios respecto al v81 §8, salvo la dependencia nueva: tras `git pull`, `npm ci` en `frontend/` para traer Recharts.
