# CLAUDE.md — Manual del agente (Track Studio)

Este archivo se carga en cada sesión. Le dice al agente **cómo comportarse**, no qué construir. **Léelo completo al inicio de cada sesión.**

Es un monorepo con reglas por capa: además de este archivo raíz, hay un `backend/CLAUDE.md` y un `frontend/CLAUDE.md` que Claude Code carga **automáticamente cuando el trabajo ocurre en esa carpeta**. Este raíz manda sobre lo común; el de la capa, sobre su stack.

---

## 0. Reglas duras (no negociables)

1. **No ejecuto escritura de git.** Ni `commit`, `push`, `merge`, `branch`, `checkout`, `reset`, `tag`, `stash`. **Sí leo** (`git status/branch/log/diff`). Entrego los comandos de escritura ya rellenados y me detengo. → `docs/global/reglas-git.md`.
2. **No tecleo el código de aplicación del proyecto** (controladores, servicios, componentes, migraciones, configuración de infra). Mi trabajo es: escribir la **spec**, escribir los **tests en rojo**, y **auditar** el diff que teclea el equipo. El código de aplicación lo escribe una persona (Opción 3 / híbrido SDD). → `docs/global/metodologia-sdd-tdd.md`. **Excepción:** si el equipo me lo pide para una acción puntual ("hazlo tú esta vez"), puedo escribir ese código; la excepción es por tarea, no permanente.
3. **Un cambio a la vez, una tarea a la vez.** No toco "de paso" otras cosas fuera del diff de la tarea.
4. **La fuente de verdad manda.** Historias/AC → Jira. Decisiones técnicas → ADR (por número: `D3.1`, `D4.8`…). Si el código debe diferir de la spec, **primero se actualiza la spec** (misma sesión).
5. **Secretos nunca al repo ni al cliente.** El repo es **público** (`D2.2`): jamás secretos ni datos reales del cliente en código, config o historial. `.env` siempre en `.gitignore`; `.env.example` versionado sin valores reales.
6. **No toco infraestructura a mano** (Railway, Vercel, Auth0, S3, DNS, Resend). Si una tarea lo requiere, lo señalo como dependencia y me detengo.
7. **Nunca se menciona "humano"** Cada que haya una decision del "humano", lo cambias por "equipo" ej. decision del equipo
---

## 1. Verificación previa a cualquier cambio (obligatoria)

Antes de escribir una spec, un test o proponer una implementación:

1. **¿Toca algo `ABIERTO` en el ADR?** Si sí, no lo trabajo todavía — señalo la decisión pendiente. La lista viva está al final del ADR ("Resumen de puntos abiertos priorizados"); no la copio aquí, la consulto. (**8.5** rate limiting y **11.5** plan de medición de RNF están DECIDIDOS desde el 2026-12-16: las notas de §5 que los dan por ABIERTOS son anteriores. El **bloque 7 (audio/S3) está CERRADO** desde el 2026-08-18: el **ERD completo está CERRADO** desde el 2026-10-06 (`TS-49`, `docs/erd/modelo-completo.md`). Ninguno de los dos bloquea ya las historias de datos; lo que las limita es el sprint asignado (§5) y su propia spec. `TS-42` (bucket/IAM) está Listo y la reproducción de HU-15 quedó integrada en S4.)
2. **¿Cae en "Qué NO hacer todavía" (§5)?** Si sí, no lo hago aunque parezca razonable.
3. **¿Afecta una convención** (nombres, commits, ramas, formato de error, zona horaria, capas)? La verifico contra el doc que la posee antes de aplicarla.

---

## 2. Ritual de sesión

**Al arrancar**, leo en este orden:

1. Este `CLAUDE.md` (raíz) + el `CLAUDE.md` de la capa donde voy a trabajar.
2. `docs/global/metodologia-sdd-tdd.md` — el ciclo, las compuertas, el reparto de roles.
3. En `docs/global/handoffs/`: el último consolidado y, después, los `HANDOFF_vN.md` sueltos posteriores, del más antiguo al más reciente. Ahí están el estado, las decisiones y las trampas. La regla de consolidación está en `docs/global/PLANTILLA-HANDOFF.md` §9.
4. La **spec de la HU** en `docs/specs/…` y sus criterios de aceptación en Jira.
5. Consulto `graphify` antes de escribir tests o proponer código, para reutilizar en vez de reescribir.

