# Handoff v101 — Track Studio

**Fecha:** 2026-12-30 · **Sprint:** 7 · **Capa(s):** global (infraestructura)
**Foco de la sesión:** `TS-104`, el productor en producción (Railway y Auth0)

## 1. Resumen ejecutivo

El productor ya entra a `https://trackstudio.site` con su cuenta y su rol, y `TS-104` está en Listo. La prueba del aviso de decisión por correo pasa a `TS-110`, porque los correos de `TS-94` todavía no están en `main`. De las tareas enlazadas en Jira que bloquean el R3, quedan `TS-83` y `TS-116`.

## 2. Qué se hizo

- **Railway (equipo):** `STUDIO_PRODUCER_EMAIL` ya existía en el backend de `production`; se cambió su valor por el correo del proyecto y se desplegó a las 11:04. El health respondió bien a las 11:44.
- **Auth0 (equipo):** cuenta del productor creada, con el correo verificado y el rol `productor` que ya existía.
- **Login en producción (equipo):** `/me` muestra `productor` en el claim y en la respuesta de la API. `/dashboard` y `/artistas` cargan bien.
- **Jira:** `TS-104` actualizada, con la evidencia en un comentario, y pasada a Listo. `TS-110` tiene un criterio nuevo. Cambios aprobados por el equipo.
- **`TS-63`:** el PR #107 se fusionó a `develop`.
- **Código:** sin cambios.

## 3. Decisiones tomadas en esta sesión

Aprobada por el equipo el 2026-12-30:

- El criterio del aviso por correo sale de `TS-104` y pasa a `TS-110` como validación posterior al despliegue. `TS-104` bloqueaba el release, pero ese criterio solo se puede cumplir después de él.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **Unos logs limpios no prueban nada antes del R3.** `main` no tiene el código que escribe `review_mail.skipped` y `review_mail.failed`. La prueba solo vale con `TS-94` desplegado y el correo recibido.
- **En Railway, las variables de Postgres y las del backend están en servicios distintos.** Si aparecen `PGHOST` o `POSTGRES_DB`, es el servicio equivocado.
- **`/me` sirve para comprobar el rol sin copiar el token:** muestra el del claim y el que reconoce la API.
- **En Jira, la descripción se edita con el id `description`.** Por nombre falla, porque el sitio está en español («Descripción»).

## 5. Drift detectado

- `TS-104` habla del «tenant de producción» de Auth0. Producción y staging comparten tenant (D9.5); está aclarado en el comentario de la tarea.
- `docs/backlog/jira-key-map.md` no tiene fila para `TS-104`, y las de `TS-94`, `TS-95` y `TS-105` a `TS-109` siguen en «Por hacer».

## 6. Bloqueos y pendientes

- **`TS-116`:** fusionada (PR #106), en «Pendiente de Verificación». Falta la comprobación en staging de `HANDOFF_v100` §6.
- **`TS-83`:** por hacer. Necesita antes un código de error para el 405 en D3.1.
- **`TS-110`, prueba del correo:** hará falta un artista con acceso vigente en producción y una versión en revisión.
- **Consolidación de v91 a v100:** pendiente. Los PR #105 y #106 ya están en `develop`, así que se puede hacer.
- Lo demás de `HANDOFF_v100` §6 sigue igual.

## 7. Próximos pasos

1. Comprobar `TS-116` en staging y cerrarla.
2. Consolidar v91 a v100 (`PLANTILLA-HANDOFF.md` §9).
3. `TS-83`, el último bloqueo del R3 con código pendiente.
4. El resto, en el orden de `HANDOFF_v100` §7.

## 8. Cómo retomar el entorno (si cambió)

Sin cambios.
