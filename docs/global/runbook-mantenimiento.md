# Runbook — Mantenimiento programado y monitoreo de uptime

> **Dueño de la decisión:** D9.3 (UptimeRobot, plan gratuito, intervalo de 5 min). **Tarea:** TS-44 · **Spec:** `docs/specs/backend/HU-02.md`.
> **Alcance:** cómo avisar de una ventana de mantenimiento, cómo pausar y reactivar los monitores, cómo registrar la disponibilidad para RNF-04 y cómo hacer rollback de un despliegue (§4, D9.4). Las migraciones son automáticas en cada despliegue de Railway (D9.2).
> **Fuera del alcance de este runbook:** rate limiting (ADR 8.5; `docs/specs/backend/TS-116.md`) y aviso automático por Resend (planificado para S5 mediante TS-43).

---

## 1. Estado actual del monitoreo

| Monitor (UptimeRobot)                | Tipo                                             | URL                                                             | Intervalo |
| ------------------------------------ | ------------------------------------------------ | --------------------------------------------------------------- | --------- |
| `Track Studio – API staging`         | Keyword `"status":"ok"`, alerta si **no existe** | `https://trackstudio-demo-staging.up.railway.app/api/v1/health` | 5 min     |
| `Track Studio – Frontend staging`    | HTTP(s)                                          | `https://trackstudio-staging.vercel.app`                        | 5 min     |
| `Track Studio – API producción`      | Keyword (igual que staging)                      | `https://api.trackstudio.site/api/v1/health` — _sin crear hasta HU-27_ | 5 min     |
| `Track Studio – Frontend producción` | HTTP(s)                                          | `https://trackstudio.site` — _sin crear hasta HU-27_            | 5 min     |

**Producción (2026-11-25, D9.5):** la infraestructura existe, pero `main` todavía no tiene la app. Por decisión del equipo, los dos monitores de producción se crean y se activan en `TS-98` (S6), tras el primer merge `develop → main` de HU-27, para no recibir alertas de caída mientras tanto.

- **Cuenta:** `trackstudioec@outlook.com`, plan Free. Las credenciales están en el gestor de contraseñas del equipo, nunca en el repo.
- **Alertas:** el plan Free solo permite **un contacto de alerta**, el correo de la cuenta. Las alertas llegan únicamente al buzón del equipo, y **los dos integrantes lo revisan**. El productor no recibe alertas técnicas. Hay una mejora opcional pendiente: una regla de reenvío en Outlook (`De` contiene `uptimerobot.com` → correo personal).
- **Railway:** el Healthcheck Path es `/api/v1/health` y Serverless (suspensión por inactividad) está **desactivado**. En staging se verificó el 2026-09-28; en el entorno `production` se configuró igual el 2026-11-25.
- **SSL:** no hay monitor de vencimiento (es de pago). Vercel y Railway renuevan los certificados solos, y un certificado inválido haría fallar igualmente el monitor HTTP(s). Para comprobarlo a mano:
    ```fish
    echo | openssl s_client -servername <host> -connect <host>:443 2>/dev/null | openssl x509 -noout -enddate
    ```
- **Status page pública:** no se creó porque no la exige el criterio de aceptación de TS-44. Se creará si hace falta.
- **Si UptimeRobot suspende la cuenta** (riesgo de Términos de Servicio aceptado en D9.3): el plan B es un workflow de GitHub Actions con `schedule: cron` que consulte `/api/v1/health`.

---

## 2. Ventana de mantenimiento programado

### 2.1 Aviso al productor (≥ 24 h antes)

Un integrante manda un **correo manual** desde `trackstudioec@outlook.com` al productor **con al menos 24 horas de anticipación**. No se usa Resend.

Plantilla:

> **Asunto:** Track Studio — mantenimiento programado el <fecha> de <hora inicio> a <hora fin> (hora de Ecuador)
>
> Hola,
>
> Te avisamos de que el <fecha>, entre las <hora inicio> y las <hora fin> (hora de Ecuador, UTC-5), Track Studio no estará disponible por mantenimiento programado.
>
> **Motivo:** <breve, sin detalles técnicos sensibles>.
> **Impacto:** durante la ventana no se podrá acceder a la plataforma. No se pierde ningún dato.
>
> Te escribiremos al terminar. Si la fecha no te conviene, respóndenos antes del <fecha límite>.
>
> Equipo Track Studio

