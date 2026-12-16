# Handoff v83 — Track Studio

**Fecha:** 2026-12-16 · **Sprint:** fuera de sprint · **Capa(s):** Figma, docs y Jira
**Foco de la sesión:** `TS-105`: marcos de Figma (`ts-dash1.01`) y spec backend (`ts-dash1.02`), los dos aprobados por el equipo.

> **Rama:** `feature/TS-105-dashboard-kpis`. `TS-101` ya está en `develop` (PR #93) **con merge normal, no squash**: el `rebase --onto` del v82 §4.1 ya no hace falta. Ver §4.1.

## 1. Resumen ejecutivo

`TS-105` tiene marcos aprobados (39-43 en la página «TS-88 · Ampliación») y spec backend aprobada (`docs/specs/backend/TS-105.md`), con la enmienda anotada en `TS-95.md`. En Jira están marcados `ts-dash1.01` y `ts-dash1.02`. **Lo siguiente:** `ts-dash1.03`, los 20 tests backend en rojo de la spec §4 (U1-U8, F1-F12), que escribe el agente y corre en Sail.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Figma (`uDajU3zIBNlPk6a2ZKUgIc`, página `2162:12`) | Componentes en `2293:548`: «Botón ⓘ del indicador» `2293:559`, «Selector de periodo» `2293:570` (opciones de 45 px), «Tarjeta KPI» `2293:612` (Mejora, Empeora, Sin datos). Marcos 39 escritorio `2294:559`, 40 móvil `2295:618`, 41-42 modales `2296:752` y `2296:788`, 43 estados `2296:824`/`2296:860`/`2296:877`, notas `2296:944`-`2296:948`. Textos ya en las unidades aprobadas («31,4 h», «▲ 5,4 h», «▲ 20 pts») |
| Spec backend | `docs/specs/backend/TS-105.md`: `app/Metrics/` (`Period`, `StudioFactsReader`, cuatro indicadores, `Indicators::all()`), `GET /api/v1/dashboard/kpis` y `GET /api/v1/dashboard/indicators/{indicator}`, 20 tests con su forma de romperlos. §7: siete decisiones aprobadas |
| Enmienda | `TS-95.md` §6: los KPIs cuentan cada canción en el periodo de su primera aprobación; `process` no cambia |
| Revisión extra (pedida por el equipo) | `songs_total` en `summary.urgent`; producciones sin canciones en «a tiempo» (U3 rehecho); F9 reescrito; regla `toEqual` por `json_encode(26.0) = 26`; filtro de `verified_at` nulo; límites conocidos ampliados (`due_date` editable); ⓘ de la proyección a `TS-106` |
| Jira `TS-105` | Comentario `10214` (ids de marcos y dos decisiones); checklist `ts-dash1.01` y `.02` en [x] |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** el pie cuenta solo las entradas de los KPIs; el resumen nombra solo producciones vencidas («No llega» llega con `TS-106`).
2. **Del equipo:** las siete propuestas de la spec §7 (unidades, variación en puntos, mes por defecto, 404, lista entera, previo 0 = 100 %, todas las decisiones en respuesta).

## 4. Trampas y hallazgos

1. **Rama:** el v82 suponía squash, pero `develop` contiene la punta de `feature/TS-101-dashboard-indicadores`. Un `git rebase origin/develop` solo reaplica los commits de `TS-105`, y el push sigue siendo fast-forward porque el upstream apunta a la punta de `TS-101`.
2. **JSON:** PHP escribe `26.0` como `26`. Los tests comparan horas y cambios con `toEqual`.
3. **Figma:** sin variables ni estilos locales (hex fijos). `resize()` fija los dos ejes: en diálogos, `primaryAxisSizingMode='AUTO'` después. Los frames de auto layout nuevos traen relleno blanco: `fills=[]`.

### 4.1 Antes de abrir el PR de `TS-105`

```bash
git fetch origin
git rebase origin/develop
```

## 5. Drift detectado

- **El seeder solo crea un usuario** (D6.8 pide un seeder de dev/staging): en staging los KPIs saldrían «—» y las tendencias vacías, y `ts-dash1.10` no comprobaría nada. Pendiente de decisión del equipo: dentro de `TS-105` o en tarea aparte. Es código del equipo.
- Heredado del v82: `jira-key-map.md` desfasado; checklist de `TS-82` sin marcar.

## 6. Bloqueos y pendientes

- **Equipo:** decidir dónde van los datos de staging con historia (§5).
- **Equipo:** confirmar que acepta el límite de la `due_date` editable (spec §3.2): mover la fecha después de entregar reescribe periodos cerrados.
- ADR 8.5 y 11.5 siguen ABIERTOS. No bloquean.

## 7. Próximos pasos

1. **Agente:** `ts-dash1.03`, tests en rojo: `tests/Unit/Metrics/{PeriodTest,IndicatorsTest,WrittenSummaryTest}.php`, `tests/Feature/{DashboardKpiTest,DashboardIndicatorTest}.php` y la ampliación de `ApiRouteProtectionTest`. «Ahora» congelado en `2026-12-14T15:42:00Z`. Correrlos en Sail y mostrar el rojo.
2. **Equipo:** Green (`ts-dash1.04`), con Larastan y Pint limpios. **Agente:** C3 y review (`ts-dash1.05`).
3. **Agente:** spec frontend (`ts-dash1.06`) sobre los marcos 39-43, con tabla responsive 390/768/1280 y la nota de los huecos de la tendencia semanal.

## 8. Cómo retomar el entorno

Sin cambios respecto al v81 §8.
