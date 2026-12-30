# Track Studio — Registro de Decisiones Técnicas (ADR)

**Proyecto:** Track Studio — Gestión de proyectos musicales para Milenium Sound
**Equipo:** Sebastian Abad (SM + Dev), Adrián Cornejo (Dev)
**Product Owner:** Efraín Abad (Milenium Sound)
**Última actualización:** 2026-11-17 (ampliación de alcance, `TS-87`: D6.4, D7.9, D7.10 y D8.1, aprobado por el equipo el 2026-11-18)

**Leyenda de estado:**
`DECIDIDO` decisión cerrada · `ABIERTO` requiere definición · `PENDIENTE` depende de otro bloque · `PARCIAL` decisión tomada pero con partes que dependen de otro punto todavía abierto

---

## 1. Proceso y equipo (SCRUM)

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 1.1 | Duración de sprint | DECIDIDO | 2 semanas |
| 1.2 | Roles | DECIDIDO | PO: Efraín Abad · SM: Sebastian Abad · Devs: ambos |
| 1.3 | Cadencia de ceremonias | DECIDIDO | 1 daily sincrónica + 1 asíncrona; varianza de un día |
| 1.4 | Reporte al director | DECIDIDO | Sprint Review al cierre de cada sprint |
| 1.5 | Historia ancla | DECIDIDO | HU-05 = 3 SP |
| 1.6 | Definition of Ready | **PARCIAL** | Aprobada como criterios (ver abajo); dos de los siete no se pueden aplicar en su totalidad todavía |

**Definition of Done (vigente):** código integrado en rama principal sin fallos en el pipeline, pruebas pasando, criterios de aceptación cumplidos, RNF verificados, revisado en Sprint Review.

**Definition of Ready (aprobada parcialmente, 2026-08-18):** se adoptan los siete criterios propuestos en `sprint-01-guia-arranque.md` §1-bis (formato de historia, criterios de aceptación verificables, estimación contra la historia ancla, sin dependencias abiertas en el ADR, entidades ya en el ERD, pantalla ya en Figma, instrumento de medición definido si evidencia un RNF). **Por qué "parcial" y no `DECIDIDO`:** dos criterios no se pueden verificar todavía en la práctica —

- **Criterio 6 (pantalla en Figma):** el prototipo de alta fidelidad existe para practicamente todas las pantallas en caso de ser necesario crear una nueva se confirmará.
- **Criterio 7 (instrumento de medición de RNF):** depende de que 11.5 (plan de medición por RNF) deje de estar `ABIERTO` — hoy no hay instrumento definido para varios RNF, así que ninguna historia que los evidencie puede certificarse Ready con este criterio todavía.

El criterio 4 sigue siendo el que más protege el cronograma, y es dinámico: mejora automáticamente a medida que se cierran los puntos `ABIERTO`/`PARCIAL` de este documento — con el cierre del bloque 7, las historias de audio (HU-13 a HU-16) ya dejaron de estar bloqueadas por ese criterio específico (y desde el 2026-10-06 tampoco por el ERD, cerrado en `TS-49`).

---

## 2. Repositorio, ramas y convenciones

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 2.1 | Estructura | DECIDIDO | Monorepo |
| 2.2 | Ramas | DECIDIDO | `main` / `develop` / `feature/TS-XX-nombre` / `fix/*` / `hotfix/*` |
| 2.3 | Releases | DECIDIDO | Tags semánticos (`v1.0.0`) |
| 2.4 | Branch protection | DECIDIDO | PR obligatorio + CI verde + 1 review |
| 2.5 | Commits | DECIDIDO | Conventional Commits con ID: `TS-XX: Description` |
| 2.6 | Linters | DECIDIDO | ESLint + Prettier (front) · Pint + Larastan (back) |
| 2.7 | Versionado de herramientas | DECIDIDO | Ver D2.1 |
| 2.8 | Gestor de paquetes JS | DECIDIDO | npm |

### D2.1 — Versiones pinneadas de linters y analizadores

Las herramientas de análisis estático se fijan por **versión exacta** (sin `^`), no por rango. El pin real lo garantizan los **lockfiles versionados en el repositorio** (`package-lock.json` o equivalente, `composer.lock`).

- CI instala con `npm ci` y `composer install` (nunca `npm install` / `composer update`).
- Se fija también el runtime: versión de Node (`.nvmrc` o `engines`) y de PHP en el workflow.
- Las actualizaciones se realizan de forma deliberada en una rama dedicada, nunca de forma accidental durante un sprint.

**Versiones verificadas del stack** (instaladas y comprobadas en el contenedor, 31-ago-2026; añadidas aquí el 2026-09-17 para que este punto deje de remitir a una tabla que vivía solo en el documento de tesis):

| Componente | Versión | Nota |
|---|---|---|
| PHP | **8.4.27** | Runtime real (contenedor Sail). Paridad con Railway. `config.platform.php` de `composer.json` pinneado al mismo valor. Mínimo de seguridad, ver nota TS-77 |
| Laravel Framework | **13.48.0** | Esqueleto `laravel/laravel` 13.10.1. Mínimo de seguridad 13.46.0, ver nota TS-55 |
| PostgreSQL | **18-alpine** | Contenedor Sail |
| Laravel Sail | 1.67.0 | |
| Composer | 2.10.3 | |
| Pest | **5.1.3** | + `pest-plugin-laravel` 5.0.1 |
| PHPUnit | 13.3.1 | Transitivo, lo exige Pest 5 |
| Larastan | 3.10 | Nivel 5, sobre PHPStan 2.x |
| Pint | 1.33.0 | Preset `laravel` |
| `auth0/login` | **^7** | Ver D4.8 |
| Vitest | **4.1.12** | Runner frontend (D11.2). Mínimo de seguridad, ver nota TS-78. La 5.x queda para una tarea propia |
| Node | **24.22.1** | Runtime frontend: `.nvmrc` (local y CI) y `engines` en `frontend/package.json` (`>=24.22.1 <25`, Vercel). Mínimo de seguridad, ver nota TS-78 |

> **Hotfix de seguridad (2026-10-22, `TS-78`):** Node 20 está en fin de vida y tiene vulnerabilidades altas sin parche (CVE-2026-111497, RCE en el decodificador Brotli). Se sube a la LTS activa **24.22.1** (decisión del equipo; 22 está en mantenimiento y 26 aún no es LTS). `npm ci` solo avisa del `engines`: el mínimo lo hace cumplir `frontend/runtime.test.ts`, que también fija los parches corregidos de `axios`, `react-router(-dom)`, `vite` y `vitest`. Las dependencias transitivas se corrigen con `npm audit fix` sin `--force`.
> - **Riesgo aceptado (decisión del equipo):** quedan 7 avisos altos de la cadena `shadcn` → `fast-glob` → `micromatch` → `braces` (GHSA-vfj7-8cjw-p6xm, sin versión corregida de `braces`). `npm audit fix --force` propone bajar `shadcn` a 1.0.0, que rompe `@import 'shadcn/tailwind.css'`. Es solo de desarrollo: el CLI no llega al bundle. Detalle y criterio de revisión en `docs/specs/frontend/TS-78.md` §3.4. **Cerrado el 2026-12-17 (`TS-55`):** `npm audit` ya no reporta la cadena.
> - **Vercel/Railway:** el equipo verifica `node -v` en el log del build de staging (`CLAUDE.md` §0.6).

> **Trampa registrada:** cuando el contenedor suba de parche de PHP (8.4.24 → 8.4.25), hay que actualizar `config.platform.php` al mismo valor o Composer falla la resolución.

> **Hotfix de seguridad (2026-10-22, `TS-77`):** PHP2Shell (CVE-2026-109618 y CVE-2026-109619, CVSS v4.0 9.2, con explotación activa) afecta a toda 8.4 anterior a **8.4.27**. Se sube el parche dentro de la rama 8.4 (decisión del equipo; pasar a 8.5 queda para una tarea propia). Cómo se fija el runtime desde entonces:
> - **Sail:** la imagen instala `php8.4` del PPA `ondrej/php` sin pin de parche; se reconstruye con `sail build --no-cache` para tomar la 8.4.27.
> - **CI:** `shivammathur/setup-php` no acepta versión de parche en `php-version`, así que el workflow fija la rama (`"8.4"`) y fuerza el último parche con `env: update: true`.
> - **Mínimo verificado:** `tests/Unit/PhpRuntimeTest.php` deja la suite en rojo si el runtime o `config.platform.php` quedan fuera de `>= 8.4.27, < 8.5`. Es lo que hace cumplir el pin en Sail y en CI.
> - **Railway:** el equipo verifica `php -v` en staging y producción (`CLAUDE.md` §0.6).
> - **Dependencias (ampliación de TS-77, decisión del equipo):** `composer audit` reportó `symfony/http-foundation` < 8.1.7 (CVE-2026-108082), `laravel/framework` < 13.30.0 (CVE-2026-102279) y `league/commonmark` < 2.10.2 (GHSA-97jj-33gv-5xf9, GHSA-3q6v-r5mr-hxv8). Se actualizan solo esos tres paquetes con un `composer update` dirigido (excepción deliberada al "nunca `composer update`" de CI, en esta rama dedicada). `tests/Unit/DependencyAdvisoriesTest.php` fija los mínimos.
>
> Drift corregido: el contenedor ya corría 8.4.26 (no 8.4.24) cuando se abrió TS-77; `config.platform.php` seguía en 8.4.24.

> **Avisos de seguridad (2026-12-17, `TS-55`):** `composer audit` reportó 89 avisos en 16 paquetes (uno crítico, CVE-2026-149647 en `symfony/psr-http-message-bridge`) y `npm audit` 22 (2 críticos). Se resuelven con un `composer update` dirigido a esos paquetes y a `laravel/boost` (misma excepción que TS-77) y con `npm audit fix` sin `--force`. Las dos auditorías quedan en 0 (el 2026-12-21 se suma `mtdowling/jmespath.php` 2.9.4, cuyo aviso alto Packagist indexó después). Symfony pasa a 8.2 y ninguna dependencia directa cambia de mayor. Los mínimos los fijan `DependencyAdvisoriesTest` y `frontend/runtime.test.ts`; el detalle está en `docs/specs/TS-55.md`.
> - **pnpm descartado (decisión del equipo):** se mantiene npm (D2.8). Migrar toca la CI, el build de Vercel y el lockfile, y no cierra ningún aviso.
> - **Cambio de comportamiento:** desde Laravel 13.4x, la regla `email` rechaza los valores de más de 254 caracteres. En `StoreArtistRequest`, `max:255` pasa a ir antes que `email`, para mantener el mensaje de longitud de HU-05 §3.8.

**Justificación:** garantiza reproducibilidad del pipeline a lo largo de los 8 sprints y evita el desfase "pasa en local, falla en CI".
→ *ISO 25010: fiabilidad (madurez), mantenibilidad. Cubre: DoD (pipeline verde), RNF-04.*

### D2.2 — Repositorio público, con controles compensatorios obligatorios

Se decide **público** en GitHub (2026-07-21), decisión intencional del equipo que revierte la recomendación original de mantenerlo privado durante el desarrollo. El repositorio contendrá código de un cliente real (Milenium Sound), por lo que la visibilidad pública eleva la superficie de exposición si algún secreto o dato real llega a un commit.

**Controles compensatorios, obligatorios sin excepción por ser público:**
- Ningún `.env` real se versiona, en ningún momento del proyecto (ya exigido por D2.1/D8.4, aquí es innegociable).
- Ningún secreto (claves de Auth0, AWS, Resend, credenciales de BD) en código, configuración versionada o historial de commits.
- Seeder de producción sin datos reales del cliente ni de prueba (coherente con D6.8); el dataset realista en español vive solo en seeders de desarrollo/staging, nunca expuesto como parte del repo público de forma que identifique a personas o datos comerciales reales.
- Revisión de cada PR antes de merge por si arrastra datos reales o secretos, además del review obligatorio de D2.4.

