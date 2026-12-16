# Handoff v84 — Track Studio

**Fecha:** 2026-12-16 · **Sprint:** fuera de sprint · **Capa(s):** backend, docs y Jira
**Foco de la sesión:** backend de `TS-105` completo: rojo (`ts-dash1.03`), verde (`ts-dash1.04`) y C3 con review (`ts-dash1.05`).

> **Rama:** `feature/TS-105-dashboard-kpis`. Antes del PR sigue valiendo el v83 §4.1 (`git fetch origin` y `git rebase origin/develop`).

## 1. Resumen ejecutivo

El backend de `TS-105` está implementado y probado: `app/Metrics/`, `GET /api/v1/dashboard/kpis` y `GET /api/v1/dashboard/indicators/{indicator}`. Suite en verde (1360 y 3 saltados, que ya estaban saltados), con Pint y Larastan limpios. Las 48 mutaciones de la C3 ponen en rojo al menos un test. Spec backend en `[x] implementada`. En Jira, `ts-dash1.03` a `.05` están en `[x]` y el comentario `10215` lleva el resultado. **Lo siguiente:** `ts-dash1.06`, la spec frontend.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Rojo | 67 tests: `tests/Unit/Metrics/{PeriodTest,IndicatorsTest,WrittenSummaryTest}.php`, `tests/Feature/{DashboardKpiTest,DashboardIndicatorTest}.php` y F12 en `ApiRouteProtectionTest`. Helpers «DeMetricas» en `tests/Pest.php` |
| Verde | Hecho por el agente a petición del equipo, sin registrarlo como excepción. `PeriodType`; en `app/Metrics/`: `Period`, los hechos, `StudioFactsReader`, `PeriodIndicator` (base común), los cuatro indicadores, `Indicators` y `WrittenSummary`. `DashboardMetricsService`, `ShowDashboardMetricsRequest`, dos controladores invocables, `DashboardKpisResource` e `IndicatorDetailResource`. La regla de atraso quedó en `DashboardService::isOverdue()` |
| C3 | 48 mutaciones con un script temporal que restaura cada archivo (comprobado con checksums). Tras reforzar los tests, las 48 ponen alguno en rojo |
| Spec | `TS-105.md`: constructores de los hechos, `WrittenSummary::pick()`, `read($now)`, helpers en `Pest.php` y registro del 2026-12-16 |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** el agente escribe el Green de `TS-105` backend, sin marcarlo como excepción. Comentarios mínimos, que expliquen el porqué y no citen specs ni decisiones.
2. **Del equipo:** el diff del Green se revisó visualmente y se aceptó; no se hace comprobación manual del backend en local.

## 4. Trampas y hallazgos

1. **Pest, `toContain` es variádico:** en `->not->toContain('*', "mensaje")` el mensaje cuenta como otra aguja y la negación nunca falla. Para afirmar «no contiene» con mensaje: `expect(str_contains($x, '*'))->toBeFalse("mensaje")`.
2. **Datasets de Pest:** se evalúan al cargar el archivo. Un `new Clase` o un `Enum::Case` que aún no existe tumba toda la suite en el rojo. Se usan cadenas o class-strings y se instancian dentro del test.
3. **Larastan:** un cierre de eager loading tipado como `Relation` no conoce `withTrashed()`. Se deja sin tipo, como en `CommentService`.
4. **Promedios:** con pocos datos «redondos», promediar valores ya redondeados da lo mismo. El test necesita un caso donde el redondeo mueva la media.

## 5. Drift detectado

- **Previo:** `DashboardProcessTest` #12 (`TS-95`) usa el `toContain` con mensaje del §4.1, así que no protege contra seleccionar `versions.*` ni contra cargar `analysis`. Pendiente de tarea aparte (anotado en el comentario de Jira `10215`).
- Heredados: el seeder solo crea un usuario (v83 §5); `jira-key-map.md` desfasado; checklist de `TS-82` sin marcar.

## 6. Bloqueos y pendientes

- **Equipo:** dónde van los datos de staging con historia (sin ellos, `ts-dash1.10` no comprueba nada).
- **Equipo:** confirmar el límite de la `due_date` editable (spec §3.2).
- **Equipo:** crear la tarea para el `DashboardProcessTest` #12.
- ADR 8.5 y 11.5 siguen ABIERTOS. No bloquean.

## 7. Próximos pasos

1. **Agente:** `ts-dash1.06`, la spec frontend de `TS-105` sobre los marcos 39-43 (`uDajU3zIBNlPk6a2ZKUgIc`, página `2162:12`; ids en el v83 §2). Lleva la tabla responsive 390/768/1280, el modal ⓘ con foco atrapado, Esc y foco de vuelta, la instalación de Recharts 3 y los huecos (`null`) de la tendencia semanal sin unirlos. El contrato de datos es `docs/specs/backend/TS-105.md` §3.4 y §3.5.
2. **Agente:** `ts-dash1.07`, los tests frontend en rojo. **Equipo:** `ts-dash1.08`. **Agente:** `ts-dash1.09`, review con C3.

## 8. Cómo retomar el entorno

Sin cambios respecto al v81 §8. Sail se levanta con `./vendor/bin/sail up -d` desde `backend/`.
