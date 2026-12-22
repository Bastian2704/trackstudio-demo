# Handoff consolidado v81–v90 — Track Studio

**Periodo:** 2026-12-14 → 2026-12-21 · **Sprint:** fuera de sprint (roadmap de cierre) · **Capa(s):** backend / frontend / diseño (Figma) / global
**Qué es:** la unificación de `HANDOFF_v81.md` a `HANDOFF_v90.md` que pide la regla 9 de `PLANTILLA-HANDOFF.md`. Contiene **solo** lo de esos diez. El estado posterior está en `HANDOFF_v91.md` y siguientes.

> Escrito el 2026-12-21, en la sesión de v90. Los originales v81–v90 se archivan en [`trackstudio-documentacion/Handoffs`](https://github.com/Cheboy04/trackstudio-documentacion/tree/main/Handoffs). Cuando un dato de aquí choque con un handoff posterior, **manda el posterior**.

---

## 1. Resumen ejecutivo

- **`TS-101`:** el dashboard nuevo del productor, con su módulo de indicadores, tiene diseño aprobado y cinco historias en Jira (`TS-105`..`TS-109`) (v81, v82).
- **`TS-105`** (base, KPIs, resumen y modal ⓘ): completa, de Figma a la review del PR, y fusionada en `develop` (`8fa6919`) (v83–v88).
- **`TS-97`** (rol `artista` solo desde una invitación): frontend fusionado (`a5e3f82`, #98). Falta la Action de Auth0, que es del equipo (v89).
- **`TS-106`** (entregas y proyección): marcos y spec backend aprobados, tests backend en rojo. Sigue el Green (v90).

## 2. Qué se hizo (cronología)

| v | Fecha | Foco | Resultado |
|---|---|---|---|
| v81 | 12-14 | `TS-101`: diseño | `docs/backlog/ts101-dashboard-diseno.md` aprobado, desde el boceto v6 |
| v82 | 12-14 | Alta en Jira | `TS-105`..`TS-109` bajo `TS-4`; veto levantado en `CLAUDE.md` §5 y `roadmap.md`; `TS-101` en «Listo» |
| v83 | 12-16 | `TS-105`: Figma y spec backend | Marcos 39-43 (`2294:559` y siguientes); spec aprobada; enmienda en `TS-95.md` |
| v84 | 12-16 | `TS-105`: backend | 67 tests, Green del agente y 48 mutaciones. Suite: 1360 |
| v85 | 12-16 | `TS-105`: spec frontend y rojo | Nueve decisiones aprobadas; Recharts 3.11.3 |
| v86 | 12-16 | `TS-105`: Green frontend | 966 tests |
| v87 | 12-16 | `TS-105`: C3 frontend | 56 mutaciones, 55 muertas y una equivalente; capturas a 390/768/1280; se crea `TS-111` |
| v88 | 12-16 | `TS-105`: review del PR | Tres observaciones atendidas; primer arch test (U9). Backend 1366, frontend 971 |
| v89 | 12-21 | `TS-97` | Spec, rojo, Green del agente, C3 y enmienda tras la review. Frontend 975. `TS-55` (#97) no tuvo handoff propio |
| v90 | 12-21 | `TS-106`: Figma, spec backend y rojo | Marcos 44-50 (`2329:*`); 42 casos en rojo. Este consolidado |

## 3. Decisiones vigentes (con su documento dueño)

**Dashboard (`ts101-dashboard-diseno.md`)**
- Es del productor. Una clase por indicador en `backend/app/Metrics/` y una ruta por sección. Sin tablas nuevas ni cierres de periodo guardados (I8).
- El detalle va en un modal ⓘ. Lenguaje directo, en tú.
- La página nueva sustituye a `/dashboard` y crece por pasos; lo viejo queda al final hasta `TS-109`.
- Los pendientes son automáticos. La cuota de almacenamiento es de 100 GB. Gráficos con Recharts 3.

**`TS-105` (specs backend y frontend `TS-105.md`)**
- Los KPIs cuentan cada canción en el periodo de su **primera aprobación**; el resumen y «Proceso» miran el estado de hoy. Las cifras no se unifican: cada una se nombra (v88).
- `App\Metrics` no depende de `App\Services`: lo vigila `LayersTest` (U9). La regla de atraso es `ProductionFact::isOverdue()` (v88).
- `finalFocus` se mantiene en el modal por Safari, aunque en jsdom sea redundante (v87).

**`TS-106` (spec backend `TS-106.md` §7)**
- Los sencillos salen «Sin datos»; «Vencida» es un estado propio; sin vencidas, el resumen avisa de la primera que «No llega»; el modal no lleva ruta propia; la fracción de día sube.
- Backend y frontend van en el mismo PR (v90).

**`TS-97` (spec frontend `TS-97.md`)**
- Se manda el marcador fijo `ts_invitation: '1'`, nunca el token. El gate débil de la Action es un riesgo residual aceptado.
- Una cuenta con sesión y sin rol ve «Activa tu acceso», sin redirección automática.
- La Action se cambia **después** de desplegar el frontend: al revés, los invitados entran sin rol.

**Proceso**
- El agente escribió el Green de `TS-105` y `TS-97` a petición del equipo. Es por tarea, no una regla nueva.
- Commits y PR sin trailers de autoría (`reglas-git.md` §3).

## 4. Trampas y hallazgos útiles

**Backend**
- **`toContain` de Pest es variádico:** `->not->toContain('*', "mensaje")` nunca falla. Usa `str_contains` con `toBeFalse("mensaje")` (v84).
- **Los datasets se evalúan al cargar:** una clase o un enum que aún no existe tumba la suite. Usa cadenas (v84).
- **JSON:** PHP escribe `26.0` como `26`; compara con `toEqual` (v83).
- **Larastan:** un cierre de eager loading tipado como `Relation` no conoce `withTrashed()` (v84).
- **Promedios:** el test necesita un caso donde redondear antes mueva la media (v84).
- **`productions` no tiene estado ni fecha de fin:** se derivan de las aprobaciones (v81).
- **El audio borrado sigue en S3:** la API no tiene `s3:DeleteObject`, así que el almacenamiento mostrado se queda corto (v81).

**Frontend**
- **`getByText` solo mira nodos de texto propios:** usa `conTexto()` de `src/test/kpis.ts` (v85).
- **ESLint en el rojo** da errores `no-unsafe-*` por tipos que aún no existen: se van con el Green (v85).
- **Base UI devuelve el foco en el siguiente frame:** espera con `waitFor` tras cada `Tab` (v86).
- **Los `console.warn` no salen en Vitest:** escribe a un archivo para depurar (v86).
- **Arnés de capturas:** alias de `vitest` a un stub, y un parámetro de búsqueda distinto por caso (v87).
- **`main.redirect.test.tsx`** superó una vez el límite de 5 s en la suite completa (v88).

**Figma**
- Sin variables ni estilos. Tras `resize()`, repón `primaryAxisSizingMode='AUTO'`; los frames nuevos traen relleno blanco (v83).
- `query()` falla con caracteres no ASCII (v90).

**Herramientas y git**
- Los comandos de git van desde la raíz, y `npm` en un subshell aparte (v85).
- Mutaciones: con un script de Python que restaure en un `finally`; una función `run` en zsh perdía la salida (v89).
- Comprueba la rama antes de commitear: los commits de `TS-97` cayeron en el `develop` local (v89).
- GateGuard pide datos antes de la primera escritura de cada archivo (v81, v90).

## 5. Drift: estado al cerrar v90

| Drift | Dueño | Estado |
| --- | --- | --- |
| `CLAUDE.md` §1 y §5 dan por ABIERTOS los ADR 8.5 y 11.5 | ADR; corregir `CLAUDE.md` | Pendiente (v90) |
| `ts-dash1.10` sin marcar con `TS-105` en «Listo» | Equipo | Pendiente (v90) |
| `DashboardProcessTest` #12 usa el `toContain` variádico y no protege | Tarea aparte | Pendiente (v84) |
| El seeder solo crea un usuario: sin historia, los KPIs de staging salen vacíos | Equipo | Pendiente (v83) |
| HU-20 §3.3 dice que «Continuar» lleva a `/me`; el código lleva a `/producciones` | Spec `HU-20` | Pendiente (v89) |
| `docs/specs/TS-55.md` línea 88 dice «una Task aparte»; debe decir `TS-119`. El cambio se perdió sin commitear | Spec `TS-55` | Pendiente (v90) |
| `jira-key-map.md` desfasado; checklist de `TS-82` sin marcar | `TS-118` / equipo | Sin comprobar desde v84 |
| Diseño §8.3 daba por instalado el `chart` de shadcn | Diseño de `TS-101` | Resuelto (v85) |

## 6. Bloqueos y pendientes al cerrar v90

- **`TS-106`:** `ts-dash2.04` (Green backend) y lo que sigue. Falta decidir si lo escribe el equipo o el agente.
- **`TS-97` (equipo):** la Action de Auth0 según la spec §3.3, la comprobación `.09` y quitar a mano el rol a quien lo recibió sin invitación.
- **Decisiones del equipo:** datos de staging con historia; límite de la `due_date` editable (`TS-105` backend §3.2); tarea para `DashboardProcessTest` #12.
- **`TS-111`** (análisis del bundle de 1,38 MB): no bloquea.

## 7. Próximos pasos (tal como quedaron en v90)

1. **Equipo:** push de `feature/TS-106-dashboard-entregas` y `ts-dash2.04`, en este orden: los dos enums y `DeliveryForecast`; `firstVerifiedOn` y `Deliveries`; el lector, el servicio, el controlador, el resource y la ruta; `urgent()`.
2. **Agente:** `ts-dash2.05`, review con C3. Incluye mutar «no nombra a ninguna si todas llegan o no se sabe», que nació en verde.
3. **Agente:** `ts-dash2.06` (spec frontend sobre los marcos 44-50) y `.07` (rojo).
4. **Fase 1, en paralelo:** `TS-56`, `TS-116` y `TS-83`. En la 1c, después va `TS-107`.

## 8. Huecos de handoffs

`TS-55` se fusionó (`bf5a9ee`, #97) sin handoff propio (v89).

## 9. Cómo retomar el entorno (referencia de v81–v90)

```fish
cd frontend && npm ci && npx vitest run --maxWorkers=2 && npm run format:check && npm run build && cd ..
cd backend
./vendor/bin/sail up -d
./vendor/bin/sail pest
```

- `npm ci` es necesario tras el v85: trae Recharts.
- **Bocetos del dashboard:** `.superpowers/brainstorm/71867-1797264551/content/`, fuera de git.

## 10. Regla

Cada 10 handoffs, crear uno nuevo que unifique los 10 previos y nada más. **La próxima consolidación toca al cerrar v100 y cubre v91–v100.**
