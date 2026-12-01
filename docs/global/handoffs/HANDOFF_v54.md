# Handoff v54 — Track Studio

**Fecha:** 2026-11-30 · **Sprint:** 6 · **Capa(s):** backend / frontend
**Foco de la sesión:** `TS-92`, el flujo de revisión y aprobación de versiones (arrastre del S5): backend, marcos en `TS-88` y frontend.

## 1. Resumen ejecutivo

`TS-92` está implementada en las dos capas. Cada una pasó por spec aprobada, rojo, Green y C3, y en las dos el C3 quedó sin supervivientes. Los commits están en `feature/TS-92-flujo-revision`, hasta `59ab297`. Faltan el PR hacia `develop`, la prueba en staging y la checklist de Jira.

## 2. Qué se hizo

| Paso | Commit | Resultado |
| --- | --- | --- |
| `ts-amp-revision.01` spec backend | `0e7557b` | [`docs/specs/backend/TS-92.md`](../../specs/backend/TS-92.md), aprobada con seis decisiones (§3). D8.1: filas de `version_reviews` → ✅ con `TS-92`. |
| `.02` rojo backend | `1d11e1b` | `VersionReviewTest` (nuevo); se amplían `MinimumSchemaTest`, `VersionModelTest`, `VersionIndexTest`, `VersionStoreTest`, `VersionConfirmTest` y `ApiRouteProtectionTest`. |
| `.03` Green backend | `e864189` | Lo que añade el Green: <ul><li>la migración de `version_reviews`, con único total en `version_id` y dos CHECK;</li><li>el enum `ReviewDecision`, el modelo `VersionReview`, `StoreVersionReviewRequest` y `VersionReviewController`;</li><li>`POST /api/v1/versions/{version}/review`, con `can:review,version`;</li><li>`VersionPolicy::review` y `VersionService::reviewVersion`, que bloquea la canción y traduce la carrera del único a 422;</li><li>`review_status` y `review` en `VersionResource`.</li></ul> |
| `.04` C3 backend y hallazgos | `9e2826e` | 40 mutaciones. Las supervivientes se cerraron así: <ul><li>el scope `withLatestVerifiedNumber` calcula la última verificada en la misma consulta del historial (sin N+1);</li><li>tests nuevos de segunda página, de una v6 borrada y de una v9 de otra canción.</li></ul> Pint OK, PHPStan 0, Pest 898 passed y 3 skipped. |
| Marcos `TS-88` | — | Página «TS-88 · Ampliación» (`2162:12`): <ul><li>marcos 19 (`2222:300`), 20 (`2223:361`), 20b (`2223:404`), 21 (`2222:483`), 22 (`2223:448`), 23 (`2223:482`) y 24 (`2223:518`);</li><li>la cita del marco 5 va sin nombre.</li></ul> Aprobados por el equipo. |
| `.05` spec frontend | `b85ad45`, `1fddd5d` | [`docs/specs/frontend/TS-92.md`](../../specs/frontend/TS-92.md), aprobada con cinco decisiones (§3). |
| `.06` rojo frontend | `ab8c36e` | `versionSchema.test.ts` (nuevo) y el bloque TS-92 de `VersionHistory.test.tsx`: 30 en rojo; el #4 nace en verde como guarda. |
| `.07` Green frontend | `0ca055a` | <ul><li>`ReviewActions.tsx` (nuevo);</li><li>`versionSchema.ts`: tipos, `REVIEW_STATUSES`, `reviewStatusLabel` y `reviewChangesSchema`;</li><li>`versionApi.ts`: `reviewVersion`;</li><li>`VersionHistory.tsx`: insignia, cita, aviso y foco en el encabezado;</li><li>fixtures `Version` con los dos campos nuevos.</li></ul> |
| `.08` C3 frontend | `c17b958`, `59ab297` | 37 mutaciones. Sobrevivieron dos (el aviso no se borraba al paginar ni al empezar otra decisión) y se cerraron con dos tests. Cadena: format OK, lint con 0 errores, 600/600 tests, build OK. |

## 3. Decisiones tomadas en esta sesión

Todas son del equipo, del 2026-11-30.

**Backend.** Están en la spec backend §7:

1. La autorización va en `VersionPolicy::review`, sobre el `artistCanRead` existente.
2. La lógica va en `VersionService::reviewVersion`.
3. La ronda cerrada (ya decidida o superada) devuelve 422 `VALIDATION_ERROR` con `errors.version`.
4. `decided_by` no se expone.
5. Una versión `pendiente` o `fallida` devuelve 404.
6. Una versión más nueva `pendiente` o `fallida` no supera a la anterior: solo cuenta una verificada y vigente.

**Marcos:**

