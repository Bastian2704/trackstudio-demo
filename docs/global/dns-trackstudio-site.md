# DNS — trackstudio.site

> **Tareas:** TS-41 (`ts-30`, Resend y este documento, cerrada el 2026-10-08) · TS-63 (DNS de producción) · **Decisiones:** D4.8 (namespace del claim), 10.1 (Resend), D8.3 (CORS) · **Proveedor DNS:** Namecheap (Domain List → Manage → Advanced DNS).
> **Alcance:** registros de **producción** (frontend, API) y de verificación de Resend.
> **Fuera del alcance:** staging. Se queda en las URLs de los proveedores (`https://trackstudio-staging.vercel.app`, `https://trackstudio-demo-staging.up.railway.app`) y no tiene subdominio propio.
> **Regla:** aquí solo van nombres, tipos y destinos públicos. Nada de API keys, contraseñas ni tokens (repo público, D2.2).

---

## 1. Registros

Estado: `definido` (acordado, sin crear) → `configurado` (creado en Namecheap) → `verificado` (resuelve desde una red externa y, si aplica, con TLS válido o "Verified" en el panel del proveedor).

Los registros de frontend y API se crearon el 2026-11-25 y se verificaron de nuevo, con el health, el 2026-12-30 (**TS-63**, dentro de TS-44): los destinos de la tabla son los que dieron Vercel y Railway al crearlos. Los de Resend ya estaban verificados (TS-41).

| Host (campo Host en Namecheap) | FQDN                                 | Tipo  | Destino                                                                   | Servicio                  | Estado   |
| ------------------------------ | ------------------------------------ | ----- | ------------------------------------------------------------------------- | ------------------------- | -------- |
| `@`                            | `trackstudio.site`                   | A     | `216.198.79.1` (Vercel)                                                   | Frontend producción       | verificado (2026-12-30) |
| `www`                          | `www.trackstudio.site`               | CNAME | `010d1cdec63fd88c.vercel-dns-017.com.` (Vercel, propio del proyecto)       | Redirección a la raíz     | verificado (2026-12-30) |
| `api`                          | `api.trackstudio.site`               | CNAME | `u9avl1at.up.railway.app.` (Railway, entorno `production`)                 | API producción            | verificado (2026-12-30) |
| `_railway-verify.api`          | `_railway-verify.api.trackstudio.site` | TXT | `railway-verify=…` (token público de verificación de Railway)             | Railway (verificación)    | verificado (2026-11-25) |
| `resend._domainkey`            | `resend._domainkey.trackstudio.site` | TXT   | Clave pública DKIM (`p=MIGfMA0…`), copiada del panel de Resend            | Resend (DKIM)             | verificado (2026-10-08) |
| `send`                         | `send.trackstudio.site`              | CNAME | `send.forge.rmta.net.` (de ahí salen el MX `10 feedback.forge.rmta.net.` y el SPF) | Resend (rebotes y SPF)    | verificado (2026-10-08) |
| `_dmarc`                       | `_dmarc.trackstudio.site`            | TXT   | `v=DMARC1; p=none;`                                                       | DMARC                     | verificado (2026-10-08) |
| `rsend`                        | `rsend.trackstudio.site`             | CNAME | `rsend-sae1.forge.rmta.net.`                                              | Resend (región `sae1`)    | existente; no figuraba en este doc hasta el 2026-11-25 |

En Vercel, `www` se configura como redirección (308) a `trackstudio.site`, que es la URL canónica. **Ojo:** al añadir los dos dominios, Vercel deja `www` como principal y redirige la raíz hacia él; hay que invertirlo a mano (Settings → Domains).

Los destinos de Vercel ya no son `76.76.21.21` / `cname.vercel-dns.com.`: desde 2025 da una IP nueva para la raíz y un CNAME por proyecto. Manda siempre lo que muestre el panel.

## 2. Notas de Namecheap