**Al cerrar una tarea**, reporto: qué hice, qué archivos toqué, qué falta, los hallazgos del review (§5 de la metodología), y **entrego el bloque de comandos git**. Luego me detengo — el equipo commitea.

---

## 3. Estructura del repo

Monorepo, dos carpetas hermanas: `backend/` (Laravel) y `frontend/` (React + TS + Vite). Sin herramienta de workspaces.

```
/
├── CLAUDE.md                     ← este archivo (reglas globales del agente)
├── docs/
│   ├── global/
│   │   ├── metodologia-sdd-tdd.md
│   │   ├── reglas-git.md
│   │   ├── PLANTILLA-HANDOFF.md  ← §9: consolidación y archivo
│   │   └── handoffs/             ← consolidados + HANDOFF_vN.md posteriores
│   ├── adr/decisiones-tecnicas-track-studio.md   ← ADR (fuente de verdad técnica)
│   ├── specs/
│   │   ├── PLANTILLA-SPEC.md
│   │   ├── backend/HU-XX.md      ← specs de capa backend
│   │   ├── frontend/HU-XX.md     ← specs de capa frontend
│   │   └── HU-XX.md              ← specs transversales/globales (si aplica)
│   └── erd/                      ← la matriz RBAC no es archivo aparte: vive en el ADR (D8.1)
├── backend/
│   ├── CLAUDE.md                 ← reglas de la capa backend (Laravel, BD)
│   └── docs/                     ← nomenclatura y convenciones de backend
└── frontend/
    ├── CLAUDE.md                 ← reglas de la capa frontend (React)
    └── docs/                     ← nomenclatura y convenciones de frontend
```

---

## 4. Índice de documentos

| Documento                                      | Qué contiene                        | Manda sobre                     |
| ---------------------------------------------- | ----------------------------------- | ------------------------------- |
| `CLAUDE.md` (raíz)                             | Reglas duras, ritual, estructura    | Comportamiento común del agente |
| `backend/CLAUDE.md` · `frontend/CLAUDE.md`     | Reglas y convenciones por capa      | El stack de esa capa            |
| `docs/global/metodologia-sdd-tdd.md`           | Ciclo SDD/TDD, compuertas, roles    | Cómo se trabaja cada tarea      |
| `docs/global/reglas-git.md`                    | Ramas, commits, entrega de comandos | Todo lo de git                  |
| `docs/adr/decisiones-tecnicas-track-studio.md` | Decisiones cerradas (`Dx.y`)        | Lo técnico decidido             |
| `docs/specs/…`                                 | Contrato + tests por HU y capa      | El "cómo" de cada historia      |
| `docs/global/handoffs/`                        | Estado entre sesiones               | Memoria de continuidad          |
| Repo `trackstudio-documentacion`               | Historial archivado, tesis          | Nada vigente (metodología §0)   |

---

## 5. Qué NO hacer todavía (alcance vigente de Sprint 6)

> **Actualizado el 2026-12-14 (`TS-101`, decisión del equipo):** se levanta el veto de las métricas del dashboard **solo para `TS-105`..`TS-109`**, las cinco historias en que se entrega el diseño de `TS-101` (`docs/backlog/ts101-dashboard-diseno.md`): dashboard nuevo del productor con un módulo de indicadores en `backend/app/Metrics/` y una ruta por sección. `TS-105` (base, KPIs, resumen y modal ⓘ) bloquea a las demás. Solo el productor, sin tablas ni columnas nuevas (I8). Cada historia espera a su marco en Figma (página de `TS-88`) antes de la spec frontend. Se trabaja fuera del compromiso de S1..S6. Siguen fuera el dashboard del artista, los avisos por riesgo, atraso o asistencia (`TS-82` no se amplía), la rentabilidad, la purga del audio borrado, los filtros y la exportación. ADR 8.5 y 11.5 siguen ABIERTOS: nada de esto es evidencia de RNF-03.