**Cuenta:** el repositorio se aloja en la cuenta personal de GitHub `Bastian2704` (Sebastian), no en una organización. Mitigación para el handoff: GitHub permite transferir un repositorio a otra cuenta u organización conservando el historial completo, por lo que la transferencia a Milenium Sound al cierre del proyecto no se pierde por esta decisión.

→ *ISO 25010: seguridad (confidencialidad) — riesgo aceptado y mitigado, no eliminado. Cubre: RNF-01, RNF-02.*

---

## 3. Arquitectura general

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 3.1 | Versionado de API | DECIDIDO | Prefijo `/api/v1` aunque sea interna |
| 3.2 | Formato de error | DECIDIDO | Ver D3.1 |
| 3.3 | Paginación y filtros | DECIDIDO | Paginación estándar de Laravel |
| 3.4 | Clave primaria | DECIDIDO | UUID (ver D6.1) |
| 3.5 | Zona horaria | DECIDIDO | Ver D3.2 |
| 3.6 | Nivel de adhesión a RFC 9457 | **DECIDIDO** (2026-09-17) | **Completo**, con `type` e `instance`. Ver D3.1 |
| 3.7 | Origen del `trace_id` | **DECIDIDO** (2026-12-16) | **Solo backend**: un ULID por respuesta de error (D3.1). El frontend no envía `X-Trace-Id`; la correlación de extremo a extremo queda como trabajo futuro. Decisión del equipo |

### D3.1 — Formato estándar de error JSON

Se adopta una variante de **RFC 9457 (Problem Details for HTTP APIs)**, adaptada al formato nativo de validación de Laravel.

Las respuestas construidas por el manejador usan el media type **`application/problem+json`**. `code`, `errors` y `trace_id` son miembros de extensión del Problem Details.

```json
{
  "type": "https://trackstudio.site/errors/validation-error",
  "title": "Los datos proporcionados no son válidos",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "detail": "El archivo debe ser WAV o MP3 y no superar 500 MB.",
  "instance": "/api/v1/songs/{uuid}/versions",
  "errors": { "audio_file": ["El formato debe ser WAV o MP3."] },
  "trace_id": "01JD2K8V7Q..."
}
```

**Campos clave:**
- `code` — identificador estable en `SCREAMING_SNAKE_CASE`; es el campo sobre el que el frontend hace lógica. No cambia aunque cambien los textos.
- `errors` — solo en 422; conserva la forma nativa de Laravel (`campo → [mensajes]`).
- `trace_id` — correlación con Sentry para diagnóstico.

**Catálogo de códigos:**

| Situación | HTTP | `code` |
|---|---|---|
| Validación de datos / archivo | 422 | `VALIDATION_ERROR` |
| Token ausente o inválido | 401 | `UNAUTHENTICATED` |
| Rol sin permiso (RBAC) | 403 | `FORBIDDEN` |
| Recurso inexistente | 404 | `RESOURCE_NOT_FOUND` |
| Formato de audio no soportado | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| Archivo > 500 MB | 413 | `PAYLOAD_TOO_LARGE` |
| Hash no coincide | 422 | `AUDIO_HASH_MISMATCH` |
| Presigned URL expirada | 410 | `PRESIGNED_URL_EXPIRED` |
| Demasiadas peticiones | 429 | `RATE_LIMITED` |
| Fallo al enviar un correo (Resend) | 502 | `MAIL_DELIVERY_FAILED` |
| Error interno | 500 | `INTERNAL_ERROR` |

**Nivel de adhesión a RFC 9457 (cierra 3.6, 2026-09-17):** **completo**. Se emiten `type` e `instance` en toda respuesta de error, no solo los campos pragmáticos. El motivo original para diferirlos —que la URL de `type` apuntaba a un dominio no comprado— desapareció al confirmarse `trackstudio.site` (bloque 10). El `type` **se deriva del `code`**, no se escribe a mano: `https://trackstudio.site/errors/{code en kebab-case}` (`FORBIDDEN` → `.../errors/forbidden`). El `instance` es la ruta pedida.

> Correcciones: el 2026-09-17 se cambió `trackstudio.app` por el dominio confirmado **`trackstudio.site`**; el 2026-09-23 se alineó el slug del ejemplo (`validation` → `validation-error`) con la regla que deriva `type` desde `VALIDATION_ERROR`.

**`trace_id` mientras 3.7 siga abierto:** lo genera el **backend** como ULID en cada respuesta de error. Es el comportamiento compatible con las dos salidas posibles de 3.7 —si se decide que el frontend mande `X-Trace-Id`, el backend lo respeta y solo genera cuando falta—, así que **3.7 no bloquea** la implementación del manejador ni la Definition of Ready de las historias que dependen de D3.1.

**Implementación:** centralizada en el manejador de excepciones (`bootstrap/app.php` → `withExceptions`). Ningún controlador formatea errores. El catálogo vive en un enum backed (D4.6) cuyo **valor** es el `code` en `SCREAMING_SNAKE_CASE` — excepción deliberada a la regla de valores en minúscula de D4.6, porque ese valor es el contrato que viaja al frontend.

**Regla de seguridad:** en producción (`app.debug = false`) nunca se expone `getMessage()` de un error 500 al cliente; el detalle real va solo a Sentry, ligado al `trace_id`.

**Distinción 401 vs 403:** 401 = identidad no verificada; 403 = identidad válida sin permiso. El 403 del artista al intentar escribir es la evidencia auditable del RBAC.

**Exención (TS-44, 2026-09-28):** `GET /api/v1/health` queda fuera de este formato, también en su 503. No informa del fallo de una operación: informa del estado del sistema a un monitor. Por eso su 503 no se considera una "respuesta de error" a efectos de la regla "ningún controlador formatea errores". El contrato vive en D9.3. La excepción de BD se sigue reportando a Sentry (`report()`), así que la trazabilidad de la regla de seguridad se mantiene. **La exención es solo para esta ruta.** Cualquier otro endpoint que quiera salirse de D3.1 necesita su propia decisión en el ADR.

→ *ISO 25010: mantenibilidad, seguridad (confidencialidad). Cubre: RNF-01, RNF-02.*

### D3.2 — Zona horaria: UTC en persistencia, UTC-5 en presentación

Todos los timestamps se persisten en **UTC** (`timestamptz` de PostgreSQL, `timezone = UTC` en Laravel). La conversión a **UTC-5 (America/Guayaquil)** ocurre exclusivamente en la capa de presentación del cliente. Las fechas se transmiten en **ISO 8601 con offset explícito** (`2026-03-15T15:00:00-05:00`).

**Justificación:** un instante es un hecho absoluto; la zona horaria es solo su representación. Persistir en hora local genera ambigüedad irrecuperable (no se sabe si el offset ya fue aplicado), rompe comparaciones y ordenamientos, y no resiste el horario de verano. Aunque Ecuador no aplica DST, la persistencia en UTC es la práctica documentada por Laravel y PostgreSQL, y soporta el caso del artista conectándose desde otra zona.

→ *ISO 25010: fiabilidad (corrección funcional). Cubre: RF-07.*

**Presentación (decisión del equipo del 2026-11-04, HU-14 frontend):** el frontend muestra siempre **UTC-5 fijo** (`timeZone: 'America/Guayaquil'`), no la zona local del navegador: todos ven la misma hora, incluido un artista conectado desde otra zona. El formato lo fija la spec frontend que pinta la primera fecha ([`../specs/frontend/HU-14.md`](../specs/frontend/HU-14.md)).

---

## 4. Backend (Laravel) — CERRADO

### D4.1 — Form Requests: SÍ
Toda validación y primera autorización de entrada vive en clases Form Request dedicadas. La regla de RF-04 (WAV/MP3 ≤ 500 MB) se valida en backend aquí, no solo en el front.
→ *SOLID: SRP. ISO 25010: mantenibilidad (modularidad). Cubre: RF-04.*

### D4.2 — API Resources: SÍ
Toda salida se transforma con API Resources, filtrando campos por rol para garantizar que el artista nunca reciba datos que no le corresponden.
→ *SOLID: SRP + ISP. ISO 25010: seguridad (confidencialidad). Cubre: RF-06, RNF-01.*

### D4.3 — Eloquent directo para el dominio; interfaces (DIP) solo para servicios externos
Sin patrón Repository genérico (sobre-ingeniería para el alcance). Eloquent invocado desde los Services para artistas, producciones, canciones y versiones. Se definen contratos solo para las fronteras del sistema: `AudioStorageContract` (S3), `MailerContract` (Resend), `HashVerifierContract` (RNF-05).
→ *SOLID: DIP selectivo. ISO 25010: mantenibilidad, testeabilidad. Cubre: RNF-05, restricción "dependencias externas sin SLA".*

### D4.4 — Capas: Controllers → Services
Controladores delgados (reciben Form Request, llaman al Service, devuelven Resource). Toda la lógica de negocio (subida S3, versionado secuencial, hash, correo) vive en los Services.
→ *SOLID: SRP + OCP. ISO 25010: mantenibilidad (analizabilidad). Cubre: HU-14.*

### D4.5 — Soft delete con cascada explícita y purga diferida en S3
`SoftDeletes` en artista, producción, canción y versión. La cascada de HU-12 se maneja explícitamente en el Service (no vía `ON DELETE CASCADE`, porque el borrado lógico no es un DELETE real). Los objetos de audio en S3 se conservan al soft-delete y solo se eliminan en una purga deliberada.
→ *ISO 25010: fiabilidad (recuperabilidad), integridad. Cubre: HU-12, RNF-05.*

### D4.6 — Enums nativos de PHP casteados en Eloquent
Backed enums (PHP 8.1+) para formato de producción, estados de artista y estados de sesión. Validados con `Rule::enum()` en los Form Requests.

> **Ampliación de 2026-10-06 (`TS-49`):** el ERD completo añade el estado de canción (`por_hacer`/`en_progreso`/`finalizada`) y el estado de subida de versión (`pendiente`/`verificada`/`fallida`). Los estados de sesión quedan en `solicitada`/`confirmada`/`cancelada`. En BD todos se guardan como `varchar` + `CHECK`, con valores en español ([`docs/erd/modelo-completo.md`](../erd/modelo-completo.md) §2, I6).
→ *ISO 25010: fiabilidad (madurez). Cubre: RF-01, RF-02, RF-07.*

### D4.7 — Pruebas: Pest
Pest (construido sobre PHPUnit) como framework de pruebas. Se testean Form Requests, Services (mockeando interfaces externas) y endpoints (feature tests de RBAC).
→ *ISO 25010: mantenibilidad (testeabilidad). Cubre: HU-24, HU-25.*

### D4.8 — RBAC: rol desde claim del JWT de Auth0, autorizado con Policies/Gates
Una **Action de Auth0** inyecta el rol como custom claim namespaced (`https://trackstudio.site/roles`). El JWT lo valida el **guard stateless `auth0-api`** del SDK oficial, y el claim de rol se extrae en el punto de extensión que el propio SDK expone (`UserRepositoryContract::fromAccessToken()`); la autorización fina se resuelve con Policies por recurso.

> **Corrección de 2026-09-17:** este punto decía "Auth0 SDK v4.x". El paquete real para Laravel es **`auth0/login` v7.x** (namespace `Auth0\Laravel`); no existe una v4 con esa API, y la v8 está en beta. Detectado en el handoff de backend del 31-ago-2026 §8.1 y aplicado aquí. El namespace del claim se lee de **una sola** clave de config (`config('auth0.roles_claim')` ← `AUTH0_ROLES_CLAIM`), idéntica en la Action de Auth0, el backend y el frontend. Las credenciales (hash bcrypt/argon2id) residen en Auth0; el backend nunca las almacena ni las ve — se documenta, no se implementa.
→ *SOLID: OCP + SRP. ISO 25010: seguridad (autenticidad, control de acceso). Cubre: RNF-01, RNF-02.*

### Flujo de request resultante

