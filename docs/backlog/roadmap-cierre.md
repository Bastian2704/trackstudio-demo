# Roadmap de cierre — Track Studio

**Preparado:** 2026-12-16 · **Actualizado:** 2026-12-16, con las decisiones del equipo (§2) · **Sustituye a:** nada. Continúa `roadmap.md` después del S6, que cerró el 2026-12-11.
**Objetivo:** liberar el R3 en producción, cerrar HU-24..HU-26 y HU-28 con evidencia, y entregar la documentación final.

> Las fechas son una propuesta: se ajustan cuando el equipo fije la fecha de la defensa. Los feriados (24–25 dic y 31 dic–1 ene) no tienen trabajo planificado.

## 1. Estado de partida (2026-12-16)

- **Baseline:** 24 de 28 HU en Listo (unos 82 de 92 SP). Faltan HU-24, HU-25, HU-26 (`TS-35`..`TS-37`) y HU-28 (`TS-39`).
- **CI de `develop`:** 1293 pruebas de backend y 894 de frontend en verde (2026-12-14, antes de `TS-105`).
- **`main`:** solo tiene el ensayo de `TS-38`; `develop` va más de 225 commits por delante.
- **Dashboard nuevo:** `TS-105` fusionado en `develop` (`8fa6919`). Faltan `TS-106`..`TS-109`.
- **ADR:** 3.7, 5.8, 8.5, 11.3, 11.4 y 11.5 decididos el 2026-12-16. Siguen 1.6 (PARCIAL: falta el criterio 6, Figma) y 7.10 (PARCIAL, se cierra en la aceptación).

## 2. Decisiones del equipo (2026-12-16)

| Tema | Decisión | Dónde queda |
|---|---|---|
| ADR 8.5 (rate limiting) | Se aplica antes del R3: throttle de Laravel por usuario, con un límite más estricto en la firma de subidas y respuesta 429 `RATE_LIMITED` | ADR 8.5 · `TS-116` bloquea `TS-110` |
| ADR 5.8 (estado global) | Sin librería de estado global: TanStack Query y estado local | ADR 5.8 |
| ADR 3.7 (`trace_id`) | Solo backend | ADR 3.7 |
| Alcance del R3 | El R3 **espera a `TS-106`..`TS-109`** e incluye `TS-83` | `TS-106`..`TS-109` y `TS-83` bloquean `TS-110` |
| `TS-59`, `TS-57` y `TS-58` | Fuera del R3 | §5 |
| ADR 11.4 y 11.5 | Plan ligero aprobado; cobertura medida sin umbral | ADR D11.5 · `TS-112`, `TS-113` |
| ADR 11.3 (E2E) | Playwright contra staging; sus recorridos miden también RNF-03 en la interfaz | ADR 11.3 · `TS-113`, `TS-114` |

## 3. Tareas nuevas (creadas el 2026-12-16)

| Jira | Tarea | Épica | Bloquea a |
|---|---|---|---|
| `TS-110` | Release R3: promover `develop` a `main` | TS-1 | `TS-115`, `TS-39` |
| `TS-112` | Cobertura de código en el CI | TS-10 | `TS-114` |
| `TS-113` | Cerrar ADR 11.5 y medir RNF-03 y RNF-07 | TS-10 | `TS-117` |
| `TS-114` | Catálogo de pruebas de caja negra y caja blanca | TS-10 | `TS-117` |
| `TS-115` | Guion y registro de la aceptación con el productor | TS-10 | `TS-117`, `TS-39` |
| `TS-116` | Aplicar el rate limiting (ADR 8.5) | TS-1 | `TS-110` |
| `TS-117` | Actualizar la tesis: pruebas, stack y diagramas | TS-11 | `TS-39` |
| `TS-118` | Higiene de Jira y del repo | TS-10 | — |

**Bloquean `TS-110`:** `TS-55`, `TS-56`, `TS-63`, `TS-83`, `TS-97`, `TS-104`, `TS-106`, `TS-107`, `TS-108`, `TS-109` y `TS-116`.

## 4. Fases