- En **Host** se escribe solo el subdominio (`api`, no `api.trackstudio.site`). La raíz se escribe como `@`.
- **TTL:** Automatic.
- La raíz no admite CNAME: lleva el **A record** que indique Vercel.
- Hay que **borrar los registros de parking** que Namecheap crea por defecto (`CNAME www → parkingpage.namecheap.com`, `URL Redirect @`) antes de crear `@` y `www`. Si no, chocan.
- **`send` es un CNAME**, no un MX y un TXT creados a mano: Resend publica el MX y el SPF detrás de `send.forge.rmta.net`. No hay que tocar *Mail Settings → Custom MX* de Namecheap.

## 3. Identificadores que no dependen del DNS

Usan el dominio, pero son identificadores, no URLs que se visiten. Funcionan aunque el host no resuelva:

- Namespace del claim de roles (D4.8): `https://trackstudio.site/roles`.
- Audience del API en Auth0 (`https://api.trackstudio.site…`, el valor exacto está en el tenant).
- `type` de los errores RFC 9457 (D3.1): `https://trackstudio.site/errors/{code}`.

## 4. Cambios encadenados al activar cada host

Se aplican en cuanto el host esté `verificado` (HANDOFF v5 §45, D8.3 "Revisar"). Staging no se toca.

**Al activar `trackstudio.site` (frontend):**
- [x] Auth0 (aplicación SPA de producción): poner `https://trackstudio.site` en Allowed Callback URLs, Allowed Logout URLs y Allowed Web Origins (2026-11-25).
- [x] Railway (servicio de producción): `CORS_ALLOWED_ORIGINS` incluye `https://trackstudio.site`; `FRONTEND_URL` = `https://trackstudio.site` (2026-11-25).
- [x] Bucket S3 (compartido con staging, D9.5): CORS `AllowedOrigins` incluye `https://trackstudio.site` y `https://trackstudiodemofront.vercel.app` (2026-11-25).
- [ ] UptimeRobot: crear el monitor `Frontend producción` y rellenar su fila en `runbook-mantenimiento.md` §1 (`TS-98`, S6). En pausa hasta HU-27 (decisión del equipo, D9.5).

**Al activar `api.trackstudio.site`:**
- [x] Vercel (entorno Production): `VITE_API_BASE_URL` = `https://api.trackstudio.site` (2026-11-25). Sin redesplegar: se hornea en el primer build de `main` con la app (HU-27).
- [x] Railway (servicio de producción): `APP_URL` = `https://api.trackstudio.site` (2026-11-25).
- [ ] UptimeRobot: crear el monitor `API producción` (`/api/v1/health`) y rellenar su fila en `runbook-mantenimiento.md` §1 (`TS-98`, S6). En pausa hasta HU-27 (decisión del equipo, D9.5).

**Al verificar el dominio en Resend:**
- [x] Marcar 10.1 en el ADR. TS-43 ya está en Listo (2026-10-08).

## 5. Verificación (ts-30.03 y TS-63)

Siempre contra un DNS público, no el del router. Repetir desde dnschecker.org o con los datos del móvil.

```fish
dig +short trackstudio.site @1.1.1.1
dig +short www.trackstudio.site @1.1.1.1
dig +short api.trackstudio.site @1.1.1.1
dig +short TXT resend._domainkey.trackstudio.site @1.1.1.1
dig +short CNAME send.trackstudio.site @1.1.1.1
dig +short MX send.trackstudio.site @1.1.1.1
dig +short TXT send.trackstudio.site @1.1.1.1
dig +short TXT _dmarc.trackstudio.site @1.1.1.1

curl -sI https://trackstudio.site | head -1
curl -sI https://www.trackstudio.site | grep -iE "^HTTP|^location"
curl -s  https://api.trackstudio.site/api/v1/health
echo | openssl s_client -servername api.trackstudio.site -connect api.trackstudio.site:443 2>/dev/null | openssl x509 -noout -subject -issuer -enddate
```

Para que un registro pase a `verificado`:
- `dig` devuelve el destino de la tabla.
- La raíz da `200`, `www` redirige (`308`/`301`) a `https://trackstudio.site` y el health devuelve `"status":"ok"`.
- El certificado vale para ese host.
- En los paneles, Vercel y Railway muestran el dominio como válido y Resend lo muestra como *Verified*.

La evidencia (salidas y capturas sin claves) va como comentario en TS-41 (Resend) y TS-63 (producción).