```
Request
 → Middleware (valida JWT Auth0, extrae rol del claim)
 → Form Request (valida datos + WAV/MP3 ≤500MB, autoriza)
 → Controller (delgado)
 → Policy (RBAC por recurso)
 → Service (lógica de negocio, cascadas, orquestación)
     → Eloquent (dominio propio)
     → AudioStorageContract / HashVerifierContract / MailerContract (DIP)
 → API Resource (filtra campos por rol)
 → JSON consistente (D3.1)
```

---

## 5. Frontend (React)

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 5.1 | Estado del servidor | DECIDIDO | TanStack Query (cachea y revalida presigned URLs) |
| 5.2 | Reproductor | DECIDIDO | wavesurfer.js (waveform + timestamps, en vez de Web Audio API cruda) |
| 5.3 | UI | DECIDIDO | Tailwind + shadcn/ui |
| 5.4 | Formularios | DECIDIDO | React Hook Form + Zod |
| 5.5 | Cliente HTTP | DECIDIDO | axios (con interceptor que lee `code` de D3.1) |
| 5.6 | Routing | DECIDIDO | Rutas protegidas por rol |
| 5.7 | Almacenamiento del token | DECIDIDO | Ver D5.1 |
| 5.8 | Estado global | **DECIDIDO** (2026-12-16) | **Sin librería de estado global.** El estado del servidor vive en TanStack Query y el resto es estado local de los componentes; no surgió estado compartido que lo justifique. Decisión del equipo |

### D5.1 — Access token en memoria, gestionado por el SDK de Auth0 para React

El access token se mantiene **en memoria** mediante el caché por defecto de `@auth0/auth0-react`. **Nunca** se persiste en `localStorage` ni `sessionStorage`. La continuidad de sesión tras recargar se resuelve con **refresh tokens con rotación** gestionados por el SDK, de forma transparente para el usuario.

**Modelo de amenaza:** cualquier almacenamiento legible por JavaScript es legible por un XSS. `localStorage` es persistente y totalmente accesible; `sessionStorage` solo reduce la ventana temporal sin resolver el fondo. La memoria volátil minimiza la superficie de exposición.

**Controles complementarios obligatorios:**
- Content Security Policy (CSP) estricta como defensa principal contra XSS.
- Dependencias pinneadas con lockfile versionado (D2.1).
- Sanitización de todo input renderizado en el DOM.

> **CSP aplicada (2026-12-21, `TS-56`, decisión del equipo).** Vercel sirve la política desde `frontend/vercel.json` para todas las rutas. Es una sola política para staging y producción, porque comparten proyecto de Vercel, tenant de Auth0 y bucket (D9.5). No usa comodines, con el mismo criterio que D7.5 y el CORS de la API.
>
> | Directiva | Fuentes | Motivo |
> |---|---|---|
> | `default-src` | `'self'` | Base para las directivas que no se nombran |
> | `script-src` | `'self'` | La defensa contra XSS: sin `'unsafe-inline'` ni `'unsafe-eval'`. El HTML del build solo carga el bundle del propio origen, y Zod corre en modo `jitless` para no probar `new Function` |
> | `style-src` · `font-src` · `img-src` | `'self'` | Tailwind, las fuentes de Inter y el favicon salen del build |
> | `worker-src` | `'self'` | El worker del análisis (`TS-91`) y el del SDK de Auth0, que guarda los refresh tokens fuera del hilo principal. El de Auth0 se sirve como asset (`workerUrl`), porque el SDK lo crearía desde `blob:` |
> | `connect-src` | `'self'`, el tenant de Auth0, las API de staging (Railway) y de producción (`api.trackstudio.site`) y el bucket | `/oauth/token` para la renovación (este punto), las llamadas con Bearer y la subida por POST firmado (D7.1) |
> | `media-src` | `'self'`, `blob:` y el bucket | El `<audio>` con la URL firmada (D7.6) y la duración que se lee del archivo local antes de subirlo |
> | `frame-src` · `object-src` · `frame-ancestors` | `'none'` | El SDK de Auth0 no usa el iframe de autenticación silenciosa (`useRefreshTokensFallback` es falso). Sin plugins y sin que otro sitio embeba la app |
> | `base-uri` · `form-action` | `'self'` | Ningún formulario envía de forma nativa. El login y el logout son navegaciones |
>
> Los hosts exactos viven solo en `vercel.json`. `frontend/vercel.test.ts` compara la política completa con la de la spec, así que cualquier fuente o directiva nueva (`'unsafe-inline'`, un comodín, un origen de más) pone la suite en rojo. Contrato y pasos en `docs/specs/frontend/TS-56.md`. **Despliegue en dos pasos:** primero `Content-Security-Policy-Report-Only` en staging y, cuando el recorrido no muestre violaciones, la cabecera definitiva.

**Modelo de auth del backend:** *stateless*. El SPA envía el JWT como Bearer en cada request; el middleware lee el rol del claim (coherente con D4.8). Sin BFF ni sesión server-side.

**Alternativa evaluada y descartada — cookie `httpOnly` + BFF:** objetivamente más resistente al robo de token por XSS (el token nunca llega al navegador), y soportada nativamente por el SDK de Auth0 para Laravel en modo autenticación. Se descarta por quedar fuera del alcance de la arquitectura SPA desacoplada: exigiría dominio propio con subdominios compartidos (el split Vercel/Railway obliga a `SameSite=None`, que debilita la protección CSRF que motivaba el patrón), store de sesión en BD/Redis (el driver de cookie de Laravel no es viable en producción por el límite de 4 KB), protección CSRF explícita, y modificaciones al modelo C4, a D4.8 y a la estimación del Sprint 1.

→ *ISO 25010: seguridad (confidencialidad, control de acceso). Cubre: RNF-01, RNF-02.*

---

## 6. Base de datos

### D6.1 — Clave primaria: UUID en todas las tablas
UUID nativo de PostgreSQL en PK y FK (`HasUuids` en modelos, `foreignUuid()` en migraciones). Previene enumeración de recursos por ID secuencial.
→ *ISO 25010: seguridad (confidencialidad). Cubre: RNF-01.*

### D6.2 — `artists` y `users` son entidades separadas
Enlazadas por `user_id` **nullable**. El productor crea el artista (nombre + correo) sin cuenta asociada; la cuenta nace cuando el artista se registra en Auth0. El campo nullable expresa las dos etapas del ciclo de vida.
→ *Cubre: RF-01, HU-05.*

### D6.3 — Estados del artista mediante enum
`invitado` (creado, correo enviado, sin cuenta) → `activo` (cuenta enlazada) → `inactivo` (desactivado por el productor). Backed enum casteado en Eloquent (coherente con D4.6).
→ *Cubre: RF-01, HU-06.*

### D6.4 — Enlace cuenta↔artista por token de invitación
Al crear el artista se genera un token único con expiración; el correo (Resend) incluye el enlace de registro. Al volver del registro en Auth0, el token identifica inequívocamente el registro a enlazar. El email se usa como validación secundaria, nunca como mecanismo único (el artista podría registrarse con otro correo y el enlace fallaría silenciosamente). Campos en `artists`: `invitation_token`, `invited_at`, `invitation_expires_at`.

> **Nota de 2026-10-04 (`TS-16`):** el token se emite al **invitar**, no al registrar. HU-05 (S2) crea el artista con estado `invitado` y los tres campos de invitación en `NULL`; el envío por Resend llega en S5 (`ts-32`) y la invitación forma parte de HU-20. Generar el token en el alta dejaría tokens sin enviar que caducarían antes de usarse. El mecanismo de esta decisión no cambia: solo el momento de emisión.

> **Ampliación de 2026-11-17 (`TS-87`): correos del flujo de revisión.** Resend, a través del mismo `MailerContract` que crea HU-20 para la invitación (D4.3), envía también los avisos de la revisión (`TS-94`, S6):
>
> | Evento | Destinatario | Dirección |
> | --- | --- | --- |
> | Una versión queda `en_revision` (al verificarse, HU-14) | Artista dueño de la producción con acceso vigente y `status` distinto de `inactivo` (§3.7 del ERD) | `artists.email` |
> | El artista aprueba o pide cambios (`TS-92`) | Productor que subió la versión | `users.email` de `versions.uploaded_by` |
>
> - **Destinatario del aviso de decisión:** es quien subió la versión. El rol no se persiste (D4.8), así que no hay una lista local de productores, y consultar la Management API de Auth0 en cada decisión sería una dependencia nueva para un aviso. Si `users.email` es nulo, no se envía y queda registrado.
> - **Si no hay acceso vigente** al verificarse la versión, no se envía nada. Cuando el acceso se otorga después, el aviso de HU-20 cubre ese caso.
> - **Envío síncrono, después del commit** (`DB::afterCommit`): no hay worker de colas desplegado (propuesta de la ampliación §3), y montarlo sería infraestructura nueva del equipo (`CLAUDE.md` §0.6).
> - **Un fallo de envío no deshace la acción:** la decisión o la verificación ya quedaron guardadas. El error se registra en el log y en Sentry (D9.3), sin reintento. La respuesta HTTP no cambia. Un aviso que no llegó no invalida un dato del dominio, y reintentar sin cola obligaría a guardar el estado del envío.
> - Plantillas, asunto y textos: spec de `TS-94`. El corte de alcance del S6 (correos primero, propuesta §8) deja esta parte sin implementar sin afectar al flujo.

> **Enmienda de 2026-12-07 (`TS-94`, decisión del equipo): destinatario del aviso de decisión.** El aviso ya no va a `users.email` de `versions.uploaded_by`, sino a la dirección configurada en el backend, `STUDIO_PRODUCER_EMAIL` (`config('app.studio_producer_email')`). El motivo es que `users.email` nunca se llena: la identidad local nace solo de `auth0_sub` y el access token no garantiza el claim `email`. Con un solo productor (varios productores se descartó el 2026-11-23), basta una variable del entorno. El equipo la define en Railway (`CLAUDE.md` §0.6) y no va al repo (D2.2). Si no está definida, no se envía y queda registrado, igual que en la regla anterior para `users.email` nulo. El resto de esta ampliación no cambia. Detalle en [`docs/specs/backend/TS-94.md`](../specs/backend/TS-94.md) §3 y §7.

→ *ISO 25010: seguridad (autenticidad). Cubre: RF-01, RF-06.*

### D6.5 — Acceso a producciones vía pivote `production_access`
Campos: `production_id`, `artist_id`, `granted_at`, `revoked_at`, `granted_by`. **La revocación no borra la fila**, marca `revoked_at` — esto produce historial auditable de accesos, evidencia directa de RNF-01. La consulta de acceso vigente es: existe fila con `revoked_at IS NULL`.

> **Enmienda de 2026-10-06 (`TS-49`):** el sujeto del acceso pasa de `user_id` a **`artist_id`**. HU-20 otorga el acceso y envía la invitación en el mismo paso, cuando el artista puede no tener todavía cuenta en Auth0. Con `user_id` habría hecho falta un usuario ficticio o una FK nullable. Para resolver el acceso, la cadena es: usuario → `artists.user_id` → `production_access.artist_id`. Solo recibe acceso el artista dueño de la producción, y esa regla la aplica el Service, no el esquema. Diseño físico en [`docs/erd/modelo-completo.md`](../erd/modelo-completo.md) §3.7.
→ *Cubre: RF-06, HU-20, HU-21.*

### D6.6 — Convenciones de nombres: estándar de Laravel

| Elemento | Convención | Ejemplo |
|---|---|---|
| Tablas | plural, `snake_case` | `artists`, `studio_sessions` |
| Tablas pivote | singular, orden alfabético | `production_access` |
| Columnas | `snake_case` | `version_number` |
| Claves foráneas | `{singular}_id` | `artist_id`, `song_id` |
| Clave primaria | `id` (uuid) | — |
| Timestamps | `created_at`, `updated_at`, `deleted_at` | — |
| Booleanos | prefijo `is_` / `has_` | `is_active` |

→ *ISO 25010: mantenibilidad (analizabilidad).*

