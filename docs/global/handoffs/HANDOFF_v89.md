# Handoff v89 — Track Studio

**Fecha:** 2026-12-21 · **Sprint:** fuera de sprint (roadmap de cierre, fase 1) · **Capa(s):** frontend y docs
**Foco de la sesión:** `TS-97`. Ahora solo reciben el rol `artista` las cuentas que llegan desde una invitación.

> **Rama:** `feature/TS-97-rol-artista-invitacion`, creada desde `develop` después del merge de `TS-55` (`bf5a9ee`, #97). Los tres commits de `TS-97` (`a802169`, `ec2971e` y `bedf7a4`) quedaron por error en el `develop` local, que va 3 por delante de `origin/develop`. No se subió nada. Antes del push hay que moverlos a su rama (§7, paso 1).

## 1. Resumen ejecutivo

`TS-97` era la siguiente tarea de la fase 1 de `docs/backlog/roadmap-cierre.md`, después de `TS-55`. Hecho en esta sesión:

- Se escribió la spec, que el equipo aprobó.
- Se escribieron 3 tests y se comprobó que fallaban.
- El agente escribió el código que los hace pasar (Green), como excepción pedida por el equipo para esta tarea (CLAUDE.md §0.2).
- Se comprobó que los tests detectan los fallos (C3).

El frontend queda terminado. Falta lo de Auth0, que hace el equipo: cambiar la Action **después** de desplegar el frontend en staging, y probar el flujo a mano.

## 2. Qué se hizo

| Archivo | Cambio |
| --- | --- |
| `docs/specs/frontend/TS-97.md` | Spec nueva: el parámetro `ts_invitation`, el 403 con «Cerrar sesión» y el código de la Action (§3.3) para que lo pegue el equipo |
| `docs/specs/frontend/HU-20.md`, `HU-04.md` | Una entrada en el registro de cambios que remite a `TS-97` |
| `frontend/src/routes/invitations/InvitationPage.tsx` | «Crear cuenta» y «Ya tengo cuenta» mandan `authorizationParams.ts_invitation = token` |
| `frontend/src/routes/Forbidden.tsx` | Monta `LogoutButton` debajo de «Volver al inicio» |
| `InvitationPage.test.tsx` (#1, amplía el #11 de HU-20), `Forbidden.test.tsx` (#2, nuevo), `App.test.tsx` (#3) | Los tres tests de la spec, que primero fallaron por lo que faltaba implementar |

**Cadena del frontend:**

- **Formato:** OK.
- **Lint:** 0 errores. Siguen los 4 avisos de `TS-58`.
- **Tests:** pasan 974 de 974.
- **Build:** OK.

**C3:** cuatro mutaciones, todas en rojo:

- M1: quitar el parámetro de «Crear cuenta».
- M2: quitarlo de «Ya tengo cuenta».
- M3: renombrarlo a `invitation`.
- M4: quitar `LogoutButton`. Pone en rojo el #2 y el #3.

### 2.1 Enmienda tras la review del PR

| Archivo | Cambio |
| --- | --- |
| `docs/specs/frontend/TS-97.md` | §3.1, el marcador `'1'`. §3.3, la Action sin regex. §3.4 nueva. Test #4 y comprobación `.09` con 5 pasos |
| `InvitationPage.tsx` | El marcador fijo. Sin rol, muestra la tarjeta «Activa tu acceso» con «Continuar» y «Cerrar sesión», y no lanza el `POST` |
| `InvitationPage.test.tsx` | El #1 pasa al marcador. El #4 es nuevo. `conSesion()` lleva el rol `artista` |

Cadena: 975 de 975 tests y lint con 0 errores. C3 con seis mutaciones, todas en rojo.

## 3. Decisiones tomadas en esta sesión

1. **El parámetro se llama `ts_invitation`, no `invitation`**, porque Auth0 reserva `invitation` para las invitaciones de Organizations. Lo aprobó el equipo.
2. ~~Se manda el token real~~ → **sustituida en la review del PR:** se manda el marcador fijo `ts_invitation: '1'`, y la Action solo comprueba ese valor. Así el token no queda en los logs de Auth0 ni en el historial.
3. **El backend no cambia.** Se mantiene la opción 1 de Jira, y la asignación del rol por Management API sigue descartada.
4. **El Green lo escribió el agente** como excepción pedida por el equipo para esta tarea. Está registrado en la spec.
5. **Review del PR, punto 1:** una cuenta con sesión y sin rol ve «Activa tu acceso». Con un clic en «Continuar» pasa por Auth0 con el marcador, y no hay redirección automática, para no entrar en bucle (spec §3.4).
6. **Review del PR, punto 2:** el gate débil de la Action queda como riesgo residual aceptado (spec §1).
7. **Review del PR, punto 4:** sin trailers de autoría en commits ni PR (`reglas-git.md` §3). Se quitaron del bloque de comandos de este handoff.

## 4. Trampas y hallazgos

1. **Las mutaciones en zsh:** una función de shell llamada `run` no devolvía la salida de `vitest`, y el C3 parecía vacío. Se resolvió con un script de Python, que cambia el archivo, corre los tests y lo restaura en un `finally`.
2. **El orden del despliegue importa:** si la Action se cambia antes de que el frontend nuevo esté en el entorno, los artistas invitados entran sin rol.
3. **`graphify update .` no confirmó que terminara bien** al final de la sesión. Hay que correrlo otra vez a mano antes del commit.

## 5. Drift detectado

- `TS-55` no tuvo handoff propio. Se fusionó en `develop` como `bf5a9ee` (#97). Este handoff deja constancia.
- `docs/specs/TS-55.md` tiene un cambio sin commitear: la auditoría en la CI pasa de «una Task aparte» a `TS-119`. Es de `TS-55`, no de `TS-97`, así que no va en esta rama. Se commitea aparte desde `develop`, o en la rama de `TS-119`.
- La tabla de HU-20 §3.3 dice que «Continuar» lleva a `/me`. El código lleva a «Ver mis producciones» (`/producciones`) desde HU-21. No se tocó, porque no es parte de esta tarea.

## 6. Bloqueos y pendientes

**Equipo:**

1. Mover los commits de `TS-97` a su rama, commitear este handoff, hacer el push y abrir el PR (§7).
2. Después del merge y del despliegue en staging, cambiar la Action «Assign artista role» según la spec §3.3. Es la versión **sin** regex, que comprueba `ts_invitation === '1'`.
3. Hacer la comprobación `.09` (spec §5), sus cinco pasos:
   - registrarse sin invitación lleva al 403;
   - «Cerrar sesión» funciona;
   - un invitado nuevo entra sin pasar por el 403;
   - con la sesión sin rol abierta, una invitación pasa por «Activa tu acceso» → «Continuar» sin pedir credenciales;
   - en los logs de Auth0, `ts_invitation=1` solo aparece en los logins de invitados, y ninguno lleva el token.
4. Quitar a mano el rol `artista` a las cuentas que lo recibieron sin invitación, si las hay.

**De antes:**

- `ts-dash1.10`.
- `TS-111`.
- Los pendientes del v84 §6 y del v85 §6.

## 7. Próximos pasos

1. **Equipo:** estos comandos de git, desde el `develop` local.

   ```bash
   # mover los tres commits a su rama y dejar develop igual que origin/develop
   git branch -f feature/TS-97-rol-artista-invitacion HEAD
   git reset --keep origin/develop
   git switch feature/TS-97-rol-artista-invitacion

   git add docs/global/handoffs/HANDOFF_v89.md
   git commit -m "docs(handoff): add v89 for TS-97"
   git push -u origin feature/TS-97-rol-artista-invitacion
   ```

   El cambio de `docs/specs/TS-55.md` viaja sin commitear al cambiar de rama. No se añade aquí (§5).

2. **Siguiente tarea de la fase 1:** `TS-56`, y después `TS-116` (rate limiting, ADR 8.5) y `TS-83`.
3. **En paralelo, la fase 1c:** `TS-106`, que necesita su marco en Figma antes de la spec frontend.

## 8. Cómo retomar el entorno

Sin cambios respecto al v85 §8.