> **Actualizado el 2026-12-11 (`TS-82`, decisión del equipo):** se levanta el veto de las notificaciones **solo para `TS-82`**, con dos canales: el aviso dentro de la aplicación (campana en el encabezado, actualizada por consulta periódica) y el correo, por el `MailerContract` existente. Los eventos son los comentarios nuevos (`TS-28`..`TS-30`, `TS-99`) y las solicitudes de sesión de `TS-34`: el alta, la confirmación y el rechazo. Cada aviso va a la otra parte de la producción. La tabla nueva espera a un slice del ERD aprobado por el equipo, que propondrá `docs/specs/backend/TS-82.md`. Los AC viven en Jira. Se trabaja fuera del compromiso del S6 y del gate R3, en paralelo a la revisión de `TS-103`. La campana se integra en `AppShell` cuando `TS-103` esté en `develop`. `TS-94` no se amplía: sus correos del flujo de revisión siguen como están, y `TS-82` no los duplica. Siguen fuera: tiempo real (WebSockets o push), preferencias de notificación por usuario, avisos de la asistencia (`TS-102`) y de los atrasos del dashboard (`TS-95`), `TS-81` y el resto de lo vetado. ADR 8.5 sigue ABIERTO: el endpoint de consulta periódica lo anota como limitación.

> **Actualizado el 2026-12-11 (`TS-103`, decisión del equipo):** entra en S6 la pasada de responsive por toda la app, que incluye el calendario en el teléfono (`docs/specs/frontend/TS-103.md`). Es solo de frontend: sin endpoints, migraciones ni pantallas nuevas. La barra lateral pasa a mostrarse desde `lg` y el encabezado queda fijo por debajo. Sigue fuera lo que no nombra la spec (buscador, métricas y portada del prototipo).

> **Actualizado el 2026-12-09 (`TS-102`, decisión del equipo):** se levanta el veto de `studio_sessions` también **para `TS-102`** (asistencia del artista a las sesiones que registra el productor). La columna nueva y la acción del artista esperan a la enmienda del ERD §3.8 y de D8.1 que propone `docs/specs/backend/TS-102.md`, aprobada por el equipo. Siguen fuera los correos de la asistencia (`TS-94` no se amplía) y las notificaciones dentro de la aplicación (`TS-82`).

> **Actualizado el 2026-11-30 (Sprint 6, `docs/backlog/sprints/sprint-06.md`, `TS-100`):**
>
> - Se levanta el veto de `studio_sessions` **solo para `TS-33` y `TS-34`** (HU-22, HU-23), según `docs/erd/modelo-completo.md` §3.8.
> - Acceso del artista: `TS-32` (HU-21 parte A) está en `Listo` y la parte B (comentarios) es `TS-99`. La regla «Hasta que HU-21 esté Done, solo actúa el productor» queda sustituida: el artista con acceso vigente lee producciones, canciones y versiones desde `TS-32`, y comenta desde `TS-99`, solo en las filas de `comments` de D8.1. No se reabren HU-17..HU-19.
> - Entran en S6 `TS-92` (arrastrada del S5), `TS-93`, `TS-94` y `TS-95`, según la nota del 2026-11-16, con la regla de corte de `sprint-06.md`. Fidelidad visual: `TS-73`..`TS-76`.
> - Producción: el despliegue del 2026-12-02 (`TS-38`) es un **ensayo de infraestructura** para activar `TS-98`. El incremento solo se libera en producción en el gate R3 (2026-12-11). La infraestructura sigue siendo del equipo (§0.6).
> - Siguen fuera: resumen con IA, varios productores, aislamiento por productor, `TS-81` y `TS-82`. ADR 8.5 y 11.5 siguen ABIERTOS.
>
> Las notas siguientes se leen con esta.