### D6.7 — Estrategia de índices
- Índice explícito en **cada FK** (PostgreSQL no los crea automáticamente; omitirlos degrada los JOINs y golpea RNF-03).
- Únicos de negocio como mecanismo de integridad: `(song_id, version_number)` garantiza el versionado secuencial de HU-14; `email` único en `users`; `invitation_token` único; `name` y `email` de `artists` únicos entre los artistas vigentes (`TS-16`; definición exacta en [`docs/erd/modelo-sprint-2.md`](../erd/modelo-sprint-2.md) §2.1).
- **Índice único parcial** sobre `(production_id, artist_id) WHERE revoked_at IS NULL` — permite historial completo de accesos e impide simultáneamente dos accesos activos duplicados (sujeto `artist_id` desde la enmienda de D6.5 del 2026-10-06).
- Índice en `studio_sessions.starts_at` para consultas por rango del calendario.
- **Ampliación de 2026-10-06 (`TS-49`):** únicos parciales `(artist_id, lower(name))` en `productions` y `(production_id, lower(name))` en `songs`, ambos `WHERE deleted_at IS NULL`. Índice compuesto `(version_id, timestamp_ms)` en `comments`, que cubre la FK y el orden de HU-18. **Restricción de exclusión** en `studio_sessions` sobre `tstzrange(starts_at, ends_at, '[)')` para las sesiones `confirmada`: impide los solapes incluso con escrituras concurrentes y no requiere `btree_gist`. Inventario completo en [`docs/erd/modelo-completo.md`](../erd/modelo-completo.md) §6.
- Contención deliberada: no se indexa más allá de lo anterior, para no penalizar escrituras ni consumir el límite de 5 GB.

→ *ISO 25010: eficiencia (comportamiento temporal), fiabilidad (integridad). Cubre: RNF-03, RNF-05.*

### D6.8 — Seeders y factories
- **Factories** de Laravel + Faker para todos los modelos; base de los tests de Pest.
- **Seeder de producción:** exclusivamente la cuenta real del productor. Sin datos ficticios.
- **Seeder de desarrollo/staging:** dataset realista en español para Sprint Reviews y la prueba de aceptación (HU-28), incluyendo al menos una canción con **cuatro versiones paralelas** — el escenario que motivó el proyecto.
- Separación estricta por ambiente.

→ *ISO 25010: mantenibilidad (testeabilidad). Cubre: HU-24, HU-25, HU-28.*

### D6.9 — Sin pooler de conexiones dedicado
No se incorpora PgBouncer ni pooler externo. La arquitectura es single-tenant para un único estudio con dos roles y concurrencia esperada de pocos usuarios simultáneos, muy por debajo del límite de 100 conexiones de Railway. Se documenta el presupuesto de conexiones (workers × conexiones por worker) y se monitorea el conteo activo vía `pg_stat_activity` como verificación empírica. Se descarta el pooler por sobre-ingeniería respecto a la carga real.
→ *ISO 25010: eficiencia (utilización de recursos). Cubre: restricción Railway Hobby.*

### D6.10 — Backups: GitHub Actions → S3

**Contexto verificado:** Railway **no** incluye backups automáticos en el plan Hobby (están limitados al plan Pro).

**Mecanismo:** workflow programado en GitHub Actions (`schedule: cron`) que ejecuta `pg_dump` contra la instancia de Railway, comprime el volcado y lo sube al **bucket S3 existente** bajo el prefijo `db-backups/`. Credenciales vía GitHub Secrets.

**Cadencia y retención:** **2 respaldos por sprint** — uno a mitad de sprint y uno al cierre, alineado con la Sprint Review. Con sprints de 2 semanas equivale a cadencia semanal; 16 respaldos acumulados a lo largo del proyecto.

**Nomenclatura:** `db-backups/sprint-{n}/backup_{YYYYMMDD_HHMM}.sql.gz` — trazable contra la planificación SCRUM.

**Verificación:** se documenta al menos una **restauración de prueba** (`pg_restore` a base temporal) con evidencia de integridad. Un backup no restaurado es una suposición, no una garantía.

**Costo:** USD 0 — reutiliza GitHub Actions (ya en el pipeline) y el bucket S3 (ya presente para audio), sin proveedores adicionales.

**Alternativas evaluadas:** Railway Pro (rompe la restricción de presupuesto); Railway Cron + plantilla de backup (consume el crédito de USD 5); dumps en repositorio Git (descartada por mezclar datos personales con código); Cloudflare R2 (viable, descartada para no añadir un proveedor más).

→ *ISO 25010: fiabilidad (recuperabilidad), integridad de datos. Cubre: RNF-04, RNF-05.*

### Estado del ERD — **CERRADO** (`TS-49`, 2026-10-06)

El ERD completo de las ocho entidades está aprobado. Fuentes de verdad:

- [`docs/erd/modelo-completo.md`](../erd/modelo-completo.md): diseño objetivo de `users`, `artists`, `productions`, `songs`, `versions`, `comments`, `production_access` y `studio_sessions`, con invariantes, diagrama Mermaid, trazabilidad RF/HU e inventario de restricciones.
- [`docs/erd/modelo-minimo-sprint-1.md`](../erd/modelo-minimo-sprint-1.md) (`TS-54`, congelado) y [`docs/erd/modelo-sprint-2.md`](../erd/modelo-sprint-2.md) (delta de S2): mandan para `users`, `artists` y `productions`.

Cerrar el ERD **no autoriza migrar**. Cada tabla se crea en la historia que la consume, con su spec aprobada y sus tests en rojo (`modelo-completo.md` §7), y mientras tanto sigue vigente el veto de `CLAUDE.md` §5.

Decisiones aprobadas en `TS-54`, que se mantienen:

- `users.email` es nullable y único: el access token no garantiza ese claim y la identidad local puede nacer desde `auth0_sub`.
- `users` no persiste `role`: el claim del JWT continúa siendo la única fuente autoritativa (D4.8).
- **Ampliación `TS-16` (2026-10-04):** `artists.name` y `artists.email` son únicos entre los artistas vigentes (`modelo-sprint-2.md` §2.1).

Decisiones aprobadas en `TS-49` (2026-10-05/06):

- **`productions`** (slice aprobado el 2026-10-05, antes de `TS-19`): pertenece siempre a un artista, el formato es `sencillo | ep | album`, el nombre es único por artista entre las producciones vigentes y no guarda totales.
- **Reglas de formato por número de canciones, no por duración:** sencillo 1, EP 2–6, álbum ≥ 7. Solo bloquean los máximos. Sustituye el AC «EP no supera 30 min» de HU-09 (`TS-20`).
- **Catálogo de estados del artista:** se mantiene `invitado`/`activo`/`inactivo` (D6.3). Se corrigen los AC de HU-07 (`TS-18`).
- **`production_access` contra `artist_id`** (enmienda de D6.5 y D6.7), y solo para el artista dueño, como regla del Service.
- **La duración del audio vive solo en `versions.duration_ms`** (la reporta el frontend al confirmar la subida). Solo acota la marca de tiempo de los comentarios.
- **`versions`:** la fila se crea al firmar, en estado `pendiente`, y la verificación de D7.4 la pasa a `verificada` o `fallida`. El único `(song_id, version_number)` es total, así que los números no se reutilizan aunque haya huecos. `label` es opcional y, si falta, se muestra «v{n}».
- **`comments`:** no se pueden editar y se borran físicamente (D4.5 no los incluye).
- **`studio_sessions`:** siempre pertenecen a una producción. Una restricción de exclusión impide solapar sesiones `confirmada`, y la cancelación y el rechazo son estados, no borrados.
- **Formato del ERD:** Mermaid dentro de documentos Markdown versionados en `docs/erd/`, con enfoque design-first (se diseña y aprueba antes de migrar).

Ampliación de alcance (`TS-87`, aprobada por el equipo el 2026-11-18):

- `productions.due_date`, `versions.change_category` y `versions.analysis` (`jsonb`), y la tabla `version_reviews` (`modelo-completo.md` §3.3, §3.5 y §3.9).
- El texto del motivo reutiliza `versions.description` y es obligatorio cuando la canción ya tiene una versión verificada.
- Una decisión por versión. El estado de revisión (`en_revision`, `superada`, `aprobada`, `cambios_pedidos`) se deriva y no se guarda.

---

## 7. Almacenamiento y subida de audio (S3) — **CERRADO** (2026-08-18)

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 7.1 | ¿Subida directa navegador→S3 (presigned URL) o vía backend? | DECIDIDO | Presigned POST directo (enmienda 2026-10-20; antes PUT) — ver D7.1 |
| 7.2 | Multipart upload + feedback de progreso (RNF-03) | DECIDIDO | Una sola petición (POST de formulario) por ahora — ver D7.2 |
| 7.3 | Convención de S3 keys + versionado secuencial (`artist/prod/song/v{n}.ext`) | DECIDIDO | UUIDs, ver D7.3 |
| 7.4 | Hash (RNF-05): ¿cliente antes de subir, ETag de S3, o backend? | DECIDIDO | ETag de S3, ver D7.4 |
| 7.5 | CORS del bucket | DECIDIDO | Ver D7.5 |
| 7.6 | Expiración de presigned URLs + refresco por sesión | DECIDIDO | 15 min, ver D7.6 |
| 7.7 | Validación WAV/MP3 ≤ 500 MB en front y back | DECIDIDO | Ver D7.7 |
| 7.8 | Versioning, cifrado y lifecycle del bucket | DECIDIDO (2026-10-20) | Ver D7.8 |
| 7.9 | ¿Dónde se calcula el análisis técnico del audio? | DECIDIDO (2026-11-18, `TS-87`) | En el navegador, al subir. Ver D7.9 |
| 7.10 | Chequeo técnico: umbrales y efecto | **PARCIAL** (`TS-87`) | Advierte y no bloquea; los valores esperan la confirmación del productor. Ver D7.10 |

**Nota:** con Railway (5 GB de disco, 100 conexiones) y archivos de hasta 500 MB, la subida directa navegador→S3 es prácticamente obligatoria. 7.3 aborda el dolor original del estudio (versiones duplicadas sin nomenclatura).

### D7.1 — Subida directa navegador→S3 vía presigned POST (2026-08-18, enmendada 2026-10-20)

> **Enmienda de 2026-10-20 (HU-13, `TS-24`), decisión del equipo:** el mecanismo pasa de **presigned PUT** a **presigned POST** (formulario de S3 con política firmada, `Aws\S3\PostObjectV4`). Motivo: D7.7 exige que S3 imponga el tipo y el tamaño, y una presigned PUT firmada con `aws-sdk-php` no puede hacerlo. `SignatureV4::moveHeadersToQuery()` quita de la firma `content-length` (`getHeaderBlacklist()`) y `content-type` (`getPresignHeaderDenyList()`), así que S3 aceptaría cualquier tipo y tamaño. La política del POST sí admite `content-length-range` y una condición exacta sobre `Content-Type`. Se descartaron la PUT con un `SignatureV4` heredado (depende de métodos protegidos del SDK) y la PUT sin condición (incumple D7.7 hasta S4). El resto de D7.1 no cambia: el archivo nunca toca Railway, el Form Request y la Policy actúan antes de firmar y la firma es local, sin llamada a S3. Donde este bloque dice «PUT», léase el POST de formulario.

Se descarta el paso del archivo por el backend. **Mecanismo:** el frontend pide al backend una presigned URL; el Form Request valida la producción/canción/artista y la Policy autoriza antes de firmar; el backend firma la URL vía `AudioStorageContract` (S3), acotada al key de destino y con expiración corta; el navegador sube el archivo directamente a S3 con esa URL — el archivo nunca toca Railway.

**Justificación:** Railway (5 GB de disco, límite de conexiones del plan Hobby) no puede absorber archivos de hasta 500 MB pasando por el servidor sin arriesgar agotar disco/memoria en subidas concurrentes. Además, el feedback de progreso (RNF-03) depende de que el backend responda rápido con la URL firmada — una operación de milisegundos, independiente del tamaño del archivo — mientras que la vía backend haría depender ese feedback de que el archivo cruce Railway primero.

