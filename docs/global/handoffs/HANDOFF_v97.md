# Handoff v97 — Track Studio

**Fecha:** 2026-12-28 · **Sprint:** 7 · **Capa(s):** backend / global
**Foco de la sesión:** `TS-109` (qué produces y estudio): marcos, spec, tests y código del backend

## 1. Resumen ejecutivo

El backend de `TS-109` está terminado y commiteado en `feature/TS-109-dashboard-estudio`: 1612 tests en verde y 3 omitidos, con Larastan y Pint limpios. Los marcos 63 a 67 están aprobados. Falta todo el frontend, que empieza por su spec. **La rama no se puede desplegar todavía:** la página actual del dashboard falla con este backend (§4).

## 2. Qué se hizo

- **Figma** (página «TS-88 · Ampliación»): 63 escritorio, 64 móvil, 65 «Qué ocupa más» por artista, 66 carga, error y vacío, 67 la tabla al abrirla (carga y error). Los identificadores están en la cabecera de la spec.
- **Backend** (`docs/specs/backend/TS-109.md`, implementada): `GET /api/v1/dashboard/production-mix`, `GET /api/v1/dashboard/studio` y `GET /api/v1/dashboard` solo con `process`.
- **`DemoSeeder`:** un sencillo y un álbum terminados, audio borrado, una subida fallida y artistas en los estados que faltaban.
- **C3:** 36 mutaciones, todas detectadas.
- **Jira:** solo se ha leído. La checklist y el estado de `TS-109` siguen sin actualizar: están hechos `ts-dash5.01` a `ts-dash5.05`.

## 3. Decisiones tomadas en esta sesión

Todas del equipo, el 2026-12-28, y registradas en la spec backend §7 y en `docs/backlog/ts101-dashboard-diseno.md`:

- Lo que mostraban las tarjetas de `TS-85` y no recoge «Estudio», y «Actividad reciente», se retiran sin sustituto.
- «Todas las producciones» (la tabla de `TS-95`) queda plegada y **pide sus datos al abrirse**, así que su cabecera no dice cuántas hay.
- **«Sin invitar»** es un grupo aparte: el alta de un artista no manda el correo.
- **Las subidas fallidas no suman** en el espacio usado ni salen en la barra: van en su línea, «hasta N».
- Los ajustes a las secciones ya entregadas van en **una sola tarea aparte**, después de `TS-109`. La crea el equipo en Jira.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **`DashboardPage` lee claves que `GET /dashboard` ya no envía** (`artists`, `productions`, `songs`, `versions`, `recent_versions`). Las dos capas van en el mismo PR.
- **`pest --parallel` no arranca en este proyecto** (`ExceptionHandler is not instantiable`). La suite se puede repartir en varios procesos si cada uno usa su propia base, con `DB_DATABASE` en el entorno: en cuatro partes tardó 1 min 42 s.
- **Una pendiente de más de 20 minutos cuenta como fallida.** Cambiar `fallida` por `pendiente` en un dato antiguo no altera ninguna cifra: esa mutación no prueba nada.
- **Figma:** al clonar una variante se pierde el enlace de su texto con la propiedad del componente, y las instancias muestran el valor por defecto. Hay que volver a poner `componentPropertyReferences`.

## 5. Drift detectado

Sigue sin corregir lo de `HANDOFF_v96` §5. Nada nuevo.

## 6. Bloqueos y pendientes

- `TS-109` bloquea `TS-110` (R3).
- **Equipo:** comprobar `TS-106`, `TS-107` y `TS-108` en staging, con sesión real y en un teléfono. Las rutas nuevas de `TS-109` tampoco se han visto con una sesión real.
- **Equipo:** renovar los datos de demostración (`HANDOFF_v95` §8). Sin eso no aparecen los nuevos.
- **Equipo:** crear en Jira la tarea de ajustes del dashboard. Recoge el pendiente de `isError` de `HANDOFF_v94` §6 en KPIs y Entregas. El foco de teclado de «Entregas» sigue sin tarea.

## 7. Próximos pasos

1. **Spec frontend de `TS-109`** (`ts-dash5.06`) y su aprobación. Tiene que incluir:
   - la tabla responsive 390 / 768 / 1280;
   - `DonutChart` con la cabecera oculta configurable: hoy dice siempre «Versiones» y aquí son «Producciones»;
   - la tabla plegada, con su petición al abrirla y sus estados;
   - en esa tabla, «Rondas» pasa a «Cambios» y «Atrasada» a «Vencida»;
   - la retirada de `StatCard`, «Actividad reciente» y los tipos que sobren.
2. Tests frontend en rojo (`ts-dash5.07`).
3. Código (`ts-dash5.08`), review con C3 (`ts-dash5.09`) y PR a `develop` (`ts-dash5.10`).

## 8. Cómo retomar el entorno (si cambió)

Sin cambios. Los contenedores de Sail están parados: `./vendor/bin/sail up -d` en `backend/`.
