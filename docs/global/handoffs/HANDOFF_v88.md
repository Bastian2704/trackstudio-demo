# Handoff v88 — Track Studio

**Fecha:** 2026-12-16 · **Sprint:** fuera de sprint · **Capa(s):** backend, frontend y docs
**Foco de la sesión:** atender la review del PR de `TS-105` (tres observaciones).

> **Rama:** `feature/TS-105-dashboard-kpis`. Antes de actualizar el PR sigue valiendo el v83 §4.1 (`git fetch origin` y `git rebase origin/develop`).

## 1. Resumen ejecutivo

Las tres observaciones de la review eran ciertas, y ninguna era un bug: el código hacía lo que decía la spec. Se enmendaron las specs, se escribieron los tests en rojo y luego el Green, que escribió el agente porque el equipo se lo pidió para esta tarea. Todo está commiteado en cinco commits (`2899dc5`..`5d61aa1`). **Lo siguiente es del equipo:** hacer push y responder los tres hilos del PR.

## 2. Qué se hizo

| Observación | Respuesta |
| --- | --- |
| Dos criterios de «terminada»: los KPIs cuentan la primera aprobación y «Ojo con…» mira el estado de hoy | Se mantiene la regla. El «Qué mide» de entregas, aprobadas sin cambios y cambios por canción ahora avisa que cuenta la primera aprobación aunque la canción se reabra (spec frontend §3.9) |
| Dos tiempos de respuesta en la misma página | El `dt` de «Proceso» pasa a «Respuesta media del artista, desde el inicio», y el «Qué mide» del KPI dice que solo cuenta el periodo (spec frontend §3.8 y §3.9, y registro de `TS-95`) |
| `App\Metrics` dependía de `App\Services` | La regla de atraso pasa a `ProductionFact::isOverdue()`. `StudioFactsReader` y `DashboardService` la usan desde ahí. Un arch test (U9, `tests/Unit/Metrics/LayersTest.php`) impide volver atrás |

Tests: el #24 es nuevo, y cambian el #17, el #23 y el #5 de `TS-95`. U9 es nuevo. Todos estuvieron en rojo por la causa prevista.

Cadena:
- **Backend (Sail):** Pint y PHPStan pasan sin errores. Pest: 1366 pasan y 3 se saltan, de 1369.
- **Frontend:** format OK, lint con 0 errores (los 4 avisos de `TS-58`), 971 de 971 tests y build OK.

## 3. Decisiones tomadas en esta sesión

1. Las cifras no se unifican: cada una se nombra (decisión del equipo). Cambiar el cálculo de «Proceso» rompería el contrato de `TS-95`.
2. El Green lo escribió el agente a petición del equipo, sin registrarlo como excepción en las specs.

## 4. Trampas y hallazgos

1. **`main.redirect.test.tsx`** superó el límite de 5 s una vez en la suite completa. Pasó solo y al repetir la suite. Si se repite en CI, conviene mirarlo aparte.
2. **Arch tests:** `pestphp/pest-plugin-arch` ya está instalado, y `arch()->expect(...)->not->toUse(...)` funciona sin configurar nada. U9 es el primer arch test del repo.

## 5. Drift detectado

- Ninguno nuevo.

## 6. Bloqueos y pendientes

- **Equipo:** push de la rama y respuesta a los tres hilos del PR. Los textos están en la conversación de esta sesión y resumidos en §2.
- Sigue pendiente `ts-dash1.10` (CI verde y comprobación en staging).
- `TS-111` (análisis del bundle) y los pendientes del v84 §6 y del v85 §6 siguen abiertos.

## 7. Próximos pasos

1. **Equipo:** push, respuestas en el PR y cerrar `ts-dash1.10`.
2. **Después:** `TS-106`..`TS-109`, cada una con su marco en Figma antes de la spec frontend.

## 8. Cómo retomar el entorno

Sin cambios respecto al v85 §8.