**Aclaración de RNF-03:** "no debería tomar más de 3 segundos" no puede referirse a la transferencia completa del archivo (físicamente imposible para 500 MB en una conexión residencial/de estudio). Se interpreta como **tiempo hasta el primer feedback visible de progreso** (arranque de la subida), que con presigned PUT no depende del tamaño del archivo. **Pendiente:** confirmar el redactado exacto de RNF-03 en la tesis y dejarlo explícito en el plan de medición (11.5).

→ *ISO 25010: eficiencia (comportamiento temporal), restricción Railway Hobby. Cubre: RNF-03, RNF-05.*

### D7.2 — Una sola petición, multipart diferido (2026-08-18)

> **Enmienda de 2026-10-20:** la petición única es ahora un `POST` `multipart/form-data` con los campos de la política seguidos del archivo (D7.1). El progreso se sigue leyendo de `XMLHttpRequest.upload` y el compromiso es el mismo: sin reintento parcial. «Multipart» en esta decisión se refiere al *multipart upload* de S3 por partes, no al `multipart/form-data` del formulario.

El navegador sube el archivo completo en una sola petición HTTP a la presigned URL, con el progreso obtenido escuchando el evento `progress` de `XMLHttpRequest` (fetch no expone progreso de subida nativamente). Si la conexión se corta a mitad de la subida, se reinicia desde cero — no hay reintento parcial.

**Justificación:** entrega la funcionalidad completa (subida + feedback de progreso) con la menor complejidad posible para el Sprint en que se implemente. Se acepta el riesgo de reinicio completo ante fallo de conexión como compromiso deliberado de alcance, no como omisión.

**Diferido, no descartado:** si el cronograma lo permite, se evalúa migrar a multipart upload real de S3 (`CreateMultipartUpload` → N presigned URLs por parte ≥5 MB → `CompleteMultipartUpload`), que da reintento por parte en vez de reinicio completo y progreso más granular. Revisar esta decisión antes de cerrar el bloque 7 en Sprint 3–4, con el volumen real de canciones grandes como referencia.

→ *ISO 25010: mantenibilidad (simplicidad de implementación) sobre fiabilidad (recuperabilidad) — compromiso explícito, revisable. Cubre: RNF-03 (parcial).*

### D7.3 — Convención de S3 keys: UUIDs, `version_number` como espejo de la tabla `versions` (2026-08-18)

**Patrón:** `{artist_id}/{production_id}/{song_id}/v{version_number}.{ext}`, con los tres primeros segmentos siendo los UUID (D6.1) de `artists`, `productions` y `songs` — no nombres ni slugs legibles.

**`v{n}`:** no es un contador aparte en S3; es literalmente el `version_number` de la fila correspondiente en `versions` (el único de negocio `(song_id, version_number)` ya está en D6.7). Key de S3 y fila de base de datos quedan así imposibles de desincronizar por diseño — no hay dos fuentes de verdad para el número de versión.

**`ext`:** se conserva la extensión original del archivo subido (`wav`/`mp3`), dentro de lo que valide 7.7.

**Justificación:** usar UUIDs en vez de nombres/slugs evita exponer nombres de canciones, producciones o artistas en las keys del bucket S3 — relevante porque el repo es público (D2.2) y el proyecto maneja datos reales de un cliente. Evita también la necesidad de resolver colisiones de slugs o de renombrar keys si el artista o la canción cambian de nombre después.

→ *ISO 25010: seguridad (confidencialidad), mantenibilidad (integridad referencial). Ataca el dolor original del estudio (versiones duplicadas sin nomenclatura). Cubre: RNF-01.*

### D7.4 — Hash de integridad: ETag de S3, verificado por el backend con `HeadObject` (2026-08-18)

**Mecanismo:** tras el PUT, el frontend le informa al backend que la subida terminó (junto con el ETag que S3 devolvió). El backend **no confía ciegamente en ese dato**: hace su propia llamada `HeadObject` a S3 sobre la key recién subida y compara el ETag que S3 reporta contra el esperado, vía `HashVerifierContract` (D4.3). Solo si coincide se marca la versión como íntegra.

**Por qué no el hash del cliente (SHA-256 antes de subir):** exige leer y hashear hasta 500 MB en el navegador del artista, lo que compite con el presupuesto de tiempo de RNF-03 (arranque rápido de la subida) y no aporta verificación real adicional si el backend igual necesita confirmar contra S3 de forma independiente — ver la comparación completa discutida antes de esta decisión.

**Por qué no descargar y hashear en el backend:** implicaría volver a traer cada archivo de hasta 500 MB desde S3 hacia Railway solo para calcular su hash, contradiciendo directamente la razón de ser de D7.1 (el archivo nunca toca el servidor).

**Suficiencia de MD5:** el ETag de S3 (para uploads no-multipart) es el MD5 del archivo. MD5 no es criptográficamente robusto frente a manipulación deliberada, pero el caso de uso de RNF-05 es detectar **corrupción accidental** en la subida, no un ataque — para eso MD5 es suficiente.

**Con el POST de 2026-10-20:** un POST de formulario sube el objeto en una sola parte, así que el ETag sigue siendo el MD5 del archivo y esta decisión no cambia.

**⚠️ Acoplada a D7.2 — revisar si cambia:** esta decisión depende de que la subida sea PUT simple (D7.2). Si en algún momento se activa multipart upload real de S3, el ETag **deja de ser un MD5 simple del archivo completo** (pasa a ser un hash-de-hashes de las partes) y esta verificación deja de funcionar tal cual está descrita. Cualquier revisión futura de D7.2 hacia multipart **debe revisar D7.4 en la misma conversación**, no por separado.

→ *ISO 25010: fiabilidad (integridad de datos), eficiencia (comportamiento temporal). Cubre: RNF-05.*

### D7.5 — CORS del bucket (2026-08-18)

**Orígenes permitidos:** `localhost` (dev, puerto de Vite) + dominio de staging en Vercel + dominio de producción, una vez que existan. Nunca `*` — con presigned PUT, un CORS abierto permitiría que cualquier sitio use las URLs firmadas si llegan a filtrarse.

**Métodos:** `POST` (subir, desde la enmienda de D7.1 del 2026-10-20; antes `PUT`) y `GET` (por si en el futuro se sirve audio directo desde S3 con URL firmada en vez de proxy por el backend — todavía no decidido, es de la HU de reproducción). No se habilitan `PUT`, `DELETE` ni `*`. **Aplicado por el equipo (2026-10-20, `TS-42`):** el CORS del bucket permite `POST` y `GET`.

**Headers:** `Content-Type` permitido en la solicitud; `ExposeHeaders` debe incluir `ETag` explícitamente (los navegadores no lo exponen a JS por defecto sin esto), necesario para D7.4.

**Aplicado por el equipo (2026-11-03, `TS-25`):** configuración vigente del bucket, que sustituye a la anterior (no se guardó una copia de la anterior):

```json
[{ "AllowedOrigins": ["http://localhost:5173", "https://trackstudio-staging.vercel.app"],
   "AllowedMethods": ["POST", "GET"], "AllowedHeaders": ["*"],
   "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 }]
```

Cierra el drift de los handoffs v31–v33 (CORS con `PUT`, sin `POST` y sin `ExposeHeaders`). `AllowedHeaders` pasa de `Content-Type` a `*`, porque el POST `multipart/form-data` de D7.1 no se limita a esa cabecera. No abre acceso: el origen sigue cerrado a la lista y lo que S3 acepta lo fija la política firmada (D7.7).

**⚠️ Revisar esta decisión en estos momentos concretos, no antes:**
1. **El día del primer despliegue a staging en Vercel** (ya está en el checklist de `sprint-01-guia-arranque.md` §6, "CORS resuelto el mismo día del primer despliegue") — recién ahí se conoce el dominio real de Vercel a agregar a la lista de orígenes.
2. **Cuando se configure el dominio de producción** (`trackstudio.site` o un subdominio) sobre Vercel — agregar ese origen a la lista.
3. **Cuando se decida cómo se reproduce el audio** (HU de reproducción, todavía no diseñada): si se opta por servir el audio directo desde S3 con presigned GET, `GET` ya está habilitado; si se opta por proxy vía backend, `GET` en el bucket deja de ser necesario y se puede retirar. **Resuelta el 2026-11-04 (HU-16, `TS-27`), decisión del equipo:** el audio se sirve directo desde S3 con una URL firmada de `GetObject` (15 min, D7.6), sin proxy por el backend (contrato en `docs/specs/backend/HU-16.md`). `GET` se mantiene en el CORS del bucket.

→ *ISO 25010: seguridad (control de acceso). Cubre: RNF-01, RNF-02.*

### D7.6 — Expiración de presigned URLs: 15 minutos, sin refresco de una subida en curso (2026-08-18)

**Expiración: 15 minutos.** Margen dentro del rango 10-15 min evaluado — suficiente para subir un archivo de 500 MB incluso en una conexión lenta (a 1 MB/s, ~8 minutos) sin dejar la URL viva durante horas si llega a filtrarse (log, captura de pantalla, historial del navegador).

**Con el POST (enmienda de D7.1):** los 15 minutos son la `expiration` de la política firmada. S3 la comprueba al recibir la petición y rechaza con 403 una política caducada.

**No hay "refresco" de una URL en uso:** con PUT simple (D7.2), si la URL expira a mitad de una subida, no existe manera de extender esa subida en curso — S3 simplemente rechaza el resto de la petición. El frontend debe detectar el fallo (403/expirada) y pedir una **URL nueva**, lo que reinicia la subida desde cero. Esto es consistente con el compromiso ya aceptado en D7.2 (sin reintento parcial).

**"Por sesión" = por intento, no persistente:** cada vez que el artista/productor inicia una subida, el frontend pide una presigned URL nueva (pasando de nuevo por Form Request + Policy). No se reutilizan URLs entre intentos ni se guardan para uso posterior — evita que una URL vieja y ya usada quede disponible para reintentos no autorizados.

→ *ISO 25010: seguridad (control de acceso), eficiencia (comportamiento temporal). Cubre: RNF-01, RNF-02, RNF-03.*

### D7.7 — Validación WAV/MP3 ≤ 500 MB: en front, y como condición de la propia presigned URL (2026-08-18)

**Tamaño:** el frontend valida `≤ 500 MB` antes de pedir la presigned URL (rechazo inmediato). El backend no puede inspeccionar el archivo después de subido (D7.1: nunca toca Railway), así que la validación real de tamaño va como condición `content-length-range` de la política firmada (presigned POST, enmienda de D7.1 del 2026-10-20) — S3 rechaza directamente cualquier subida fuera de rango, sin que el backend tenga que hacer nada más. El rango es exacto: mínimo y máximo iguales al `size_bytes` declarado, que el Form Request ya acotó a ≤ 500 MB (contrato en `docs/specs/backend/HU-13.md`).

**Formato (WAV/MP3):** el frontend valida extensión/`Content-Type` antes de subir. El Form Request valida el `Content-Type` declarado al pedir la URL, y ese mismo valor se fija como condición exacta (`eq`) de la política firmada (S3 rechaza si el `Content-Type` del formulario no coincide).

**Verificación ligera de magic bytes — mejora de UX, no control de seguridad:** el frontend además lee los primeros bytes del archivo (`RIFF....WAVE` para WAV, sync frame/tag `ID3` para MP3) antes de pedir la URL, para detectar archivos corruptos o mal renombrados sin gastar minutos subiéndolos. Es barato (no requiere leer el archivo completo) y mejora la experiencia, pero **no es una garantía de seguridad** — se puede evadir fácilmente y no pretende serlo.

**Por qué no hay validación de contenido real ni escaneo server-side:** el proyecto tiene usuarios cerrados y autenticados (RBAC, D4.8), y el backend nunca abre ni ejecuta el archivo — quien lo reproduce es wavesurfer.js, en el navegador. El escenario de riesgo de "ejecutable disfrazado de `.wav`" requeriría que otro usuario lo descargue y lo ejecute manualmente, fuera del control de la aplicación. Construir escaneo server-side (ej. Lambda sobre el bucket) sería sobre-ingeniería para este alcance y además contradice la razón de ser de D7.1.