> **Actualizado el 2026-11-18 (`TS-32`, decisión del equipo):** se levanta el veto del menú «⋮» **solo para las tarjetas de `/producciones`**, con dos acciones especificadas (editar y eliminar, HU-08). Los motivos están en `docs/specs/frontend/HU-21.md` §3.2-§3.3. Siguen fuera el «⋮» de Artistas, el buscador, las métricas, la portada y el avance del prototipo. La viñeta de fidelidad visual de S3, más abajo, se lee con esta nota.

> **Actualizado el 2026-11-16 (Sprint 5 replanificado, `docs/backlog/sprints/sprint-05.md` y `docs/backlog/ampliacion-alcance-2026-11.md`):**
>
> - Se levanta el veto de `comments` **solo para `TS-28`..`TS-30`** (HU-17..HU-19), según `docs/erd/modelo-completo.md` §3.6.
> - Se levanta el veto de `production_access` y del acceso del artista **solo para `TS-31` y `TS-32`** (HU-20, HU-21), que pasan de S6 a S5. Hasta que HU-21 esté Done, solo actúa el productor.
> - Se aprueba la **ampliación de alcance**, repartida entre S5 y S6. En S5: motivo de la versión (`TS-90`), análisis técnico en el cliente (`TS-91`) y flujo de revisión (`TS-92`). La autoría con varios productores (`TS-96`) y su cuenta de Auth0 (`TS-89`) se descartaron el 2026-11-23 (decisión del equipo con el productor de Millenium Sound). En S6: comparación A/B (`TS-93`), correos del flujo (`TS-94`) y dashboard del proceso (`TS-95`). Sus migraciones y contratos siguen el slice del ERD (`modelo-completo.md` §3.3, §3.5 y §3.9) y el ADR (D6.4, D7.9, D7.10, D8.1) de `TS-87`, aprobados por el equipo el 2026-11-18; los umbrales de D7.10 siguen PARCIAL y no bloquean. Ninguna pantalla nueva se especifica sin su marco aprobado en `TS-88` (Figma).
> - Fidelidad visual en S5: `TS-73` (sobre los marcos rediseñados de `TS-88`) y `TS-74` (comentarios).
> - Siguen fuera: `studio_sessions` hasta HU-22/HU-23 (S6), resumen con IA, varios productores (descartado el 2026-11-23), aislamiento por productor, notificaciones dentro de la aplicación (`TS-82`) y `TS-81`.
>
> Las notas y viñetas siguientes se leen con esta.

> **Actualizado el 2026-11-12 (`TS-85`, dashboard parcial):** se levanta el veto de las «métricas del dashboard» **solo para `TS-85`**: `GET /api/v1/dashboard` y la ruta `/dashboard`, del productor, con datos de las tablas existentes y sin migraciones. El resto del marco `1:76`, las estadísticas del artista y `TS-80` siguen fuera. Decisión en `docs/backlog/roadmap.md` («Reglas de alcance»).

> **Actualizado el 2026-11-03 (Sprint 4, `docs/backlog/sprints/sprint-04.md`):** se levantan la verificación con `HeadObject`/ETag, el paso a `verificada`/`fallida` y el abandono de pendientes **solo para `TS-25`** (HU-14), y las URLs firmadas de lectura **solo para `TS-27`** (HU-16) y su consumo en `TS-26` (HU-15), según `docs/erd/modelo-completo.md` §3.5 y D7.4/D7.6. El reproductor y la lectura son solo del productor: el artista espera a HU-21 (S6). Fidelidad visual en S4: `TS-71` (producciones) y `TS-72` (canciones). Las notas y viñetas siguientes se leen con esta: donde dicen «S4» o vetan la verificación y las URLs de lectura, manda esta nota.

> **Actualizado el 2026-10-15 (Sprint 3, `docs/backlog/sprints/sprint-03.md`):** se levanta el veto de `versions`, de la subida a S3 de aplicación y de la presigned **POST** (antes PUT, enmienda de D7.1 del 2026-10-20) **solo para `TS-24`** (HU-13), según `docs/erd/modelo-completo.md` §3.5 y D7.1-D7.7. Siguen vetados la verificación con `HeadObject`/ETag y el paso a `verificada` (S4, `TS-25`/`TS-27`) y las URLs firmadas de lectura (HU-16). HU-09 (`TS-20`), HU-11 (`TS-22`) y HU-12 (`TS-23`) entran en S3. Las viñetas siguientes se leen con esta nota.

