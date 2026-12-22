# Handoff v92 — Track Studio

**Fecha:** 2026-12-22 · **Sprint:** 7 · **Capa(s):** backend / global
**Foco de la sesión:** `TS-107` («Para hoy» y «Sesiones»): marcos, spec, tests, Green y review del backend

## 1. Resumen ejecutivo

El backend de `TS-107` está implementado y revisado con C3, en la rama `feature/TS-107-dashboard-hoy-sesiones`. Suite: 1525 tests, 1522 en verde y 3 omitidos; Pint y Larastan sin errores. **El frontend no está empezado**: sigue `ts-dash3.06`. `TS-106` ya está en `develop` (#100).

## 2. Qué se hizo

- **Marcos 51-55** en Figma (página «TS-88 · Ampliación»), aprobados por el equipo.
- **`ts-dash3.02` (spec):** `docs/specs/backend/TS-107.md`, aprobada con sus seis propuestas.
- **`ts-dash3.03` y `.04`:** tests en rojo y Green. `GET /api/v1/dashboard/today`, `GET /api/v1/dashboard/sessions`, `footer.sessions` en `/kpis` y ampliación del `DemoSeeder`.
- **`ts-dash3.05` (review con C3):** 94 mutaciones. 90 murieron a la primera, 3 eran huecos de los tests, ya cubiertos, y 1 es equivalente (spec §6). Sin cambios en el código.

## 3. Decisiones tomadas en esta sesión

- **Las solicitudes de sesión se ordenan por la fecha de la sesión** (equipo): la de hoy no queda debajo de la del jueves.
- **Las seis propuestas de la spec §7** (equipo). Las que más se notan en pantalla: sin proporción si falta uno de los dos lados, y una solicitud de hoy cuya hora ya pasó no sale en la agenda.
- **S5 pide la proporción de espera solo a mitad de mes:** el día 1 casi no hay esperas cerradas en el periodo.
- **Jira no se actualiza** (equipo).

## 4. Trampas y hallazgos (lo que costó tiempo)

- **Eloquent no convierte la zona al guardar ni al filtrar:** escribe la hora tal cual. Una fecha en Guayaquil necesita `->utc()` antes de llegar a la consulta o al modelo.
- **Los helpers de Pest son globales entre archivos.** Un nombre repetido solo falla con la suite entera, no con el archivo suelto. Para verlo antes: `grep -rhoE "^(function \w+|const \w+)" tests | sort | uniq -d`.
- **Larastan falla con `Undefined constant LARAVEL_VERSION`** por su caché de resultados, no por el código. Se arregla con `sail php vendor/bin/phpstan clear-result-cache`.
- **`sail pint --dirty` no funciona:** no ve git dentro del contenedor. Hay que pasarle las rutas.
- **Mutaciones:** el método de v91 (cuatro copias en `/tmp` del contenedor, una base por copia) hace 74 en 42 segundos. Hay que borrar después las copias y las bases.

## 5. Drift detectado

- `HANDOFF_v91` no recoge el frontend de `TS-106` ni su fusión (#100): se hicieron después de escribirlo.
- En Jira, `ts-dash2.09` y `.10` de `TS-106` seguían sin marcar, igual que las de `TS-107`.
- Siguen pendientes los demás de `HANDOFF_v81-v90_consolidado.md` §5.

## 6. Bloqueos y pendientes

- **Equipo:** comprobar `TS-106` en staging.
- **Equipo:** si staging ya tiene los datos del `DemoSeeder`, hay que vaciarlos para ver los de `TS-107`. El seeder no duplica ni amplía.
- ADR 8.5 y 11.5 siguen ABIERTOS. Nada de esto es evidencia de RNF-03.

## 7. Próximos pasos

1. **Agente:** `ts-dash3.06`, `docs/specs/frontend/TS-107.md` sobre los marcos 51-55, con la tabla responsive 390/768/1280. El contrato está en la spec backend §3.5-§3.7.
2. **Agente:** `ts-dash3.07`, tests en rojo.
3. Green, review y PR a `develop` (`ts-dash3.08` a `.10`).

**Marcos** (archivo `uDajU3zIBNlPk6a2ZKUgIc`): 51 escritorio `2338:1017`; 52 móvil `2338:1367`; 53 con más de 8 pendientes `2338:1791`; 54 «Para hoy» cargando `2338:1805`, con error `2338:1815` y vacío `2338:1827`; 55 «Sesiones» cargando `2338:1843`, con error `2338:1853` y vacío `2338:1886`. Notas: `2338:1887` a `2338:1891`. Componentes: `2337:1018`.

**Para la spec frontend:** la lista de pendientes llega entera y la pantalla muestra 8 y «Ver todos (N)». El selector de periodo solo cambia las esperas, las horas de estudio y la asistencia.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios respecto a `HANDOFF_v91` §8.