→ *ISO 25010: fiabilidad (validación de entrada), eficiencia. Cubre: RF-04, RNF-03.*

### D7.8 — Versioning, cifrado y lifecycle del bucket (2026-10-20)

Añadida al aplicar `TS-42`: sus criterios pedían versioning, cifrado y lifecycle «según D7.x», pero D7.1-D7.7 no los decidían. Decisión del equipo.

**Cifrado:** SSE-S3 (`AES256`) por defecto. Se descarta SSE-KMS: cobra por cada petición y no aporta control adicional para este alcance.

**Versioning:** activado. Protege el audio del cliente y los backups de D6.10 frente a sobrescrituras y borrados accidentales. Casi no genera versiones extra, porque los keys no se reutilizan nunca (D7.3). Una vez activado no se desactiva, solo se suspende.

**Lifecycle:** una regla para todo el bucket:
- las versiones no actuales expiran a los 30 días;
- se borran los delete markers que quedan sin versiones;
- las subidas multipart incompletas se abortan a los 7 días (hoy no hay multipart, D7.2; cubre una futura revisión).

Los objetos actuales **no expiran nunca**: el audio se conserva hasta la purga (D4.5) y los backups siguen la retención de D6.10.

**Justificación:** el versioning sin lifecycle acumula copias sin límite, y el presupuesto de la cuenta es de USD 1. Con 30 días hay margen para detectar y revertir un error sin que el costo crezca.

→ *ISO 25010: fiabilidad (recuperabilidad), seguridad (confidencialidad). Cubre: RNF-02, RNF-04.*

### D7.9 — Análisis técnico calculado en el navegador, al subir (2026-11-18, `TS-87`)

Enfoque elegido por el equipo el 2026-11-16 (ampliación de alcance §4.1). Aquí se fijan sus reglas.

**Decisión:** el frontend calcula el análisis en un Web Worker mientras sube el archivo y lo envía en la confirmación de HU-14, junto con el ETag y `duration_ms`. Calcula el volumen integrado (ITU-R BS.1770 / EBU R128), el pico real, las muestras saturadas, los tramos de silencio y las series por segundo de volumen y bandas. Se guarda en `versions.analysis` (`jsonb`, ERD §3.5).

**Reglas:**

- **Confianza:** el mismo trato que `duration_ms` (ERD §3.5, D7.1). El backend no tiene el archivo (D7.1) y no recalcula nada. Valida la forma (`schema_version`, claves y tipos), los rangos físicos (valores en dB entre −120 y +20, volumen integrado ≥ −70 LUFS o nulo, conteos ≥ 0, tramos dentro de `duration_ms`) y el tamaño, y responde 422 (D3.1) si no cumple. *Enmienda del 2026-11-23 (`TS-91`, decisión del equipo): el rango «≤ 0» se descarta, porque el pico real de un master saturado supera 0 dBTP por el sobremuestreo y un MP3 decodificado pasa de 1,0; con ese tope, justo las versiones que el chequeo debe advertir quedarían sin análisis.* Un 422 por el análisis deja la versión `pendiente` y el frontend repite la confirmación sin `analysis` (decisión del equipo del 2026-11-23; contrato en `docs/specs/backend/TS-91.md`). Un productor que manipule su propio análisis solo se engaña a sí mismo. No es una frontera de seguridad: lo acota el RBAC (D8.1).
- **El análisis es opcional:** si falla, se cancela o supera el tope de duración, la versión se verifica igual y queda «sin análisis» (`analysis` nulo). Las versiones anteriores a `TS-91` también quedan sin análisis. Nunca se bloquea una subida por el análisis.
- **Precisión defendible:** el cálculo se valida contra `ffmpeg -af ebur128=peak=true` con archivos de referencia, en una prueba automatizada del frontend. Mientras el volumen integrado o el pico real no entren en la tolerancia, la interfaz **no los muestra** (antiobjetivo de la propuesta §2), aunque las demás métricas sí salgan. Tolerancia propuesta: ±0,5 LU en volumen integrado y ±0,5 dB en pico real (el sobremuestreo del pico real cambia entre implementaciones). La spec de `TS-91` la fija y documenta los archivos de referencia.
- **Recursos:** WAV leído por partes (`File.slice`) y MP3 decodificado por el navegador (`decodeAudioData`), con un tope de duración del MP3 que fija la spec. Sin librerías de audio nuevas si la Web Audio API basta. Una dependencia nueva requiere justificación en la spec (`frontend/CLAUDE.md`).
- **Costo:** USD 0 en AWS y ninguna infraestructura nueva (restricción de la propuesta §3).

**Alternativas descartadas:** `ffmpeg` en el servidor tras verificar (necesita worker de colas y descargar desde S3, infraestructura nueva del equipo) y el análisis al reproducir (descarga dos archivos completos en cada comparación). Detalle en la propuesta §4.1.

→ *ISO 25010: adecuación funcional (corrección), eficiencia (uso de recursos). Cubre: `TS-91`, `TS-93`, `TS-95`.*

### D7.10 — Chequeo técnico: advierte, no bloquea (2026-11-18, PARCIAL, `TS-87`)

**Decidido:**

- El chequeo compara el `analysis` de la versión con umbrales de referencia y **muestra advertencias**. Nunca bloquea la subida, la verificación ni la revisión: el productor decide (propuesta §5.3).
- Las advertencias **no se guardan**. Se derivan al leer comparando `analysis` con los umbrales vigentes (ERD I8). Si cambia un umbral, cambian las advertencias de todas las versiones sin migrar nada. El dashboard (`TS-95`) las cuenta igual.
- Los umbrales viven en **una sola constante compartida** del backend, que el endpoint expone junto con el análisis, para que el frontend no duplique los valores. Se versionan en el repo, no son configurables por el usuario. *Precisión del 2026-11-23 (`TS-91`, decisión del equipo):* las advertencias también las **calcula el backend** al serializar la versión, con la misma regla que contará el dashboard (`TS-95`); el frontend solo las pinta.
- Sin análisis no hay chequeo: la versión aparece «sin análisis» y no cuenta como versión con advertencias.

**Pendiente de confirmación del productor** (preguntas en [`docs/backlog/consulta-productor-ts87.md`](../backlog/consulta-productor-ts87.md)). Valores propuestos por el agente, tomados de referencias de la industria:

| Chequeo | Advertencia si… | Referencia |
| --- | --- | --- |
| Volumen integrado | fuera de −14 LUFS ± 1 LU | Normalización de Spotify y YouTube (−14 LUFS) |
| Pico real | > −1,0 dBTP | Recomendación de las plataformas para la codificación con pérdida |
| Saturación | ≥ 1 evento de 3 o más muestras seguidas a fondo de escala | Criterio habitual de los detectores de clipping |
| Silencio | tramo < −60 dBFS de 2 s o más, sin contar el inicio ni el final | — |
| Alcance | volumen y pico solo en `master`; saturación y silencio en todas | Una mezcla no se entrega normalizada |

Mientras no se confirmen, `TS-91` se implementa con estos valores. Cambiarlos después es editar una constante (ver arriba), así que no bloquea la historia.

→ *ISO 25010: adecuación funcional (pertinencia). Cubre: `TS-91`, `TS-95`.*

---

**Bloque 7 — completo.** Las 7 decisiones (D7.1-D7.7) quedan cerradas; D7.8 se añadió el 2026-10-20 con `TS-42`. Desbloquea: el ERD completo (entidad `versions` ya puede modelarse) y las HU-13 a HU-16 pueden empezar a evaluarse contra la Definition of Ready.

## 8. Seguridad y acceso

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 8.1 | Matriz RBAC (rol × recurso × acción) | **DECIDIDO** (2026-12-03; enmendado el 2026-12-09 y el 2026-12-11) | Completa con las filas del artista en `studio_sessions` (`TS-34`, 2026-12-03) y la fila «Rechazar una solicitud» (enmienda del mismo día, estado `rechazada`); el 2026-12-09 entra «Responder si asistirá» (`TS-102`); el 2026-12-11, las filas de `notifications` (`TS-82`); «reordenar» entra cuando exista su HU. Historia: iniciada con lo ya decidido, ver D8.1 — `songs` cerrada el 2026-10-19 (HU-11), `versions` el 2026-10-20 (HU-13) y `version_reviews` el 2026-11-18 (`TS-87`, implementada en `TS-92` el 2026-11-30); `productions` el 2026-11-18 (HU-21) y `comments` el 2026-11-19 (HU-17) y `studio_sessions` del productor el 2026-12-02 (`TS-33`); faltan las del artista en `studio_sessions` (HU-23); el ERD ya está cerrado (2026-10-06) y la sección «Autorización» de cada entidad en `modelo-completo.md` es su insumo |
| 8.2 | Aclaración bcrypt/argon2id | DECIDIDO | Credenciales residen en Auth0; se documenta, no se implementa (D4.8) |
| 8.3 | CORS del backend | DECIDIDO | Ver D8.3 |
| 8.4 | Secretos | DECIDIDO | GitHub Secrets + variables Railway/Vercel; ningún `.env` en el repo |
| 8.5 | Rate limiting | **DECIDIDO** (2026-12-16) | **Se aplica antes del R3** con el throttle de Laravel, por usuario autenticado: un límite general para la API y uno más estricto para la firma de subidas. Responde 429 `RATE_LIMITED` (D3.1). Los valores exactos y si `/api/v1/health` lleva límite los fija la spec de `TS-116`. Decisión del equipo |

### D8.1 — Matriz RBAC: rol × recurso × acción (iniciada 2026-08-18)

Documentación formal de las reglas de autorización que ya implican D4.2 (API Resources filtrando por rol) y D4.8 (Policies por recurso). Se llenan las filas de las entidades ya definidas (`artists`, `production_access`, D6.2/D6.5); las de `productions`, `songs`, `versions`, `comments` quedaban pendientes hasta cerrar el ERD (cerrado el 2026-10-06, `TS-49`; su llenado es trabajo propio de 8.1).