### 2.2 Al empezar la ventana

1. En UptimeRobot, **pausa solo los monitores de producción** (`Track Studio – API producción` y `Track Studio – Frontend producción`) con **Pause**. Los de staging no se tocan.
2. Anota la ventana en el registro (§2.4) con la hora real de pausa.

Pausar los monitores evita alertas falsas. Además, el tiempo que un monitor está en pausa **no cuenta como caída** en el % de uptime. Por eso cada pausa tiene que quedar registrada: así el % se puede justificar en la Sprint Review.

### 2.3 Al cerrar la ventana

1. Comprueba desde fuera que la API responde:
    ```fish
    curl -i https://<backend-prod>/api/v1/health
    ```
    Tiene que devolver `HTTP 200` y un cuerpo con `"status":"ok"` y `"database":true`. Si devuelve `503` / `"degraded"`, **no reactives todavía**: la base de datos no responde.
2. Comprueba el frontend: `curl -sS -o /dev/null -w "%{http_code}\n" https://<frontend-prod>` tiene que dar `200`.
3. En UptimeRobot, **reactiva** los dos monitores de producción con **Resume**.
4. Espera un ciclo (≤ 5 min) y comprueba que los dos están **Up** (verde).
5. Completa el registro (§2.4) con la hora de reactivación y el resultado.
6. Avisa al productor por correo de que el servicio está restablecido.

### 2.4 Registro de ventanas de mantenimiento

| Fecha | Aviso enviado (fecha/hora) | Pausa (hora) | Reactivación (hora) | Motivo | Monitores en verde tras reactivar | Responsable |
| ----- | -------------------------- | ------------ | ------------------- | ------ | --------------------------------- | ----------- |
| —     | —                          | —            | —                   | —      | —                                 | —           |

---

## 3. Registro de disponibilidad (RNF-04)

> _Pendiente: fijar la periodicidad (mensual o por sprint) contrastando con el texto real de RNF-04 de la tesis. Registrar la decisión en `TS-53`._

---

## 4. Rollback de un despliegue (D9.4)

> Lo ejecuta el equipo desde los paneles. Nunca se usa `migrate:rollback` en staging ni en producción.

### 4.1 Antes de cada merge a `main` (solo producción)

1. Saca una copia de la BD de producción: el backup de Railway si el plan lo incluye; si no, `pg_dump` con las credenciales del panel. **Nunca** se guarda en el repo (D2.2).
2. Anota en el PR la fecha y hora de la copia y dónde quedó.
3. Comprueba que las migraciones del PR son aditivas (expand/contract, D9.4). Si alguna borra o renombra, no se mergea hasta que el código desplegado ya no use lo viejo.

### 4.2 Si falla el backend (Railway)

1. En el servicio del backend → **Deployments**, elige el último despliegue sano → **Rollback**.
2. Comprueba `curl -i https://<backend>/api/v1/health`: tiene que devolver `200` y `"database":true`.
3. Revisa Sentry: la tasa de errores tiene que volver a la normalidad.

### 4.3 Si falla el frontend (Vercel)

1. En el proyecto → **Deployments**, elige el último despliegue sano → **Instant Rollback** (en producción) o **Promote** (en preview).
2. Comprueba que la app carga y que el login funciona.

### 4.4 Si una migración destruyó datos (solo producción)

1. Avisa al productor y abre una ventana de mantenimiento (§2).
2. Haz rollback del backend (§4.2) y restaura la copia de §4.1. Lo escrito desde la copia se pierde: anótalo.
3. Cierra la ventana (§2.3).

### 4.5 Después de cualquier rollback

1. Corrige hacia adelante: `git revert` del merge o hotfix sobre la rama afectada, con su PR y CI en verde. El repo tiene que volver a coincidir con lo desplegado.
2. Registra el incidente en la tabla de abajo y en el handoff de la sesión.

| Fecha | Ambiente | Capa | Causa | Acción (rollback/restauración) | Corrección (PR) | Responsable |
| ----- | -------- | ---- | ----- | ------------------------------ | --------------- | ----------- |
| —     | —        | —    | —     | —                              | —               | —           |