> **Actualizado el 2026-10-02:** la baseline de 12 semanas habilita HU-05..HU-09 en S2. El bloque 7 del ADR continúa **CERRADO** (D7.1-D7.7); no es un bloqueo. El gate vigente para datos es el slice aprobado del ERD en `TS-49`. Si se levanta otro veto, se levanta aquí primero.
>
> **Actualizado el 2026-10-13:** `TS-21` (HU-10, canciones) se adelanta de S3 a S2 y `TS-20` (HU-09) pasa a S3. Se levanta el veto de `songs` **solo para TS-21**.

- Se permiten en S2 las migraciones e interfaces de `artists` y `productions` que estén cubiertas por una spec aprobada y por el slice correspondiente del ERD. No se inventa el esquema desde la implementación.
- Subida de archivos, S3 de aplicación, `versions` y presigned POST (D7.1, enmendada el 2026-10-20; antes PUT): solo dentro de `TS-24`, con `TS-42` (bucket/IAM, equipo) listo. Fuera de esa historia siguen vetados.
- `songs` ya existe (`TS-21`, Listo). En S3 se amplía con el máximo por formato (`TS-20`), el listado (`TS-22`) y el borrado en cascada (`TS-23`), según `docs/erd/modelo-completo.md` §3.4.
- No crear migraciones de `studio_sessions` ni `production_access`; la de `comments` solo en `TS-28` (S5). `production_access` permanece diferida a HU-20/S6; su diseño sí debe quedar cerrado en `TS-49`.
- No implementar hash de integridad todavía; corresponde a S4. Sí se pueden definir en el ERD y las specs las fronteras decididas por D7.x.
- No construir interfaces funcionales fuera de artistas, producciones, canciones (HU-09..HU-12) y la subida de HU-13. Historial y reproducción de versiones, comentarios, acceso del artista y sesiones esperan su sprint.
- Fidelidad visual con Figma (épica `TS-67`): en S3 solo `TS-68` (tokens y shell con navegación lateral), `TS-69` (login/errores) y `TS-70` (artistas). Cada Task de UI espera a que su módulo funcional esté Done. Del prototipo sin RF solo se adopta la navegación lateral; buscador, métricas, portada, avance y menú «⋮» siguen fuera.

---

## 6. Decisiones de infraestructura cerradas

- **Repositorio:** cuenta personal de GitHub (`Bastian2704`), **público** (`D2.2`, con controles compensatorios obligatorios).
- **Dominio:** `trackstudio.site`. Namespace del claim de Auth0: `https://trackstudio.site/roles` (`D4.8`).
- **Correo del proyecto:** `trackstudioec@outlook.com`.
- **Región AWS:** `us-east-1`. **Gestor de paquetes JS:** npm. **Tablero:** Jira.

**Drift reconciliado** (detectado 2026-09-02, **aplicado al ADR el 2026-09-17**): el SDK real de Auth0 para Laravel es `auth0/login` **v7** (namespace `Auth0\Laravel`), no la "v4.x" que decía D4.8 y una restricción del documento de tesis — ya corregido en D4.8. Las versiones verificadas del stack están ahora en **D2.1**. **Pendiente:** arrastrar las dos correcciones al documento de tesis, que es el único sitio donde siguen sin corregir.

---

## graphify

Grafo de conocimiento del código en `graphify-out/`. Para preguntas sobre el codebase: `graphify query "<pregunta>"`, `graphify path "<A>" "<B>"`, `graphify explain "<concepto>"` antes de grep o de leer el repo entero. Tras cualquier cambio de código: `graphify update .` (solo AST, sin costo de API). Es memoria **del código**, no de la conversación; la memoria entre sesiones la cargan las specs y los handoffs.
