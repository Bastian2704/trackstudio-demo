# Reglas de Git (Track Studio)

Documento **global**. Define el modelo de ramas y **qué puede y qué no puede hacer el agente** con el control de versiones. Aplica a todo el monorepo.

**Fuente de verdad del "qué se construye" para nombrar ramas/commits:** el ID de la historia/tarea en **Jira**. Este documento define el _formato_; el ID real sale del tablero.

---

## 1. Regla dura: el agente lee, no escribe

El control de versiones lo ejerce **exclusivamente el equipo**. Cada commit del repositorio es un punto donde una persona leyó un diff y dijo que sí. Los commits frecuentes son además la red de reversión si algo se cuela — más importante todavía porque **el repo es público** (`D2.2`): un secreto o un dato real del cliente que entra al historial no se borra con un commit más.

| El agente **SÍ** (solo lectura)                               | El agente **NUNCA** (escritura)               |
| ------------------------------------------------------------- | --------------------------------------------- |
| `git status`, `git branch`, `git log`, `git diff`, `git show` | `git commit`, `git add`                       |
| Leer en qué rama está para rellenar los comandos de entrega   | `git push`                                    |
| Inspeccionar el historial para dar mejor guía                 | `git checkout` / `switch` / `git checkout -b` |
|                                                               | `git merge`, `git rebase`, `git reset`        |
|                                                               | `git tag`, `git branch -d/-D`, `git stash`    |

Si el agente cree que hace falta una operación de escritura, **no la ejecuta**: entrega el bloque de comandos (§4) y se detiene.

---

## 2. Modelo de ramas — git-flow simplificado

Del plan CI/CD del proyecto: `feature/* → develop (staging) → main (producción, con aprobación manual)`.

| Rama                     | Rol                                                       | Nace de   | Vuelve a                                               |
| ------------------------ | --------------------------------------------------------- | --------- | ------------------------------------------------------ |
| `main`                   | Producción. Instancia operativa de Milenium Sound.        | —         | — (solo por PR desde `develop`, con aprobación manual) |
| `develop`                | Integración / staging. Un merge aquí despliega a staging. | `main`    | —                                                      |
| `feature/TS-<id>-<slug>` | Una historia/tarea.                                       | `develop` | `develop` por **Pull Request**                         |
| `fix/TS-<id>-<slug>`     | Corrección (dependencias, CI, despliegue, bug).           | `develop` | `develop` por PR                                       |
| `chore/TS-<id>-<slug>`   | Mantenimiento sin cambio funcional (docs, configuración). | `develop` | `develop` por PR                                       |
| `hotfix/<slug>`          | Urgencia en producción.                                   | `main`    | `main` **y** `develop`                                 |