| Recurso | Acción | Productor | Artista |
|---|---|:---:|:---:|
| `artists` | Crear (invitar artista) | ✅ | ❌ |
| `artists` | Ver | ✅ (todos) | ✅ (solo su propio perfil) |
| `artists` | Editar | ✅ | ❌ |
| `artists` | Desactivar | ✅ | ❌ |
| `productions` | Crear | ✅ | ❌ |
| `productions` | Listar | ✅ (todas) | ✅ solo las de acceso vigente (HU-21) |
| `productions` | Ver | ✅ | ✅ con acceso vigente (HU-21) |
| `productions` | Editar | ✅ | ❌ |
| `productions` | Borrar | ✅ | ❌ |
| `production_access` | Otorgar acceso a una producción | ✅ | ❌ |
| `production_access` | Revocar acceso | ✅ | ❌ |
| `production_access` | Ver accesos propios | ✅ (todos) | ✅ (solo los suyos) |
| `songs` | Crear | ✅ | ❌ |
| `songs` | Listar por producción | ✅ | ✅ con acceso vigente (HU-21) |
| `songs` | Ver | ✅ | ✅ con acceso vigente (HU-21) |
| `songs` | Editar | ✅ | ❌ |
| `songs` | Borrar | ✅ | ❌ |
| `versions` | Subir (firmar la subida) | ✅ | ❌ |
| `versions` | Ver historial | ✅ desde HU-14 | ✅ con acceso vigente (HU-21) |
| `versions` | Reproducir | ✅ desde HU-15/HU-16 | ✅ con acceso vigente (HU-21) |
| `versions` | Ver las series del análisis (`TS-93`) | ✅ | ✅ con acceso vigente (`TS-93`) |
| `versions` | Borrar (cascada de HU-12) | ✅ | ❌ |
| `version_reviews` | Decidir: aprobar o pedir cambios (`TS-92`; `TS-87`) | ❌ (403) | ✅ con acceso vigente (`TS-92`), artista no `inactivo`, solo sobre la versión `en_revision` |
| `version_reviews` | Ver el estado y las decisiones | ✅ (`TS-92`) | ✅ con acceso vigente (`TS-92`) |
| `version_reviews` | Editar o borrar una decisión | ❌ | ❌ |
| `comments` | Crear | ✅ desde HU-17 | ✅ con acceso vigente (HU-21, `TS-99`) |
| `comments` | Ver (listar por versión) | ✅ desde HU-18 | ✅ con acceso vigente (HU-21, `TS-99`) |
| `comments` | Borrar | ✅ solo los suyos, desde HU-19 | ✅ solo los suyos, con acceso vigente (HU-21, `TS-99`); sin acceso, 403 también sobre los propios |
| `comments` | Editar | ❌ | ❌ |
| `studio_sessions` | Ver el calendario (listar por rango) | ✅ (`TS-33`) | ✅ las de sus producciones con acceso vigente; de las demás confirmadas, solo inicio y fin (`TS-34`) |
| `studio_sessions` | Registrar (en `confirmada`) | ✅ (`TS-33`) | ❌ |
| `studio_sessions` | Solicitar (en `solicitada`) | ❌ (registra directamente) | ✅ con acceso vigente y al menos 4 h de antelación (`TS-34`) |
| `studio_sessions` | Editar | ✅ (`TS-33`) | ✅ solo una `solicitada`, con al menos 4 h (`TS-34`) |
| `studio_sessions` | Confirmar una solicitud | ✅ (`TS-34`) | ❌ |
| `studio_sessions` | Rechazar una solicitud, con motivo opcional | ✅ (`TS-34`, enmienda del 2026-12-03) | ❌ |
| `studio_sessions` | Cancelar | ✅ las `confirmada` (`TS-33`); las solicitudes se rechazan (enmienda del 2026-12-03) | ✅ sesiones de sus producciones, con al menos 36 h (`TS-34`) |
| `studio_sessions` | Responder si asistirá (`asistira` / `no_asistira`) | ❌ (403; ve la respuesta) | ✅ con acceso vigente, solo una `confirmada` que no ha empezado (`TS-102`, enmienda del 2026-12-09) |
| `studio_sessions` | Borrar | ❌ (se cancela, ERD I5) | ❌ |
| `notifications` | Ver los suyos (listar y contar no leídos) | ✅ los suyos, por `user_id` (`TS-82`, enmienda del 2026-12-11) | ✅ los suyos, por `artist_id`, de producciones con acceso vigente (`TS-82`) |
| `notifications` | Marcar como leído (uno o todos) | ✅ los suyos (`TS-82`) | ✅ los suyos, con acceso vigente (`TS-82`) |
| `notifications` | Crear, editar o borrar | ❌ (los crea el sistema; se borran con su comentario) | ❌ |
| Endpoint de humo (`/api/v1/me`) | Ver | ✅ | ✅ |

**Evidencia auditable (D3.1):** el 403 que recibe un `artista` al intentar una acción marcada ❌ arriba es la prueba end-to-end de que esta matriz se cumple en código, no solo en documentación — es el entregable de HU-04 y de la Definition of Done del Sprint 1.

→ *ISO 25010: seguridad (control de acceso). Cubre: RNF-01.*

### D8.3 — CORS del backend (2026-09-25)

Configurado en `backend/config/cors.php`. La autenticación es por `Authorization: Bearer` con el token de Auth0 (D4.8, D5.1), sin cookies, por lo que no hay Sanctum ni credenciales cross-origin.

**Rutas:** solo `api/*`. No se incluye `sanctum/csrf-cookie` porque no se usa Sanctum.

**Orígenes permitidos:** lista explícita por entorno desde la variable `CORS_ALLOWED_ORIGINS` (separada por comas; en local, `http://localhost:5173`). Nunca `*`, con el mismo criterio que D7.5. Sin `allowed_origins_patterns`: no se usan comodines sobre `*.vercel.app`, porque ese dominio lo comparte cualquier proyecto de Vercel.

**Métodos:** `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`. No se usa `*`.

**Headers:** `Authorization`, `Content-Type`, `Accept`, `X-Requested-With`. No se usa `*`. `exposed_headers` va vacío.

**Preflight:** `max_age` de 600 s. **Credenciales:** `supports_credentials = false`.

**⚠️ Revisar:** (1) si 3.7 decide que el frontend envía `X-Trace-Id`, hay que agregarlo a los headers; (2) al configurar el dominio de staging o de producción, hay que agregar el origen a `CORS_ALLOWED_ORIGINS` en Railway.

→ *ISO 25010: seguridad (control de acceso). Cubre: RNF-01.*

---

## 9. CI/CD, ambientes y observabilidad

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 9.1 | Ambientes | DECIDIDO | dev manual / staging en `develop` / prod en `main` con aprobación |
| 9.2 | Migraciones en deploy | DECIDIDO | Automáticas en cada despliegue de Railway (`migrate --force`), ver D9.2 |
| 9.3 | Observabilidad | DECIDIDO | Sentry (errores) + UptimeRobot (uptime) — ver D9.3 |
| 9.4 | Rollback | DECIDIDO | Rollback de plataforma + migraciones compatibles hacia atrás + corrección hacia adelante; copia de BD antes de cada despliegue a producción. Ver D9.4 |
| 9.5 | Producción: recursos y validación | DECIDIDO | Mismo tenant de Auth0 (SPA propia), mismo bucket S3, Postgres y `APP_KEY` propios; health y monitores se validan en HU-27 (`TS-98`). Ver D9.5 |

### D9.2 — Migraciones automáticas en cada despliegue de Railway (2026-10-15)

**Decisión del equipo:** Railway ejecuta `php artisan migrate --force` en cada build/despliegue del backend. Ya no hay paso manual: la migración de una HU llega a staging en cuanto se mergea en `develop`. `--force` es obligatorio porque Laravel pide confirmación en `APP_ENV=production`.

**Riesgo aceptado:** una migración rota se aplica sin intervención del equipo. Mitigaciones: toda migración pasa por CI (Pest monta el esquema completo con `RefreshDatabase`) y por la review de su HU antes del merge, y producción solo recibe lo que ya se aplicó en staging (`develop` → `main` con aprobación, 9.1). El procedimiento de vuelta atrás está en **D9.4**.

**Efecto:** se desbloquean las comprobaciones en staging (`.09`) que esperaban este punto, y se resuelve la trampa 1 del handoff v25 para staging. La configuración vive en Railway: el agente no la toca (`CLAUDE.md` §0.6).

### D9.4 — Rollback: plataforma + expand/contract + corrección hacia adelante (2026-10-15)

**Decisión del equipo.** Un fallo de despliegue se resuelve en tres capas:

1. **Código:** se vuelve al despliegue anterior desde el panel: «Rollback» en Railway (backend) e «Instant Rollback» en Vercel (frontend). Con D9.2, el `migrate --force` del despliegue anterior no hace nada (su código no trae migraciones nuevas), así que el esquema se queda como está.
2. **Esquema (expand/contract):** como el código viejo tiene que funcionar con el esquema nuevo, toda migración es **aditiva y compatible hacia atrás**: tablas nuevas, columnas que admiten nulos o tienen valor por defecto, índices. Borrar, renombrar o endurecer una restricción se hace en un despliegue **posterior**, cuando ningún código desplegado usa lo viejo. **Nunca** se ejecuta `migrate:rollback` en staging ni en producción: los `down()` no se prueban y pueden perder datos.
3. **Datos (solo producción):** antes de cada merge a `main` (que ya exige aprobación, 9.1) se saca una copia de la BD de producción, con `pg_dump` o con el backup de Railway si el plan lo incluye. Solo se restaura si una migración destruyó datos, y se acepta perder lo escrito desde la copia.

Después de cualquier rollback se corrige **hacia adelante**: `git revert` o un hotfix sobre la rama afectada, para que el repo vuelva a coincidir con lo desplegado. Staging no lleva copia de BD, porque sus datos son sintéticos.

**Quién:** el rollback, la copia y la restauración los ejecuta el equipo (`CLAUDE.md` §0.6). El agente documenta el procedimiento, en `docs/global/runbook-mantenimiento.md` §4, y en cada review de una HU con migración comprueba que esta sea aditiva o esté partida en expand/contract.

**Alternativas descartadas:** `migrate:rollback` manual (sus `down()` no se prueban, pueden perder datos y se ejecutarían bajo presión) y solo `git revert` (tarda lo que el CI más el build, y no arregla el esquema).

→ *ISO 25010: fiabilidad (recuperabilidad). Cubre: RNF-04.*

### D9.3 — Observabilidad: Sentry (errores) + UptimeRobot (uptime), riesgo de ToS aceptado (2026-08-18)

**Errores:** Sentry, backend (Laravel) y frontend (React), plan gratuito. Ya estaba anticipado por D3.1: el campo `trace_id` del formato de error se diseñó específicamente para correlación con Sentry.

**Uptime:** UptimeRobot, plan gratuito (50 monitores, chequeo cada 5 min), pingueando un endpoint de salud nuevo `/api/v1/health` (sin autenticación, verifica como mínimo la conexión a la base de datos) y el frontend en Vercel.

**Instrumento de medición para RNF-04** (cierra parte de 11.5): % de uptime reportado por UptimeRobot + tasa de errores de Sentry, recolectados por sprint y presentados en cada Sprint Review.

**⚠️ Riesgo de Términos de Servicio, aceptado deliberadamente:** desde diciembre de 2024, el plan gratuito de UptimeRobot restringe su uso a personal/no comercial en sus Términos de Servicio, con una excepción documentada (aunque inconsistente con otra documentación propia de UptimeRobot) para uso educativo/open-source. Track Studio es un proyecto capstone académico, pero corre en producción real para un cliente real (Milenium Sound) — cae en una zona gris entre "educativo" y "trabajo de cliente". Se evaluó como alternativa sin este riesgo un workflow de GitHub Actions con `schedule: cron` pingueando el health-check (reutilizando infraestructura ya presente, coherente con D6.10), pero el equipo decide mantenerse en UptimeRobot.

**Plan de contingencia si UptimeRobot suspende la cuenta:** migrar al workflow de GitHub Actions descartado arriba, que no depende de los Términos de Servicio de un tercero.

**Contrato de `/api/v1/health` y exención de D3.1 (2026-09-28, TS-44):**

| Estado | HTTP | Cuerpo (`application/json`) |
|---|---|---|
| BD responde | 200 | `{"status":"ok","checks":{"database":true},"timestamp":"<ISO 8601>"}` |
| BD falla | 503 | `{"status":"degraded","checks":{"database":false},"timestamp":"<ISO 8601>"}` |

- **Exento de D3.1.** Health es un reporte de estado, no un error de una operación: el request siempre se atiende, y el 503 es una señal para el monitor. Además, en RFC 9457 `status` es el entero HTTP, mientras que aquí es `"ok"`/`"degraded"`. Un cuerpo híbrido sería ambiguo y rompería el keyword del monitor (`"status":"ok"`). La forma es la misma en los dos estados, así que Railway, UptimeRobot y una persona leen `checks.database` sin ramas. Hay precedente: el formato propio de health (draft IETF `application/health+json`) existe porque no encaja en Problem Details.
- El controlador captura el fallo, así que el manejador de D3.1 no interviene. El fallo se **reporta** (`report()`), de modo que llega a Sentry con su `trace_id`. Su mensaje nunca va al cuerpo.
- No se expone `environment` (repo público, D2.2). Staging y producción se distinguen por la URL.
- **Rate limiting:** lo fija la spec de `TS-116` (8.5, decidido el 2026-12-16).

**Rutas públicas: excepción justificada frente a RNF-01.** Solo existen dos rutas sin autenticación, y ninguna expone datos de negocio:
- `/up` (Laravel por defecto, fuera de `api/*`). Solo confirma que la app arranca, y sirve de respaldo para la plataforma de despliegue.
- `/api/v1/health` (este contrato). Solo expone el estado de la conexión a la BD, sin mensajes de error ni datos del entorno.

