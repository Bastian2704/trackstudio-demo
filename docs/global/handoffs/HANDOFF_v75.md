# Handoff v75 — Track Studio

**Fecha:** 2026-12-11 · **Sprint:** 6 (TS-82 va fuera del compromiso del S6) · **Capa(s):** backend y docs
**Foco de la sesión:** levantar el veto de `TS-82` (notificaciones en la app y por correo), escribir sus AC, la spec de backend con el ERD y D8.1, y los tests de backend en rojo.

> **Rama:** `feature/TS-82-notificaciones`, creada desde `develop`. `HANDOFF_v73` y `HANDOFF_v74` (TS-103) viven en `feature/TS-103-responsive` y llegan a `develop` con su merge. Esta rama no los tiene: léelos desde esa rama o después del merge.

## 1. Resumen ejecutivo

`TS-82` tiene el veto levantado, los AC en Jira, la spec de backend aprobada (`docs/specs/backend/TS-82.md`), la tabla `notifications` en el ERD (§3.10) y sus filas en D8.1. Los tests de backend están en rojo: 68 casos, todos por falta de la tabla o de las rutas, y el resto de la suite en verde (1218). Todo está commiteado en 6 commits, sin push. **Lo siguiente:** el Green de backend (ts-82.05), que escribe el equipo.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Veto | Nota del 2026-12-11 en `CLAUDE.md` §5, decisión en `roadmap.md` («Reglas de alcance») y fila de `jira-key-map.md` |
| Jira `TS-82` | Título, historia, 8 AC, fuera de alcance, dependencias y checklist ts-82.01–ts-82.04 marcados. Etiquetas: `ampliacion-alcance`, `capa-ambas`, `riesgo-datos` |
| Spec backend | `docs/specs/backend/TS-82.md`, aprobada el 2026-12-11. 4 eventos, 3 rutas, `NotificationService`, `NotificationMail`, Policy y Resource; 28 tests en §4 |
| ERD y ADR | `modelo-completo.md` §3.10 nueva, I5, §4 diagrama, §5, §6 y §7. D8.1 con tres filas de `notifications` (enmendado el 2026-12-11) |
| Tests en rojo | Cinco archivos nuevos (`NotificationGenerationTest`, `NotificationMailTest`, `NotificationIndexTest`, `NotificationReadTest`, `NotificationModelTest`), más `MinimumSchemaTest` (+2) y `ApiRouteProtectionTest` (+1 caso y 1 modificado). Helpers TS-82 al final de `tests/Pest.php` |

Commits: `b1c2da2` (veto), `5a8cba3` (spec), `a174dab` (ERD y D8.1), `c7075b8` (tests), `f37fbc2` (contratos de esquema y rutas), `13cee3d` (spec: registro del rojo).

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** `TS-82` entra con dos canales, aviso en la app (campana por consulta periódica) y correo por `MailerContract`. Eventos: comentario nuevo, solicitud de sesión, confirmación y rechazo. El aviso va a la otra parte de la producción.
2. **Del equipo:** se trabaja en una sola rama `feature/TS-82-…`, con el levantamiento del veto como primer commit. No hay rama aparte para el veto.
3. **Del equipo, pensando en varios productores:** el productor recibe los avisos **como persona** (`notifications.user_id`). Se resuelve como `artists.created_by` del artista de la producción. El artista los recibe por `artist_id`, aunque aún no haya aceptado la invitación. Un `CHECK` exige exactamente uno de los dos. Si llega la ampliación de varios productores, solo cambia la regla en un método, no el esquema.
4. **Del equipo:** cuenta del productor recreada en Auth0 → se actualiza el `auth0_sub` de su fila en `users` (operación del equipo). Así conserva los avisos y toda la autoría. Automatizarlo sería otra historia.
5. **Del equipo:** si la plataforma se revierte, borrar un comentario con aviso daría `23503` con el código viejo. Se acepta, y se mantiene I3 (sin `ON DELETE CASCADE`).
6. **Del agente, en la spec:** tabla propia en vez de la de Laravel; aviso creado después del commit de la acción y correo con el patrón de `VersionService::send`; los 20 más recientes, con el contador sin ese límite; 403 para el aviso de otro destinatario; texto del comentario cortado a 200 caracteres en el correo.

## 4. Trampas y hallazgos

1. **Todos los tokens de prueba comparten `sub`.** `claimsDeToken()` usa el mismo `sub` para el productor y el artista. Los tests de TS-82 usan `SUB_DEL_PRODUCTOR` y `claimsDelProductor()` para que el productor sea otro usuario.
2. **`artistaConAcceso()` crea al artista con un `created_by` de factory**, no el del productor del token. En los tests de listado del productor, el artista se reasigna con `created_by = usuarioDelProductor()` (`produccionDelProductor()`, `avisoDelProductor()`).
3. **Confirmar una solicitud de un artista `inactivo` da 422** (`ensureProductionIsBookable`). En el test de «sin acceso vigente», la confirmación se salta para ese caso con `$agendable = false`.
4. **El rojo no ejercita lo que va después de la tabla.** Los tests caen en el primer acceso a `notifications`, así que el render del correo, los datasets con closures (`$claims` en `NotificationReadTest`) y los asserts del Resource aún no se han ejecutado. Si en el Green un test falla por un error suyo y no del código, lo arregla el agente y se anota en la spec §6.
5. **Gate de GateGuard:** pide datos antes del primer Bash y de la primera escritura de cada archivo. Ver la memoria `gateguard-fact-forcing`.

## 5. Drift detectado

- `jira-key-map.md` tiene `TS-94` en «Por hacer», pero sus correos ya existen (`VersionInReviewMail`, `VersionReviewedMail`). Lo corrige quien cierre TS-94; no se tocó aquí.
- Esta rama no tiene `HANDOFF_v73`/`v74` (ver la cabecera).

## 6. Bloqueos y pendientes

- **Conflicto previsto con TS-103:** las dos ramas añaden una nota arriba de `CLAUDE.md` §5. Al hacer merge se conservan las dos, la de TS-82 primero.
- **Frontend de TS-82:** espera el marco de Figma de la lista desplegada (la campana está en `1:270`) y que TS-103 esté en `develop`, porque la campana va en `AppShell`.
- ADR 8.5 (rate limiting) sigue ABIERTO; no bloquea y la spec lo anota como limitación.
- Sin push: la rama solo existe en local.

## 7. Próximos pasos

1. **Equipo:** Green de backend (ts-82.05), en el orden de la spec §5: migración y modelo (#23–#25) → `NotificationService` y sus llamadas desde `CommentService` y `StudioSessionService` (#1–#10, #27, #28) → `NotificationMail` y su vista (#11, #12) → rutas, `NotificationPolicy`, `NotificationResource` y `NotificationController` (#13–#22, #26). Cadena: `sail pint --test`, `phpstan`, `sail pest`.
2. **Agente:** review backend y C3 con mutaciones (ts-82.06). Corregir los tests que fallen por un error suyo.
3. **Equipo:** marco de Figma de la lista desplegada. **Agente:** spec frontend `docs/specs/frontend/TS-82.md` con la tabla responsive 390/768/1280 y tests en rojo (ts-82.07, ts-82.08).
4. Integración y cierre (ts-82.11) después de TS-103.

## 8. Cómo retomar el entorno

Sin cambios respecto al consolidado v61–v70 §9. Sail arriba (`./vendor/bin/sail up -d` en `backend/`). Los tests de TS-82: `./vendor/bin/sail pest tests/Feature/Notification*.php`.
