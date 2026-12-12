# Handoff v76 — Track Studio

**Fecha:** 2026-12-12 · **Sprint:** 6 (TS-82 va fuera del compromiso del S6) · **Capa(s):** backend (Green y C3) y docs
**Foco de la sesión:** Green del backend de `TS-82` (por encargo del equipo, sin marcarlo como excepción) y C3 de mutaciones. Deja preparado el arranque del frontend.

> **Rama:** `feature/TS-82-notificaciones`, sin push. `HANDOFF_v73` y `HANDOFF_v74` (TS-103) siguen solo en `feature/TS-103-responsive`, que **aún no está en `develop`** (comprobado con `git merge-base --is-ancestor`).

## 1. Resumen ejecutivo

El backend de `TS-82` está terminado y commiteado: tabla, avisos al comentar y en las solicitudes de sesión, correo, y las tres rutas de la campana. La cadena de calidad pasa entera en Sail: Pint sin diferencias, PHPStan sin errores y Pest con 1287 pasados y 3 saltados, que ya existían. El C3 rompió el código de 50 formas y en todas algún test se puso rojo. **Lo siguiente:** la spec frontend `docs/specs/frontend/TS-82.md` y sus tests en rojo (ts-82.07 y ts-82.08), en una sesión nueva.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Green (ts-82.05) | Migración `2026_12_12_120000_create_notifications_table`, `NotificationType`, modelo `Notification` (`scopeVisibleTo`, `relations()`), `NotificationService`, llamadas desde `CommentService` y `StudioSessionService`, `NotificationMail` y su vista `mail.notification`, `NotificationPolicy`, `NotificationResource`, `NotificationController` y tres rutas |
| Refactor | La condición de acceso vigente del artista pasa a `Production::artistHasActiveAccess()`. La usan `NotificationService` y `VersionService` (antes estaba copiada en `VersionService::notifyArtist`) |
| C3 (ts-82.06) | 50 mutaciones sobre el servicio, el modelo, la Policy, el Resource, el correo, la migración y las rutas, y todas ponen algún test en rojo. Script en el scratchpad (`mutate.py`): reemplazo exacto, restauración desde una copia `.c3bak`, sin git |
| Tests corregidos | `lista sin N+1` (choque con el solape de `studio_sessions`); caso «tipo desconocido» de `NotificationModelTest` (no aislaba el check de tipo). Test nuevo: `nadie recibe aviso de su propia acción` |
| Spec | `TS-82.md` §6: registro del Green y del C3 |

Commits: de `f886bad` (migración) a `74c6b5f` (spec del C3), 12 en total.

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** el Green del backend lo escribe el agente, sin marcarlo como excepción (regla dura §0.2, excepción por tarea).
2. **Del agente:** `NotificationPolicy::markRead` usa solo `scopeVisibleTo`, la misma regla que el listado. En consecuencia, un aviso cuyo objeto se borró de forma lógica da **403** al marcarlo, y no 404. La spec §3.7 no cubría este caso. **El equipo debe confirmarlo** en el review del PR.
3. **Del agente:** no hay factory para `Notification`, porque los tests insertan con `crearAviso()`. D6.8 pide factories para todos los modelos, así que el equipo decide si se añade.

## 4. Trampas y hallazgos

1. **`--filter` de Pest es una expresión regular.** El filtro `lista sin N+1` no encontraba ningún test por el `+`, y la mutación parecía viva. Hay que escapar los caracteres especiales o filtrar por un trozo sin ellos.
2. **Dos protecciones que protegen lo mismo esconden mutaciones.** `viewAny` en `markRead` y el `default` del scope bloqueaban, cada uno, al rol desconocido: quitar cualquiera de los dos no rompía nada. Se dejó una sola.
3. **Los casos de un dataset de `CHECK` deben violar solo el check que prueban.** Si violan dos, el test sigue verde aunque falte uno de ellos.
4. **PHPStan puede caer con `Undefined constant Larastan\LARAVEL_VERSION`.** No es del código: `sail php vendor/bin/phpstan clear-result-cache` y se repite.
5. **Gate de GateGuard:** pide datos antes del primer Bash y de la primera escritura de cada archivo. Ver la memoria `gateguard-fact-forcing`.