Todas las demás rutas de `/api/v1` exigen el token de Auth0 (D4.8).

→ *ISO 25010: fiabilidad (madurez, disponibilidad). Cubre: RNF-04. Riesgo: incumplimiento de ToS de un proveedor externo, aceptado conscientemente.*

### D9.5 — Producción: qué se comparte con staging y cuándo se valida (2026-11-25, `TS-44`)

**Decisión del equipo:**

| Recurso | Producción | ¿Compartido con staging? |
|---|---|---|
| Railway | Entorno `production` del mismo proyecto, rama `main`, Postgres propio (variables `DB_*` por referencia), `APP_KEY` propia | No |
| Vercel | Mismo proyecto: *Production* sale de `main`; staging es el dominio de la rama `develop`. `VITE_AUTH0_CLIENT_ID` y `VITE_API_BASE_URL` separadas por entorno; el resto, compartidas | Proyecto sí, variables sensibles al entorno no |
| Auth0 | **Mismo tenant**, aplicación SPA nueva (`Track Studio (producción)`), misma conexión, misma API sin permisos (la autorización va por el claim, D4.8) y misma Action de roles | Tenant sí, aplicación no |
| S3 | **Mismo bucket**; el CORS (D7.5) suma los orígenes de producción | Sí |
| Dominios | `trackstudio.site` (frontend) y `api.trackstudio.site` (API), ver `docs/global/dns-trackstudio-site.md` | No |

**Validación diferida:** `main` sigue en el esqueleto del Sprint 0. El health de producción, el primer despliegue sano y los monitores de UptimeRobot (D9.3) se verifican en HU-27, tras el primer merge `develop → main` (9.1). Ese criterio de `TS-44` («monitoreo de uptime de producción activo») se separó en `TS-98` (S6, bloqueada por HU-27/`TS-38`), y `TS-44` se cierra con la infraestructura configurada.

**Validado el 2026-12-02 (`TS-38`, ensayo de infraestructura):** tras el primer merge `develop → main` (PR #80), `migrate --force` corrió las 13 migraciones, `/api/v1/health` devolvió 200 con `"database":true`, y el login (productor y artista), la subida y la reproducción funcionaron en `trackstudio.site`. **Paso que faltaba en la configuración:** compartir la API no basta, porque cada aplicación SPA nueva se autoriza en Auth0 → APIs → la API → **Application Access → User Access**. Sin eso, Auth0 rechaza el login con «Client … is not authorized to access resource server …».

**Riesgo aceptado:** con el tenant y el bucket compartidos, los usuarios y el audio de prueba conviven con los reales del cliente. Mitigación: las keys de S3 son UUID (D7.3) y el acceso pasa siempre por las Policies (D8.1). Revisar si el volumen de datos reales lo justifica.

---

## 10. Cuentas externas — arrancar por lead time

| # | Cuenta | Estado | Nota |
|---|---|---|---|
| 10.1 | Resend | **HECHO** (DNS verificado 2026-10-08, TS-41) | Dominio `trackstudio.site` verificado: DKIM, `send` (CNAME) y DMARC. Registros en `docs/global/dns-trackstudio-site.md` |
| 10.2 | Auth0 | **HECHO** (confirmado 2026-08-19) | Tenant + API + app SPA + 2 roles + Action que inyecta roles con namespace `https://trackstudio.site/roles` (D4.8) |
| 10.3 | AWS | PENDIENTE | Bucket + IAM mínimo + CORS |
| 10.4 | Railway + Vercel | PENDIENTE | — |
| 10.5 | Propiedad de cuentas | **PARCIAL** | Correo del proyecto creado: `trackstudioec@outlook.com` (cubre 1.1). Repositorio GitHub: cuenta personal `Bastian2704`, no organización (ver D2.2). Falta confirmar titularidad de Auth0, AWS, Railway/Vercel |

---

## 11. Pruebas y evidencia de RNF

| # | Punto | Estado | Decisión |
|---|---|---|---|
| 11.1 | Backend | DECIDIDO | Pest (D4.7) |
| 11.2 | Frontend | DECIDIDO | Vitest + RTL (ver D11.2) |
| 11.3 | E2E | **DECIDIDO** (2026-12-16) | **Playwright** contra staging: recorridos de caja negra que además miden RNF-03 en la interfaz (D11.5). Sesión de Auth0 con una cuenta de prueba cuyas credenciales van en variables de entorno, nunca en el repo (D2.2). Decisión del equipo |
| 11.4 | Metas de cobertura | **DECIDIDO** (2026-12-16) | **Se mide y se registra, sin umbral** que rompa el CI: PCOV en el backend y v8 en Vitest (`TS-112`). El porcentaje de `develop` va al inventario de `TS-35` y a la tesis. Decisión del equipo |
| 11.5 | Plan de medición por RNF | **DECIDIDO** (2026-12-16) | Plan ligero aprobado por el equipo. Ver D11.5 |

### D11.5 — Plan de medición por RNF (2026-12-16)

Plan ligero: cada RNF se evidencia con lo que ya existe cuando es posible. Los resultados se registran en `TS-37` (HU-26); el trabajo nuevo vive en `TS-113`. Decisión del equipo.

| RNF | Instrumento | Criterio |
|---|---|---|
| RNF-01 Control de acceso | Pruebas de RBAC de la API (403 por rol y recurso) | Todas en verde en el CI |
| RNF-02 Confidencialidad | Pruebas de URLs firmadas y captura de una URL caducada que S3 rechaza | Pruebas en verde y evidencia |
| RNF-03 Tiempo de respuesta | API: 30 peticiones con `curl` a 5 endpoints de staging (`/me`, listado de producciones, detalle de canción, URL de reproducción y firma de subida). Subida: tiempo hasta el primer progreso visible (D7.1). Interfaz: Playwright (11.3) mide 5 recorridos en staging (abrir el dashboard, abrir una producción, abrir una canción hasta que empieza a sonar, abrir el A/B y guardar un comentario), 10 repeticiones cada uno | p95 < 3 s |
| RNF-04 Disponibilidad | UptimeRobot (D9.3), activo en producción con `TS-98` | Porcentaje de uptime del periodo |
| RNF-05 Integridad | Pruebas de verificación por ETag (HU-14) | Pruebas en verde |
| RNF-06 Facilidad de aprendizaje | Sesión de aceptación cronometrada con el productor (`TS-115`) | Flujo completo en < 10 min sin ayuda |
| RNF-07 Accesibilidad | Lighthouse en 5 pantallas (dashboard, producción, canción con reproductor, A/B y calendario) y recorrido del flujo principal solo con teclado | Accesibilidad ≥ 90 y flujo completo con teclado |

**Nota sobre RNF-03 y el límite de peticiones (2026-12-30, `TS-116`):** la API admite 120 peticiones por minuto por usuario, y 10 en la firma de subida. Para que la medición con `curl` no reciba respuestas 429:

- Las 30 firmas se espacian, por ejemplo una cada 7 s.
- Las peticiones a los otros cuatro endpoints se reparten en más de un minuto.
- En el p95 solo cuentan las respuestas 2xx. Las demás se repiten hasta completar las 30 de cada endpoint.

La cobertura (11.4) se registra sin umbral.

### D11.2 — Pruebas del frontend: Vitest + React Testing Library (2026-09-29)
Vitest como runner de pruebas del frontend, ejecutado con `npm test` en local y en la CI (`frontend-ci.yml`), y React Testing Library para las pruebas de componentes. Vitest reutiliza la configuración de Vite (alias `@/*`, plugins), así que no hay un segundo pipeline de transformación que mantener. Es el equivalente frontend de D4.7 y el requisito de ts-02.04 (HU-02).
→ *ISO 25010: mantenibilidad (testeabilidad). Cubre: HU-02, HU-24, HU-25.*

---

## 12. Documentación y trazabilidad académica

| # | Punto | Estado |
|---|---|---|
| 12.1 | Contrato interno de API (no viola la delimitación: lo excluido es OpenAPI **externo**) | ABIERTO |
| 12.2 | ADRs de cada decisión | **EN CURSO — este documento** |

---

## Resumen de puntos abiertos priorizados

~~Bloque 7 completo~~ — **cerrado 2026-08-18** (D7.1-D7.7). ~~9.3 Observabilidad~~ — **cerrado 2026-08-18** (D9.3).

~~**Diferido deliberadamente (2026-08-18):** ERD completo~~ — **cerrado 2026-10-06** en `TS-49` (ver "Estado del ERD" y [`docs/erd/modelo-completo.md`](../erd/modelo-completo.md)).

**⚠️ Recordatorios — pausados en esta conversación (2026-08-18), retomar la decisión (no solo el trámite) cuando se trabaje cada uno:**

1. ~~**9.2 — Migraciones en deploy.**~~ — **cerrado 2026-10-15**: automáticas en cada despliegue de Railway con `--force` (ver D9.2).
2. ~~**9.4 — Rollback.**~~ — **cerrado 2026-10-15**: rollback de plataforma, migraciones expand/contract, corrección hacia adelante y copia de BD antes de producción (ver D9.4).
3. ~~**8.1 — Matriz RBAC, filas restantes.**~~ — **cerrado 2026-12-03**: filas del artista en `studio_sessions` añadidas con HU-23 (`TS-34`). Texto anterior: completar las filas del artista en `studio_sessions` con HU-23 (las del productor, cerradas el 2026-12-02 en `TS-33`; `comments` cerrada el 2026-11-19 en HU-17, `productions` el 2026-11-18 en HU-21, `songs` cerrada el 2026-10-19 en HU-11 y `versions` el 2026-10-20 en HU-13; «reordenar» entra cuando exista su HU). El ERD ya cerró (2026-10-06); la sección «Autorización» de cada entidad en `modelo-completo.md` es el insumo (D8.1 ya cubre lo que se podía llenar antes).
4. ⚠️ **1.6 — Definition of Ready, certificación completa.** Confirmar si el prototipo de Figma existe para todas las pantallas (criterio 6). El criterio 7 (11.5) quedó cumplido el 2026-12-16; solo falta el criterio 6 para que deje de ser `PARCIAL`.
5. ~~**11.5 — Plan de medición de RNF, resto de RNF.**~~ — **cerrado 2026-12-16**: ver D11.5. Texto anterior: RNF-04 ya tiene instrumento (D9.3); falta confirmar el redactado exacto de RNF-03 en la tesis (ver D7.1) y definir instrumento para RNF-01, RNF-02, RNF-05, RNF-06, RNF-07.
6. ~~**3.6 — Nivel de adhesión a RFC 9457.**~~ — **cerrado 2026-09-17**: completo, con `type` derivado del `code` sobre `trackstudio.site` (ver D3.1).
7. ~~**3.7 — Origen del `trace_id`.**~~ — **cerrado 2026-12-16**: solo backend (ver tabla 3.7). Texto anterior: ¿Lo genera el frontend (header `X-Trace-Id`) o únicamente el backend? **Ya no bloquea:** el backend genera un ULID por respuesta de error, comportamiento compatible con ambas salidas (ver D3.1). Queda por decidir si el frontend aporta el suyo para correlación end-to-end.
8. ~~**5.8 — Estado global de React.**~~ — **cerrado 2026-12-16**: sin librería de estado global (ver tabla 5.8). Texto anterior: Zustand (recomendado) vs Context vs Redux — verificar cuando exista estado compartido real que lo justifique.
9. **Cuentas externas (bloque 10)** — no es una decisión pendiente, es trámite: seguir el orden de `sprint-01-guia-arranque.md` §2 (dominio+Resend primero por lead time de DNS).
10. ⚠️ **7.10 — Valores del chequeo técnico.** Confirmación del productor pendiente ([`consulta-productor-ts87.md`](../backlog/consulta-productor-ts87.md)). **No bloquea:** `TS-91` usa los valores propuestos y cambiarlos es editar una constante (ver D7.10).