- **Nunca `push` directo a `main` ni a `develop`.** Todo entra por PR con 1 review y CI verde (`TS-13`). `main` y `develop` tienen rulesets activos con esos requisitos.
- Las features nacen de `develop` y vuelven por PR hacia `develop`. A `main` solo se llega por PR desde `develop` con aprobación manual (se ejerce plenamente en Sprint 8 / R3).
- **Release a `main` (decisión del equipo, 2026-12-02, `TS-38`):** el PR `develop → main` y el regreso de un `hotfix/*` a `develop` se fusionan **siempre con «Create a merge commit»**, nunca con squash ni rebase. Con squash, `main` tiene commits que `develop` no tiene, y el siguiente release entra con conflictos (pasó en el PR #80). Tras cada merge a `main`, el equipo pone un **tag de versión semántica** `vMAJOR.MINOR.PATCH` sobre el merge commit: MINOR para un release desde `develop` y PATCH para un hotfix. El primer tag es `v1.0.0`, en el gate R3; el ensayo del 2026-12-02 (PR #80) no lleva tag. Comandos en §4.1.

---

## 3. Convención de nombres

**Ramas:** `<prefijo>/TS-<id>-<slug>` con el prefijo de §2 (`feature`, `fix`, `chore`) y `<slug>` corto en `kebab-case`. Ej.: `feature/TS-34-forbidden-formato-d3-1`. Toda rama lleva la clave de Jira; si el trabajo no tiene ticket, se crea antes de abrir la rama.

**Commits:**

```
<tipo>(<scope>): TS-<id> <descripción imperativa breve>
```

- `<tipo>`: `feat` · `fix` · `test` · `docs` · `ci` · `chore`
- `<scope>` (área del monorepo, opcional si el cambio cruza varias): `backend` · `frontend` · `global`
- `TS-<id>`: clave de la historia/tarea en Jira
- Ejemplo: `feat(backend): TS-34 responder 403 FORBIDDEN en formato D3.1`
- **Sin trailers de autoría de agentes** (decisión del equipo, 2026-10-23): los mensajes de commit y las descripciones de PR **no** llevan `Co-Authored-By:` ni firmas tipo "Generated with…". La autoría es de quien commitea. Aplica a los bloques de comandos que entrega el agente (§4).

> **Por qué este formato.** Une Conventional Commits con la clave de Jira, y es el que usa el historial del repo. Este es el único sitio donde vive la convención.

---

## 4. Regla de entrega (obligatoria)

Como el agente no ejecuta git, **cada vez que arranca y cada vez que cierra una tarea entrega un bloque de comandos copy-paste**, ya rellenado con la rama y el ID reales (leídos con `git branch`/`git status` y del tablero de Jira). Sin ese bloque, la tarea no está entregada.

- **Antes de tocar nada:** el agente informa en qué rama debería estar el trabajo y da los comandos para crearla. Si la rama correcta no existe (falta `develop`) o **no conoce el `TS-<id>` real**, lo dice y **frena** — no empieza en la rama equivocada ni inventa el ID.
- **Al terminar:** entrega el bloque de cierre (`add`, `commit` ya redactado según §3, `push`, apertura de PR hacia `develop`).

### 4.1 Bloques de comandos

**Arrancar una tarea** (`<id>` = clave de Jira; `<slug>` corto):

```bash
git checkout develop && git pull
git checkout -b feature/TS-<id>-<slug>
```

**Cerrar una tarea:**

```bash
git add -A
git commit -m "<tipo>(<scope>): TS-<id> <descripción imperativa>"
git push -u origin feature/TS-<id>-<slug>
# abrir PR hacia develop en GitHub
```

**Empecé a trabajar sin rama** (los cambios sin commitear viajan con el `checkout -b`):

```bash
git status                                # confirmar que NO hay commits, solo cambios sin stage
git checkout -b feature/TS-<id>-<slug>    # se lleva el trabajo consigo
```

**Guardar trabajo a medias para cambiar de contexto:**

```bash
git stash push -m "TS-<id> wip"
git stash list
git stash pop
```

**Limpiar después de que el PR se fusionó:**

```bash
git checkout develop && git pull
git branch -d feature/TS-<id>-<slug>              # local
git push origin --delete feature/TS-<id>-<slug>   # remota
git remote prune origin
```

**Release a producción** (`develop → main`, §2; `<n>` = número del PR, `vX.Y.Z` = versión siguiente):

```bash
gh pr create --base main --head develop --title "TS-<id> Release vX.Y.Z"
gh pr merge <n> --merge                   # merge commit; nunca --squash ni --rebase
git checkout main && git pull
git tag -a vX.Y.Z -m "Release vX.Y.Z"
git push origin vX.Y.Z
```

**Arranque inicial del repo** (una sola vez — pendiente en el proyecto: crear `develop`):

```bash
git checkout main && git pull
git checkout -b develop
git push -u origin develop
```

---

## 5. Cuándo commitear y cuándo pushear

| Momento                                                                                          | Acción                                                             |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Tests en verde y una unidad lógica terminada                                                     | `commit` (uno por unidad coherente, no un commit gigante al final) |
| Fin de la tarea, o se quiere respaldo/revisión remota                                            | `push`                                                             |
| Tarea completa, AC de capa cubiertos, tests verdes y **probados en rojo** (C3 de la metodología) | `push` + abrir **PR hacia `develop`**                              |
| Nunca                                                                                            | `push` directo a `main` o a `develop`                              |

---

## 6. Deudas y trampas registradas

- **Mapa vigente.** Las claves reales están en [`docs/backlog/jira-key-map.md`](../backlog/jira-key-map.md) y se verifican contra Jira antes de crear una rama. No se infieren desde el CSV ni desde claves históricas.
- **Trampa del import a Jira (aprendida del proyecto de referencia):** al importar el backlog por CSV, el `Issue Id` del CSV **no** es el `TS-<id>` que asigna el tablero. Nombrar ramas/commits con el ID del CSV lleva a colisiones. Usar siempre el ID **del tablero**, verificado, no el del archivo de importación.
- **Repo público:** antes de cada PR, revisar que el diff no arrastre `.env`, secretos ni datos reales del cliente. `.env` está en `.gitignore` (verificado); mantenerlo así.