- El artista decide desde la tarjeta del historial, no desde el reproductor.
- La aprobación se confirma en un diálogo, sin nota. La API la admite, pero la UI no la pide.
- La cita no lleva nombre: «Cambios pedidos: «…»».

**Frontend.** Están en la spec frontend §7:

1. El aviso vive en `VersionHistory`.
2. Tras decidir, el foco va al encabezado.
3. Un 404 cuenta como ronda cerrada y refresca el historial.
4. Un 422 sin `body` ni `version` es un error genérico con reintento.
5. El aviso de éxito dice qué se decidió y sobre qué versión, y no promete correo hasta `TS-94`.

## 4. Trampas y hallazgos (lo que costó tiempo)

1. **`ApiRouteProtectionTest` falla con cada ruta nueva.** Mantiene un inventario de rutas. Hay que añadir la ruta al mapa y al dataset en el mismo rojo, no esperar al Green.
2. **PHPStan: «Undefined constant LARAVEL_VERSION».** Es la caché: `sail php vendor/bin/phpstan clear-result-cache`.
3. **Mutaciones con patrones literales.** Pint reformateó un comentario y movió un mensaje a constante, y los `assert count == 1` del script de C3 dejaron de encontrar el patrón. Tras Pint o Prettier, revisa los patrones antes de concluir que el script falla.
4. **Figma: `figma.createAutoLayout` crea el frame con relleno blanco.** Hay que poner `fills = []` en los contenedores internos (barra «Decisión», formulario, «Acciones»). Además, la tarjeta clonada conserva el alto fijo: para el móvil hacen falta `layoutSizingVertical = 'HUG'` y `clipsContent = false` en la tarjeta y en «Contenido».
5. **`eslint --fix` en un test en rojo quitó un cast necesario** (`no-unnecessary-type-assertion`), porque los tipos no resolvían mientras faltaba código. En Green, `tsc` lo marcó. En un test en rojo, no apliques `--fix` a ciegas; para `disabled`, mejor `toHaveProperty('disabled', true)`.
6. **El foco tras decidir compite con el diálogo.** Base UI devuelve el foco al disparador al cerrar. `finalFocus={() => !decided.current}` lo evita, y el foco lo mueve `VersionHistory` en un `useEffect` cuando llega el aviso.
7. **`graphify` no está en el PATH del agente.** `graphify update .` no se ejecutó en esta sesión.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Spec frontend TS-92 §3.4: `onNotice` aceptaba solo el aviso, pero §3.3 pide borrarlo al empezar otra decisión | Spec frontend TS-92 | **Resuelto** en Green: acepta `null` y está anotado en §6. |
| Prettier marca `docs/specs/frontend/TS-92.md` (`format:check` no mira `docs/`) | Equipo | Pendiente, cosmético. |
| Marco 5 de `TS-88`: la cita llevaba el nombre del artista | `TS-88` | **Resuelto** en Figma. |
| §5 del `CLAUDE.md` raíz (v53 §5) | `CLAUDE.md` raíz | **Resuelto** antes de esta sesión: §5 ya describe el Sprint 6 (`TS-100`, `8e1824c`). |

## 6. Bloqueos y pendientes

- **PR de `feature/TS-92-flujo-revision` hacia `develop`**, y luego la prueba en staging (`ts-amp-revision.09`, equipo) con una cuenta de productor y otra de artista. La checklist de Jira `.01`..`.09` está pendiente.
- **`graphify update .`** lo corre el equipo.
- **Fuera de alcance, con su historia:** la insignia en la cabecera «Sonando» y los colores de los marcos van con `TS-73`; los correos del flujo, con `TS-94`; decidir desde la comparación A/B, con `TS-93`.
- **Rate limiting (ADR 8.5, ABIERTO).** `POST …/review` es una escritura más del artista, pero una sola por versión, por el único. No bloquea.
- **Deuda (v53 §6):** siguen cuatro copias de `artistCanRead`. `VersionPolicy::review` reutiliza la de `Version` y no añade una quinta.
- Lo demás de v53 §6 sigue vigente, y también los ABIERTOS del ADR (5.8, 8.5, 11.5; D7.10 PARCIAL).

## 7. Próximos pasos

1. Equipo: abrir el PR de `TS-92`, probar en staging y hacer el merge.
2. Siguiente historia del S6 según `sprint-06.md`: `TS-93` (A/B), `TS-94` (correos) o `TS-95` (dashboard). `TS-94` ya tiene evento: la decisión del artista.
3. `TS-33`/`TS-34` (sesiones de estudio), según `sprint-06.md`.

## 8. Cómo retomar el entorno

Sin cambios respecto a v51 §8.

La próxima consolidación toca al cerrar v60 y cubre v51–v60.
