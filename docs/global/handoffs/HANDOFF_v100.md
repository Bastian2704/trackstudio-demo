# Handoff v100 — Track Studio

**Fecha:** 2026-12-29 · **Sprint:** 7 · **Capa(s):** backend / global
**Foco de la sesión:** repaso de las tareas de código abiertas en Jira y `TS-116` (límite de peticiones), de la spec al PR

> Este handoff supone que el PR #105 (`TS-120`) se fusiona antes que el #106. El `HANDOFF_v99` llega a `develop` con el #105.

## 1. Resumen ejecutivo

`TS-116` está implementada y revisada, con el PR #106 abierto a `develop`. Suite de backend: 1621 tests en verde y 3 omitidos, con Pint y PHPStan sin errores. Faltan la revisión del equipo y la comprobación en staging. El objetivo que sigue es dejar la app lista para un onboarding guiado del productor y del artista.

## 2. Qué se hizo

- **`TS-116`:** 120 peticiones por minuto por usuario en la API y 10 en la firma de subidas. El 429 incluye ahora `Retry-After`. `/api/v1/health` queda sin límite. Contrato y tests en `docs/specs/backend/TS-116.md`.
- **C3:** 14 mutaciones, todas detectadas. Los tests nuevos pasan también con la caché en base de datos.
- **Revisión del PR #106 (2026-12-30):** D11.5 explica cómo medir RNF-03 con los límites. Si `confirm` falla por algo temporal, se puede reintentar sin volver a subir el archivo (`docs/specs/frontend/TS-116.md`). Falta comprobarlo en staging.
- **Docs:** corregidas tres notas que daban ADR 8.5 por abierto (`CLAUDE.md` §1, runbook de mantenimiento y HU-02).
- **Jira:** solo se ha leído. El equipo mueve `TS-116`.

## 3. Decisiones tomadas en esta sesión

Aprobadas por el equipo el 2026-12-29:

- Los valores de 120 y 10 por minuto, contados por el `sub` del token y no por IP.
- `/api/v1/health` sin límite: un 429 daría una caída falsa en UptimeRobot y Railway.
- La consolidación de v91 a v100 pasa a la siguiente sesión, porque el v99 no está en esta rama.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **El manejador de errores descartaba las cabeceras de la excepción.** Laravel manda `Retry-After` con el 429, pero `$problem` no lo pasaba. Ahora acepta cabeceras; el 405 de `TS-83` puede usarlo para `Allow`.
- **Sin token no se cuenta.** Laravel autentica antes de aplicar el límite, así que esas peticiones reciben 401 y no suman.
- **PHPStan falla en local con «Could not write data to cache file».** Parte de `/tmp/phpstan` pertenece a `root` dentro del contenedor. Se arregla con `docker exec backend-laravel.test-1 rm -rf /tmp/phpstan`.

## 5. Drift detectado

- `CLAUDE.md` §5 y varias specs cerradas aún dicen que ADR 8.5 y 11.5 están ABIERTOS. Son notas con fecha y se dejan como historial; la aclaración está en `CLAUDE.md` §1.
- `HANDOFF_v90.md` sigue suelto aunque existe su consolidado.

## 6. Bloqueos y pendientes

- **Equipo:** revisar los PR #105 y #106, en ese orden.
- **Equipo, tras el merge de `TS-116`:** comprobar en staging, con sesión real, que `X-RateLimit-Limit` es 120 y que `X-RateLimit-Remaining` baja entre peticiones.
- **`TS-83`:** necesita antes un código de error para el 405 en D3.1. Propuesta del agente: `METHOD_NOT_ALLOWED`.
- **`TS-119`:** falta decidir si la auditoría bloquea el PR o solo avisa.
- **`TS-59`:** puede estar resuelta por el cambio de `App.tsx` en `TS-93`. Hay que comprobarlo antes de cerrarla.

**Sin tarea en Jira:**

- **Entrada del productor:** al iniciar sesión cae en `/me`, una pantalla técnica. Propuesta del agente: llevarlo a `/dashboard`.
- **Onboarding guiado:** le faltan criterios de aceptación, permiso de alcance en `CLAUDE.md` §5 y marcos en Figma. Propuesta del agente: guardar «ya lo vi» en el navegador, sin tablas nuevas.
- **axios:** `npm audit` da un aviso alto (GHSA-26pv-57r2-4g6r). Conviene resolverlo antes de `TS-119`.
- **Aviso del 429 en el frontend** con el tiempo de espera. Requiere exponer `Retry-After` en CORS.

## 7. Próximos pasos

1. Con el #105 y el #106 en `develop`, consolidar v91 a v100 (`PLANTILLA-HANDOFF.md` §9).
2. `TS-83`, que también bloquea `TS-110`. Toca `bootstrap/app.php`, igual que `TS-116`: empezarla después del merge.
3. `TS-119` y `TS-112`, en ese orden, porque tocan los mismos workflows.
4. `TS-35` y `TS-36`, sobre los PR #53 y #54.
5. Redactar las tareas de la entrada del productor y del onboarding para que el equipo las apruebe.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios. Los contenedores de Sail quedaron levantados.