## 5. Drift detectado

- `jira-key-map.md` sigue con `TS-94` en «Por hacer» (heredado de v75; no se tocó).
- La casilla de estado de `TS-82.md` sigue en `[ ] implementada`: se marca al cerrar las dos capas.
- La checklist de Jira de `TS-82` no tiene marcados ts-82.05 ni ts-82.06. Los marca el agente al arrancar la próxima sesión, o el equipo.

## 6. Bloqueos y pendientes

- **Marco de Figma de la lista desplegada de la campana:** la campana está en `1:270`, pero no hay marco aprobado de la lista abierta. Según `CLAUDE.md` §5, ninguna pantalla nueva se especifica sin su marco. **Bloquea la spec frontend** hasta que el equipo lo apruebe, o hasta que decida otra cosa.
- **`TS-103` no está en `develop`:** la campana va en `AppShell`, que TS-103 cambia (menú del teléfono y panel en `z-20`). Para escribir la spec y los tests en rojo basta con leer `AppShell.tsx` desde la rama de TS-103. La integración (ts-82.11) espera el merge.
- Sin push: la rama solo existe en local.
- ADR 8.5 (rate limiting) sigue ABIERTO y no bloquea; la consulta periódica lo anota como limitación.

## 7. Próximos pasos (sesión de frontend)

1. **Arranque:** el `CLAUDE.md` raíz y `frontend/CLAUDE.md`, la metodología, los consolidados v61–v70 y después v71, v72, v75 y v76 (v73 y v74 desde `feature/TS-103-responsive`), la spec backend `TS-82.md` y los AC de Jira (`TS-82`, por `atlassian-ts`).
2. **Confirmar con el equipo** si el marco de la lista desplegada está aprobado. Si no, se detiene la spec y se señala la dependencia.
3. **Agente:** `docs/specs/frontend/TS-82.md` con `PLANTILLA-SPEC.md`, que debe cubrir:
   - **Contrato que consume** (spec backend §3.5–§3.6):
     - `GET /api/v1/notifications` → `{ data: NotificationResource[], meta: { unread_count } }`, con los 20 más recientes; el contador no lleva ese límite.
     - `POST /api/v1/notifications/{id}/read` → `{ data: NotificationResource }`. Es idempotente.
     - `POST /api/v1/notifications/read-all` → `{ meta: { unread_count: 0 } }`.
     - Campos del Resource: `id`, `type`, `read_at`, `created_at`, `production {id, name}`, `comment` o `session` según el tipo (el otro llega `null`). `comment.author_name` es `null` cuando comenta el productor: la interfaz escribe «El productor».
   - **Intervalo de consulta** (lo fija esta spec). El frontend ya usa React Query: `refetchInterval` y no consultar con la pestaña oculta.
   - **Enlaces de cada aviso:** el comentario va a `/canciones/{song_id}`; las sesiones van a `/sesiones`. Marcar como leído al abrir.
   - **Estados:** vacío, error y carga, y el contador con un tope visual si se decide (por ejemplo, «9+»).
   - **Tabla responsive 390/768/1280** y revisión por pieza (memoria `responsive-in-task`), coherente con el menú del teléfono de TS-103.
   - Accesibilidad de la campana: botón con nombre accesible, contador anunciado, lista navegable con teclado.
4. **Agente:** tests en rojo del frontend (ts-82.08), revisados antes con `graphify` para reutilizar los helpers de test existentes.
5. **Equipo:** Green del frontend. **Agente:** C3 y review. Integración y cierre (ts-82.11) después del merge de TS-103.

## 8. Cómo retomar el entorno

Sin cambios respecto al consolidado v61–v70 §9. Para probar la campana contra datos reales hace falta la migración nueva: `./vendor/bin/sail artisan migrate` en `backend/`. Tests de backend de TS-82: `./vendor/bin/sail pest tests/Feature/Notification*.php`.