| Fase | Fechas | Tareas | Quién | Sale cuando |
|---|---|---|---|---|
| **0. Orden** | 16–18 dic | `TS-118` | Agente prepara · Equipo aprueba | Jira y repo sin drift |
| **1. Seguridad antes de producción** | 17–30 dic | `TS-55` → `TS-97` → `TS-56` → `TS-116` → `TS-83` | Agente: spec y rojo · Equipo: Green | Todas en `develop` con CI en verde |
| **1b. Infra de producción** *(en paralelo)* | 17–30 dic | `TS-63` (DNS) y `TS-104` (productor en Auth0) | Equipo (regla 6) | El dominio de producción responde y el productor entra |
| **1c. Dashboard** *(en paralelo)* | 17 dic–6 ene | `TS-106` → `TS-107` → `TS-108` → `TS-109`. Cada una: Figma, spec, rojo, Green y C3 | Agente y equipo | Las cuatro en `develop` |
| **2. Calidad y evidencia** | 21 dic–6 ene | `TS-112` → `TS-35`..`TS-37` puestas al día a S6 (PRs #53–#55) → `TS-113` (curl, Playwright y Lighthouse) → `TS-114` | Agente: documentos y spec · Equipo: CI y merge | Cobertura, RNF y catálogo registrados |
| **3. Release R3** | 7–8 ene | `TS-110` → `TS-98` | Agente: checklist y comandos · Equipo: ejecuta | Producción sirve `main`; humo y uptime en verde |
| **4. Aceptación** | 9–13 ene | `TS-115`; cierre de `TS-35`..`TS-37` | Equipo con el productor; agente: guion | Registro de aceptación y flujo en menos de 10 min |
| **5. Documentación final** | 12–20 ene | `TS-117` → `TS-39` | Agente y equipo | Tesis entregada; HU-28 en Listo |

**Riesgo principal:** el dashboard (1c) es el camino crítico. `TS-105` tomó unos 3 días con su revisión. Si cada historia siguiente tarda lo mismo, las cuatro terminan hacia el 6 de enero. Si una se alarga, se mueve todo lo que va detrás del R3. El corte de mitad de camino es el **30 de diciembre**: si para entonces no están `TS-106` y `TS-107`, el equipo decide si mantiene la espera.

## 5. Diagrama

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes 2026-12-24,2026-12-25,2026-12-31,2027-01-01
    section 0. Decisiones
    TS-118                          :f0, 2026-12-16, 3d
    section 1. Seguridad
    TS-55                           :f1a, 2026-12-17, 1d
    TS-97                           :f1b, after f1a, 2d
    TS-56                           :f1c, after f1b, 3d
    TS-116                          :f1e, after f1c, 2d
    TS-83                           :f1f, after f1e, 1d
    section 1b. Infra (equipo)
    TS-63 y TS-104                  :f1d, 2026-12-17, 10d
    section 1c. Dashboard
    TS-106                          :d1, 2026-12-17, 3d
    TS-107                          :d2, after d1, 3d
    TS-108                          :d3, after d2, 3d
    TS-109                          :d4, after d3, 3d
    section 2. Calidad
    TS-112 cobertura                :f2a, 2026-12-21, 2d
    TS-35..37 al día (PRs 53–55)    :f2b, after f2a, 3d
    TS-113 RNF                      :f2c, 2026-12-29, 3d
    TS-114 catálogo                 :f2d, after f2b, 3d
    section 3. Release
    TS-110 y TS-98                  :crit, f3, 2027-01-07, 2d
    section 4. Aceptación
    TS-115 con el productor         :crit, f4, after f3, 3d
    section 5. Documentación
    TS-117 y TS-39                  :f5, 2027-01-12, 7d
```

## 6. Fuera de este roadmap

- `TS-59` (la primera petición sale sin token), `TS-57` y `TS-58`: fuera del R3 por decisión del equipo. Quedan en el backlog.
- `TS-80` (Mi perfil): candidata sin aprobar.
- `TS-111` (análisis del bundle): entra si hay hueco. No bloquea.
- Dashboard del artista, tiempo real, purga del audio borrado y el resto de lo vetado en `CLAUDE.md` §5.
