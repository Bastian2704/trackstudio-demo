# Handoff v90 — Track Studio

**Fecha:** 2026-12-21 · **Sprint:** fuera de sprint (roadmap de cierre, fase 1c) · **Capa(s):** Figma, backend (tests), docs y Jira
**Foco de la sesión:** `TS-106` (entregas y proyección): marcos de Figma, spec backend y tests backend en rojo (`ts-dash2.01` a `.03`).

> **Rama:** `feature/TS-106-dashboard-entregas`, creada desde `a5e3f82` (`TS-97`, #98). El rojo está commiteado (`70acafe`..`64a9de3`). La rama no tiene upstream: falta el push.

## 1. Resumen ejecutivo

`TS-106` tiene los marcos 44-50 y la spec backend aprobados por el equipo, y sus tests backend en rojo por la causa prevista. En Jira, `ts-dash2.01` a `.03` están en `[x]`; la historia sigue en «Por hacer». **Lo siguiente es del equipo:** `ts-dash2.04`, el código backend hasta verde.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Figma (`uDajU3zIBNlPk6a2ZKUgIc`, página `2162:12`) | Componentes en `2328:741` (Contador, Estado de la proyección). Marcos 44 `2329:740`, 45 `2329:1091`, 46 `2329:1380`, 47 `2329:1454`, 48 `2329:1487`, 49 `2329:1520`, 50 `2329:1553`/`2329:1565`/`2329:1574`; notas `2329:1582`-`2329:1588`. Los marcos anteriores no cambiaron |
| Spec backend | `docs/specs/backend/TS-106.md`: `DeliveryForecast`, `Deliveries`, `firstVerifiedOn` en `ProductionFact`, `GET /api/v1/dashboard/deliveries` y dos claves nuevas en `summary.urgent` |
| Enmienda | `docs/specs/backend/TS-105.md` §6: `summary.urgent` gana `state` y `estimated_finish`, y el modal de la proyección no lleva ruta propia |
| Rojo | `tests/Unit/Metrics/{DeliveryForecastTest,DeliveriesTest}.php`, `tests/Feature/DashboardDeliveriesTest.php`, F7 en `DashboardKpiTest` y F8 en `ApiRouteProtectionTest`. Helpers `produccionConAvance()` y `consultarEntregas()` en `tests/Pest.php` |
| Jira `TS-106` | Comentarios `10224` (ids de los marcos) y `10225` (spec y rojo); criterio nuevo del resumen «No llega» |

**Resultado del rojo:** de 142 casos en los archivos afectados (con `tests/Unit/Metrics` y `DashboardIndicatorTest`), 42 en rojo y 100 en verde. Los 42 fallan porque no existen la ruta, las clases `DeliveryForecast` y `Deliveries`, ni las claves `state` y `estimated_finish`. Pint pasa en los tests. **No se corrió la suite completa ni Larastan.**

## 3. Decisiones tomadas en esta sesión

Del equipo, al aprobar la spec (§7):

1. Los sencillos salen «Sin datos»: con una sola canción no hay ritmo que medir. El modal lo dice con un texto propio.
2. «Vencida» es un estado propio y gana siempre. Si hay datos, conserva su fin estimado.
3. Si no hay vencidas, el resumen avisa de la primera que «No llega». Se añadió como criterio en Jira.
4. El modal de la proyección no lleva ruta propia: sus datos vienen en la lista.
5. La fracción de día se redondea hacia arriba.

**Consecuencia de la 3:** el resumen de `TS-105` cambia de significado, así que backend y frontend de `TS-106` van en el mismo PR (spec §3.5).

## 4. Trampas y hallazgos

1. **Un caso nuevo nace en verde:** «no nombra a ninguna si todas llegan o no se sabe» (F7). Hoy no puede fallar, porque el resumen solo mira vencidas. Hay que probarlo con una mutación en la C3 (`.05`).
2. **Pint corre en Sail:** se ejecutó sin `--test` sobre los archivos de test, así que los formatea.
3. **Figma:** `query()` falla con caracteres no ASCII en el selector (por ejemplo, «ⓘ»). Se usa `findAllWithCriteria` y un filtro.
4. **GateGuard** bloquea también la primera escritura de cada archivo cuando van varias en paralelo: las demás sí se aplican.

## 5. Drift detectado

- `CLAUDE.md` §1 y §5 dan por ABIERTOS los ADR 8.5 y 11.5. El 8.5 está DECIDIDO desde el 2026-12-16 (lo aplica `TS-116`), y `roadmap-cierre.md` §1 da también por decidido el 11.5. Dueño: el ADR. Falta corregir `CLAUDE.md`.
- `ts-dash1.10` sigue sin marcar aunque `TS-105` está en «Listo».
- El `README.md` de `trackstudio-documentacion/Handoffs` no tenía la fila v71–v80, aunque los originales estaban archivados. Corregido con esta consolidación.
- El cambio sin commitear de `docs/specs/TS-55.md` que anotó el v89 §5 (la auditoría en la CI pasa a `TS-119`) ya no está en el árbol, en ningún commit ni en un stash. La línea 88 sigue diciendo «una Task aparte». Hay que rehacerlo; es una línea.
- Heredados: `DashboardProcessTest` #12, seeder con un solo usuario y checklist de `TS-82` (ver el consolidado v81–v90 §5).

## 6. Bloqueos y pendientes

- **Equipo:** `ts-dash2.04`. Quedó sin responder si lo escribe el equipo o el agente como excepción por tarea.
- **Equipo:** lo de Auth0 de `TS-97` (`HANDOFF_v89` §6): cambiar la Action después del despliegue en staging y hacer la comprobación `.09`.
- Los datos de staging con historia siguen sin decidirse. Sin ellos, `ts-dash2.10` tampoco comprueba nada útil.

## 7. Próximos pasos

1. **Equipo:** push de la rama y `ts-dash2.04`, en este orden: los dos enums y `DeliveryForecast`; `firstVerifiedOn` en `ProductionFact` y `Deliveries`; el lector, el servicio, el controlador, el resource y la ruta; y `urgent()` en `DashboardMetricsService`. Con la suite completa, Larastan y Pint limpios.
2. **Agente:** `ts-dash2.05`, review con C3 (la columna de mutaciones de la spec §4 y el caso de §4.1 de este handoff).
3. **Agente:** `ts-dash2.06`, spec frontend sobre los marcos 44-50, con la tabla responsive 390/768/1280; después, el rojo (`.07`).
4. **Fase 1, en paralelo:** `TS-56`, `TS-116` y `TS-83`. En la 1c, después va `TS-107`.

## 8. Cómo retomar el entorno

Sin cambios respecto al v85 §8. Los contenedores de Sail del proyecto quedaron levantados.
