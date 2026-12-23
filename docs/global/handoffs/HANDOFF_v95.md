# Handoff v95 — Track Studio

**Fecha:** 2026-12-22 · **Sprint:** 7 · **Capa(s):** backend / global
**Foco de la sesión:** `TS-108` (revisiones y calidad del audio): marcos, spec y backend

## 1. Resumen ejecutivo

El backend de `TS-108` está terminado y commiteado en `feature/TS-108-dashboard-calidad`: 1568 tests en verde y 3 omitidos, con Larastan y Pint limpios. Los marcos 56-62 de Figma están aprobados. Falta todo el frontend, que empieza por su spec. No hay PR abierto ni se ha comprobado nada en el navegador.

## 2. Qué se hizo

- **Figma** (página «TS-88 · Ampliación»): 56 escritorio, 57 móvil, 58 sin problemas, 59 carga, error y vacío, 60 hover de las donas, 61 tooltip de la tendencia y 62 modal ⓘ con los 6 valores.
- **Spec backend** (`docs/specs/backend/TS-108.md`): aprobada e implementada.
- **Backend:** `GET /api/v1/dashboard/quality`, `footer.comments` en `/kpis` y `DemoSeeder` con análisis, masters y comentarios. `ANALYSIS_SUMMARY_SQL` vive ahora en `TechnicalCheck`.
- **C3:** 12 mutaciones, todas detectadas.
- **Enmienda de `TS-105`** (`docs/specs/frontend/TS-105.md` §3.5 y §3.9, tests #25 y #26): la tendencia de los KPIs enseña sus valores. Especificada, sin tests ni código. No necesita backend.
- **Jira:** añadido a `TS-108` el criterio de aceptación de la tendencia. La checklist y el estado no se han tocado.

## 3. Decisiones tomadas en esta sesión

Todas del equipo, el 2026-12-22:

- **Sin las tarjetas «Sin problemas» y «Con problemas».** Repetían la dona; en su lugar, «De N versiones revisadas» sobre las barras.
- **Hover de las donas, sin tooltip flotante.** La parte y su fila de la leyenda se resaltan juntas, las demás se atenúan y el centro muestra esa parte. Al salir vuelve el total. Las barras no reaccionan. Respeta el movimiento reducido. `TS-109` lo reutilizará.
- **La tendencia de los KPIs entra en `TS-108`**, aunque se especifica en `TS-105`. En el teléfono y con teclado, los valores se leen en el modal ⓘ.
- Las cinco propuestas de `docs/specs/backend/TS-108.md` §7.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **La base no admite `change_category` sin `description`** (`versions_change_reason_check`). Afecta a cualquier test o dato de prueba con un master.
- **El periodo de `/quality` lo fija la verificación, no la respuesta.** Una versión de noviembre aprobada en diciembre cambia la dona de noviembre, al contrario que en los KPIs.
- **Los datos de demostración no se actualizan solos:** si ya existen, el seeder no hace nada. `migrate:fresh` borraría también los datos propios. Usar los pasos de §8.

## 5. Drift detectado

- `CLAUDE.md` §1 y §5 dicen que ADR 8.5 y 11.5 están ABIERTOS; en el ADR están decididos desde el 2026-12-16. Hay que corregir `CLAUDE.md`.
- `HANDOFF_v90.md` sigue suelto aunque existe su consolidado.
- `HANDOFF_v94` da el PR #102 por abierto: ya está fusionado en `develop`.

## 6. Bloqueos y pendientes

- **Equipo:** vaciar y recargar los datos de demostración en local y, si los tiene, en staging (§8).
- **Equipo:** comprobar `TS-106` y `TS-107` en staging, con sesión real y en un teléfono.
- **Sin tarea:** los dos pendientes de `HANDOFF_v94` §6 (`isError` al actualizar y foco de teclado en «Entregas»).

## 7. Próximos pasos

1. **Spec frontend de `TS-108`** (`ts-dash4.06`): marcos 56-60, hover de las donas y tabla responsive a 390, 768 y 1280.
2. Tests frontend en rojo (`ts-dash4.07`), con los #25 y #26 de `TS-105`.
3. Código, review con C3 y PR a `develop` (`ts-dash4.08` a `ts-dash4.10`).

## 8. Cómo retomar el entorno (si cambió)

Para renovar los datos de demostración sin tocar los propios, en `backend/`:

1. `./vendor/bin/sail psql`
2. Pegar el bloque y salir con `\q`. Si algo falla, no se borra nada.
3. `./vendor/bin/sail artisan db:seed --class=DemoSeeder`

Borra todo lo que cuelgue de los artistas de demostración, también lo que se haya añadido a mano en sus producciones. Probado en una copia de la base local.

```sql
BEGIN;
CREATE TEMP TABLE d_users ON COMMIT DROP AS SELECT id FROM users WHERE auth0_sub LIKE 'demo|%';
CREATE TEMP TABLE d_artists ON COMMIT DROP AS SELECT id FROM artists WHERE created_by IN (SELECT id FROM d_users);
CREATE TEMP TABLE d_prods ON COMMIT DROP AS SELECT id FROM productions WHERE artist_id IN (SELECT id FROM d_artists);
CREATE TEMP TABLE d_versions ON COMMIT DROP AS SELECT v.id FROM versions v JOIN songs s ON s.id = v.song_id WHERE s.production_id IN (SELECT id FROM d_prods);
DELETE FROM notifications WHERE production_id IN (SELECT id FROM d_prods) OR artist_id IN (SELECT id FROM d_artists) OR user_id IN (SELECT id FROM d_users);
DELETE FROM comments WHERE version_id IN (SELECT id FROM d_versions);
DELETE FROM version_reviews WHERE version_id IN (SELECT id FROM d_versions);
DELETE FROM versions WHERE id IN (SELECT id FROM d_versions);
DELETE FROM songs WHERE production_id IN (SELECT id FROM d_prods);
DELETE FROM studio_sessions WHERE production_id IN (SELECT id FROM d_prods);
DELETE FROM production_access WHERE production_id IN (SELECT id FROM d_prods);
DELETE FROM productions WHERE id IN (SELECT id FROM d_prods);
DELETE FROM artists WHERE id IN (SELECT id FROM d_artists);
DELETE FROM users WHERE id IN (SELECT id FROM d_users);
COMMIT;
```
