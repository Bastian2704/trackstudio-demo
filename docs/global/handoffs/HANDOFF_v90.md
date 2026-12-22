# Handoff v90 — Track Studio

**Fecha:** 2026-12-22 · **Sprint:** TS Sprint 7 (roadmap de cierre, fase 1) · **Capa(s):** frontend y docs
**Foco de la sesión:** `TS-56`, la Content Security Policy estricta que exige D5.1, en su paso A (`Content-Security-Policy-Report-Only`).

> **Rama:** `feature/TS-56-csp-estricta`, creada desde `origin/develop` después del merge de `TS-97` (`a5e3f82`, #98). **PR #99** abierto hacia `develop`, con 5 commits (`acaadcb`, `2aab107`, `4068f8e`, `199a717` y `1176ef6`). La CI estaba corriendo al cerrar la sesión.

## 1. Resumen ejecutivo

El paso A de `TS-56` está implementado y en el PR #99. La política sale de `frontend/vercel.json` en modo Report-Only. La review del PR encontró que la política rompía el login: el worker `blob:` del SDK de Auth0 quedaba bloqueado. También encontró que Zod provocaba una violación de `script-src`. Las dos cosas se arreglaron en el código sin relajar la política. Falta lo siguiente:

- la CI en verde y el merge;
- el recorrido en staging con sesión real;
- el paso B: la cabecera definitiva y el test #7.

`TS-56` sigue abierta en Jira hasta el paso B.

## 2. Qué se hizo

| Archivo | Cambio |
| --- | --- |
| `docs/specs/frontend/TS-56.md` | Spec nueva: la política (§3.1), su forma en `vercel.json` (§3.2), los dos pasos (§3.3) y, tras la review, los cambios en el código (§3.4) |
| `docs/adr/decisiones-tecnicas-track-studio.md` | Nota «CSP aplicada» en D5.1, con la tabla de directivas y su motivo |
| `frontend/vercel.json` | Clave `headers` con `Content-Security-Policy-Report-Only` para `/(.*)` |
| `frontend/src/lib/zodConfig.ts` (nuevo) | `z.config({ jitless: true })` |
| `frontend/src/main.tsx` | `import './lib/zodConfig'` como primer import. `workerUrl` en `Auth0Provider`, con el worker del SDK importado con `?url&no-inline` |
| `frontend/vercel.test.ts` (nuevo) | Tests #1–#4: la CSP en todas las rutas, la política **completa** igual a la de §3.1 (en orden y sin directivas repetidas), el rewrite del SPA e `index.html` sin scripts en línea |
| `frontend/src/main.csp.test.tsx` (nuevo) | Tests #5 (`workerUrl` del propio origen) y #6 (importar `main.tsx` no llama a `Function`) |
| `frontend/tsconfig.node.json` | `vercel.test.ts` en el `include`, como `runtime.test.ts`. Sin esto, ESLint no encuentra el archivo |

**Cadena del frontend:**

- **Formato:** OK.
- **Lint:** 0 errores. Siguen los 4 avisos de `TS-58`.
- **Tests:** pasan 981 de 981.
- **Build:** OK. El worker de Auth0 sale como `dist/assets/auth0-spa-js.worker.production-*.js`, y el bundle no lleva ningún `data:application/javascript`.

**C3, todo por mutación:**

- **Política:** con un origen de más en `connect-src`, `'unsafe-inline'` en `style-src`, `script-src-elem` o un `script-src` repetido delante del bueno, el test #2 se pone en rojo.
- **`main.tsx`:** sin `zodConfig` o con `zodConfig` detrás de `App` falla el #6. Sin `workerUrl` falla el #5.
- **Guardas:** quitar el rewrite rompe el #3, y un `<script>` en línea rompe el #4.

**Equipo:** desactivó el Vercel Toolbar en *Pre-Production* y *Production*, porque inyecta un script de `vercel.live` que la CSP bloquearía.

## 3. Decisiones tomadas en esta sesión

1. **Una sola política para staging y producción.** D9.5 dice que comparten proyecto de Vercel, tenant de Auth0 y bucket, así que la política lista los orígenes de los dos entornos. No usa comodines (mismo criterio que D7.5).
2. **`frame-src 'none'`:** `@auth0/auth0-spa-js` 2.24.0 trae `useRefreshTokensFallback: false`, así que no abre el iframe de autenticación silenciosa. Jira pedía comprobarlo.
3. **`style-src 'self'` sin `'unsafe-inline'`:** ningún componente en uso inyecta `<style>`. En base-ui lo hacen `Select` y `ScrollArea`, y no se usan.
4. **El worker de Auth0 se sirve como asset (`workerUrl`), y no se añade `blob:` a `worker-src`.** La propuso la review, y es la opción que no relaja la política.
5. **Zod en modo `jitless`, como el primer import de `main.tsx`:** Zod lee el modo al crear cada `z.object`, es decir, al evaluar los módulos de los esquemas.
6. **Dos PR a `develop`:** el Report-Only solo se puede observar en staging. Un preview de rama no está en los callbacks de Auth0 ni en el CORS de la API.
7. **El Green lo escribió el agente**, a pedido del equipo, como excepción de CLAUDE.md §0.2 para `TS-56`. Está registrado en la spec.
8. **Los hosts de Auth0 y del bucket se escriben en `vercel.json`, en un repo público:** no son secretos, porque viajan en el bundle y en las peticiones.

## 4. Trampas y hallazgos

1. **El SDK de Auth0 crea su worker desde `blob:`** cuando hay `useRefreshTokens` con `cacheLocation="memory"` y no recibe `workerUrl`. Con `worker-src 'self'`, la app se queda en «Cargando…» después de volver de Auth0, sin ningún error claro. Lo encontró la review sirviendo `dist/` con la cabecera puesta a mano.
2. **Zod 4 prueba `new Function("")`** al crear un `z.object`. Captura el error, pero el navegador registra la violación, y en Report-Only eso impide cerrar el paso A «sin violaciones».
3. **`vi.spyOn(globalThis, 'Function')` rompe la carga de otras librerías**, porque el espía pierde `Function.prototype` (`function-bind`, `dunder-proto`). El test #6 usa un `Proxy`, que deja pasar el `prototype`. Importar `main.tsx` en frío tarda unos 6 s, así que el test lleva 30 s de timeout.
4. **En Vitest, `?url&no-inline` resuelve a `/node_modules/…/auth0-spa-js.worker.production.js?no-inline`**, con el sufijo. La expresión del test #5 acepta `?` o el final de la cadena. Que el worker no se incruste como `data:` solo se ve en el build.
5. **Los tests de directivas sueltas no bastaban:** aceptaban orígenes de más, y un mapa por nombre se quedaba con la última directiva repetida, cuando el navegador aplica la primera. La solución es comparar la política completa, en orden.
6. **El host de S3** es el virtual-hosted sin región (`<bucket>.s3.amazonaws.com`), porque el SDK de PHP firma en `us-east-1` con `legacy` por defecto. La review lo confirmó para la subida y para la lectura.
7. **La descripción del PR:** el agente la propuso con una línea «Generated with…», que `reglas-git.md` §3 prohíbe. El equipo la quitó antes de abrir el PR. Los bloques de comandos no deben llevar firmas de agente.
8. **`graphify` no está instalado en esta máquina** (`command not found`). `graphify update .` no se corrió.

## 5. Drift detectado

- Ninguno nuevo. La nota de D5.1 y la spec quedaron alineadas con el código después de la review.
- Siguen sin resolverse los drifts del v89 §5: el cambio sin commitear de `docs/specs/TS-55.md` y la tabla de HU-20 §3.3.

## 6. Bloqueos y pendientes

**Equipo:**

1. Esperar la CI del PR #99 en verde, responder la review (el texto quedó en la conversación de esta sesión) y fusionar.
2. Paso 3: comprobar que staging sirve la cabecera:
   ```bash
   curl -sI https://trackstudio-staging.vercel.app/ | grep -i content-security
   ```
3. Recorrer staging con la consola abierta (spec §3.3) y confirmar que no aparece ningún `[Report Only] Refused to …`:
   - login;
   - `/me`;
   - subida;
   - reproducción;
   - comparación A/B;
   - dashboard;
   - renovación del token;
   - logout.

   Si aparece una violación legítima, se corrige primero la spec §3.1 y después el JSON.
4. Paso B: cambiar la `key` a `Content-Security-Policy` en otro PR. El agente añade el test #7 y el equipo repite el recorrido.
5. En producción, después del R3 (`TS-110`): `curl -sI https://trackstudio.site/`.

**De antes:** los pendientes del v89 §6 (Action de Auth0 para `TS-97`, comprobación `.09` y limpieza de roles), `ts-dash1.10`, `TS-111`, y los del v84 §6 y del v85 §6.

## 7. Próximos pasos

1. **Equipo:** commitear este handoff en la misma rama y hacer el push al PR #99:

   ```bash
   git add docs/global/handoffs/HANDOFF_v90.md
   git commit -m "docs(handoff): add v90 for TS-56"
   git push
   ```

2. Pasos 3 y 4 de §6 (recorrido de staging y paso B).
3. **Siguiente tarea de la fase 1:** `TS-116` (rate limiting, ADR 8.5), y después `TS-83`.
4. **En paralelo, la fase 1c:** `TS-106`, que necesita su marco en Figma antes de la spec frontend.

## 8. Cómo retomar el entorno

Sin cambios respecto al v85 §8. Para probar la CSP en local, `vite preview` no sirve, porque no lee `vercel.json`. Hay que servir `dist/` con la cabecera puesta a mano.
