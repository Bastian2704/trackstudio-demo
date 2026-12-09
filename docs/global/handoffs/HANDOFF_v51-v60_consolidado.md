# Handoff consolidado v51–v60 — Track Studio

**Periodo:** 2026-11-25 → 2026-12-03 · **Sprint:** 5 (cierre) y 6 · **Capa(s):** backend / frontend / diseño (Figma) / infraestructura / global
**Qué es:** la unificación de `HANDOFF_v51.md` a `HANDOFF_v60.md` que pide la regla 9 de `PLANTILLA-HANDOFF.md`. Contiene **solo** lo de esos diez. El estado posterior está en `HANDOFF_v61-v70_consolidado.md` y siguientes.

> Escrito el 2026-12-09, en la sesión de v70. Se retrasó desde v60 porque `HANDOFF_v58.md` vivía en `feature/TS-95-dashboard-proceso` (nota de cabecera de v60). Los originales v51–v60 se archivan en [`trackstudio-documentacion/Handoffs`](https://github.com/Cheboy04/trackstudio-documentacion/tree/main/Handoffs). Cuando un dato de aquí choque con un handoff posterior, **manda el posterior**.
>
> **Numeración:** dos ramas crearon una `HANDOFF_v51.md` el mismo día (`TS-30` y `TS-44`). La de `TS-44` se renumeró a **v52** al integrarse (v53).

---

## 1. Resumen ejecutivo

Se cerró lo que quedaba del S5 y se ejecutó la mayor parte del S6:

- **Implementado en el periodo, cada historia con spec, rojo, Green y C3 en las capas que toca:**
  - `TS-30` (HU-19, navegar al comentario y borrar los propios, v51);
  - `TS-99` (HU-21 parte B, el artista comenta, v53; PR #76);
  - `TS-92` (flujo de revisión y aprobación, v54);
  - `TS-93` (comparación A/B con curvas, v55);
  - `TS-95` (dashboard del proceso, v58);
  - `TS-33` (HU-22, calendario del productor, v56 y v57);
  - `TS-34` (HU-23, calendario del artista y solicitudes): backend completo (v59) y frontend en verde (v60), sin el C3 del frontend.
- **Producción configurada** (`TS-44`, `TS-63`, v52): Railway, Vercel, Auth0, S3 y DNS, por el equipo con la guía del agente. La validación espera a HU-27.
- **Historias nuevas:** `TS-98` (UptimeRobot, S6), `TS-101` (ideas para el dashboard, sin sprint) y `TS-102` (asistencia del artista, fuera de `TS-34`).

Al cerrar v60 quedaban el C3 frontend y la integración de `TS-34`, `TS-94`, `TS-73`..`TS-76`, `TS-98`, `TS-35`..`TS-37` y `TS-39`.

## 2. Qué se hizo (cronología)

| v | Fecha | Foco | Resultado |
|---|---|---|---|
| v51 | 11-25 | `TS-30` (HU-19) | `DELETE /comments/{comment}`, `is_mine`, salto desde el marcador, papelera y diálogo. Marcos 16-18 en `TS-88`. C3 backend 27/27; frontend 38 (una cerrada con caso nuevo). Backend 816; frontend 567. |
| v52 | 11-25 | `TS-44` y `TS-63` (producción) | Entorno `production` en Railway, Production en Vercel, SPA nueva en el mismo tenant de Auth0, CORS del bucket, DNS de `trackstudio.site`. D9.5. `TS-98` creada. |
| v53 | 11-30 | `TS-99` (HU-21 parte B) | `CommentPolicy` abre `create`/`viewAny`/`delete` al artista con acceso vigente; `canComment` en `VersionPlayer`. Backend 838. PR #76. |
| v54 | 11-30 | `TS-92` (revisión) | `version_reviews`, `POST /versions/{version}/review`, `review_status` y `review` en el Resource; `ReviewActions` en el historial. Marcos 19-24. C3 backend 40; frontend 37. Backend 898; frontend 600. |
| v55 | 12-01 | `TS-93` (A/B) | `GET /versions/{version}/series`; ruta `/canciones/:id/comparar?a=&b=`, `CompareCurves`, `AbPlayer`. Marcos 25-28. Arreglo de los interceptores de `App.tsx` (HU-04). C3 backend 21; frontend 63. Backend 922; frontend 638. |
| v56 | 12-02 | `TS-33` backend y spec frontend | `studio_sessions` con exclusión gist sobre `tstzrange`; Policy, Service, Resource y cuatro rutas; enmienda §3.13 (artista en la respuesta y `per_page`). C3 56. Backend 1037. |
| v57 | 12-02 | `TS-33` frontend | `/sesiones` con mes, semana y día; alta con un clic; tarjetas cortas. C3 65. Frontend 686. |
| v58 | 12-02 | `TS-95` frontend | Marcos 29-33b; `ProcessSection`, `formatDate`, `due_date` en el formulario. C3 backend 33 (equipo); frontend 32. Frontend 664. `TS-101` creada. |
| v59 | 12-03 | `TS-34` backend y spec frontend | `calendarFor` con `busy`, solicitud con 4 h, edición, cancelación con 36 h, `…/confirm`. C3 35. Backend 1097. `TS-102` creada. |
| v60 | 12-03 | `TS-34` frontend (rojo y Green) | Página única para los dos roles, bloques «Ocupado», modo solicitud del formulario, confirmar y rechazar. Frontend 718. |

## 3. Decisiones vigentes (con su documento dueño)

**Comentarios** (specs HU-19 y HU-21)
- Un comentario de una versión, canción o producción borrada da **404**, también a quien no es su autor (v51).
- `is_mine` solo en el listado; sin ruta de edición (v51).
- El salto desde un marcador **reproduce aunque estuviera en pausa**; un grupo salta al primer comentario; los marcadores entran en el Tab (v51).
- Un **404 `RESOURCE_NOT_FOUND` al borrar cuenta como éxito**; tras borrar, el foco va a «Comentarios» (v51).
- **El productor no modera:** cada rol borra solo los suyos. El artista sin acceso vigente recibe 403 también sobre sus comentarios (v53).

**Revisión de versiones** (specs `TS-92`)
- Autorización en `VersionPolicy::review`; lógica en `VersionService::reviewVersion`; ronda cerrada → 422 `errors.version`; `decided_by` no se expone; versión `pendiente` o `fallida` → 404 (v54).
- Solo cuenta una versión verificada y vigente para superar a la anterior (v54).
- El artista decide desde la tarjeta del historial; aprobar se confirma en un diálogo sin nota; la cita de cambios no lleva nombre (v54).

**Comparación A/B** (specs `TS-93`)
- Un endpoint de series por versión; reutiliza `VersionPolicy::play`; sin análisis → 200 con `series: null` (v55).
- Zona distinta: más de **3 dB** durante al menos **2 s** seguidos (`DIFF_THRESHOLD_DB`, fija por ahora) (v55).
- Controles propios sobre dos `<audio>` ocultos; la curva inactiva al 40 %; «Las dos curvas coinciden.»; «Volver al historial» lleva a cada rol a su página (v55).

**Dashboard** (specs `TS-95`)
- Cuatro estados por canción a partir de `is_approved`, `waiting_since` e `is_review_overdue`; tabla con fila desplegable, tarjetas con CSS en móvil (v58).
- `due_date` va siempre en el cuerpo (`null` si vacío); la fecha se formatea en UTC (v58).

**Sesiones de estudio** (specs HU-22 y HU-23, ERD §3.8, D8.1)
- Vista y fecha en la URL; fecha de fin en el formulario, que copia la de inicio; selector con `per_page=100` (v56).
- Las canceladas se ven tachadas y no bloquean la franja (v56).
- Alta con un clic desde un día o una hora; las franjas fuera del Tab (v57).
- **El artista solicita con 4 h y cancela con 36 h** (no 48 h como el marco `42:2807`); al productor no le aplica (v56, v59).
- Una sola página para los dos roles; los bloques «Ocupado» no se pulsan y muestran su horario; el productor confirma sin diálogo y rechaza con él; confirma también las vencidas; no edita solicitudes del artista; las solicitudes solapadas se marcan « (horario ocupado)» (v59).
- **Correo del productor en `VITE_STUDIO_CONTACT_EMAIL`**, con el pendiente de sacarlo de la variable (v60).

**Infraestructura** (ADR D9.5, `dns-trackstudio-site.md`)
- Mismo tenant de Auth0 con una SPA nueva; mismo bucket S3 para staging y producción; validar en HU-27; UptimeRobot en `TS-98` (v52).

**Proceso** (decisiones del equipo)
- **Excepciones de la regla 2:** el agente escribió el Green backend de HU-22 (v56), el frontend de HU-22 (v57) y el frontend de `TS-95` (v58).
- **Los marcos de `TS-88` se aprueban antes de la spec frontend** (v51, v58).
- **Commits por funcionalidad** que compilen solos (v60).
- Un hallazgo de review se cierra en el mismo PR, no se justifica (v51).

## 4. Trampas y hallazgos (las que siguen siendo útiles)

**C3 y tests**
- **Una mutación mal escrita parece un hueco:** comprueba que produce lo que el test mira antes de concluir (v55, v58).
- **Si el código ramifica por `code`,** el dataset de errores necesita un caso con el mismo estado y otro `code` (v51).
- **Elige ejemplos cuyo resto quede por encima de la mitad** para distinguir truncar de redondear (v58).
- **Los datos de un test de agrupado** se eligen con el umbral delante (v51).
- **Si un C3 se interrumpe, el archivo puede quedar mutado:** se restaura desde la copia del script, nunca con `git checkout` (v57, v58).
- **`ApiRouteProtectionTest`** necesita cada ruta nueva en el mismo rojo (v54).
- **Tras Pint o Prettier,** revisa los patrones del script de C3 (v54).
- **Desempate por `id`:** fija los UUID a mano e insértalos al revés (v56).

**Frontend**
- **Los interceptores de `App.tsx` dependían de `navigate`** y se volvían a montar en cada navegación: peticiones sin token. Arreglado con `useEffectEvent` (v55). Ante errores que solo salen en el navegador, pide la pestaña Network.
- **`Date.now()` en el render lo rechaza ESLint:** «ahora» es `query.dataUpdatedAt` (v60).
- **Fechas:** `toISOString()` da `Z`, que el backend rechaza; se arma `${fecha}T${hora}:00-05:00` (v56). Una fecha sin hora se formatea en UTC (v58). `formatRange` separa con U+2009 (v57).
- **`<select>` de edición vacío** si la opción elegida y la lista son elementos distintos: una sola lista por `id` (v57).
- **`react-hooks/refs`** rechaza leer un `ref` en `register` (v57).
- **Base UI:** `finalFocus` decide adónde va el foco al cerrar (v51, v54).
- **`eslint --fix` en un test en rojo** puede quitar casts necesarios (v54).
- **Tablas anidadas:** `getAllByRole('cell')` incluye las celdas internas (v58).
- **Los tests del productor no simulan Auth0:** `useRoles()` da `[]` y la página se comporta como el productor (v60).
- **Timeouts por carga:** `main.test`, `main.redirect.test` y `audioAnalysis.test` superan 5 s en paralelo; con `--maxWorkers=2` pasan (v58, v60).
- **Claves de caché distintas** para reproductores distintos (`'ab'` en `AbPlayer`) (v55).
- **`jsonb` reordena las claves:** compara series por clave (v55).

**Backend y entorno**
- **Eloquent pierde el offset:** el Service convierte a UTC antes de guardar y consultar (v56).
- **El `23P01` aborta la transacción:** la escritura va en `DB::transaction` y se traduce a 422 (v56). Solo las `confirmada` compiten por la franja en los fixtures.
- **`AuthorizationException` en el Service** sale como `FORBIDDEN`; el acceso del artista se comprueba antes de cargar la producción (v59).
- **`resolveRouteBinding` con Larastan:** `$this->newQuery()->whereHas(…)->where(…)->first()` (v51).
- **PHPStan `LARAVEL_VERSION`:** `phpstan clear-result-cache` (v51, v54).
- **`pint --dirty` no funciona en Sail:** `sail pint --test` (v56).
- **Tras cambiar a una rama con migraciones:** `sail artisan migrate`; los tests no lo detectan (v55, v56).
- **Invitación en local:** con `MAIL_MAILER=log` y `config:clear`, el enlace queda en `storage/logs/laravel.log` (v58).

**Infraestructura**
- **Vercel cambió sus destinos DNS** (`216.198.79.1` y un CNAME por proyecto); manda el panel. Hubo que invertir raíz y `www` (v52).
- **El certificado de Railway tarda más que el DNS** (v52).

**Figma, Jira y herramientas**
- **Figma:** `createAutoLayout` pone relleno blanco; `insertChild(length - 1)` no inserta al final (v54, v55). Comprueba los marcos de `2162:12` con `get_metadata` y filtra con `jq` (v58).
- **Jira:** el cloudId válido sale de `getAccessibleAtlassianResources` (v51).
- **GitHub convierte `#18` en enlace:** escribe «caso 18» (v53).
- **Antes de numerar un handoff,** revisa las ramas remotas (v53).
- **Ver una vista sin Auth0:** arnés temporal de Vite con `playwright-core` y el Chromium de la caché de Playwright (v57 §8).
- **GateGuard** pide hechos antes del primer Bash y del primer Write/Edit de cada archivo, y trata algunos scripts por Bash como destructivos (v51, v60).

## 5. Drift: estado al cerrar v60

| Drift | Dueño | Estado |
| --- | --- | --- |
| El marco `42:2807` dice 48 h | Figma / `TS-76` | Pendiente; las specs mandan 36 h |
| El backend deja al productor editar una solicitud del artista | Spec backend HU-23 | Aceptado por el equipo (v59) |
| Prettier marca los `.md` de `docs/` | Equipo | Pendiente, cosmético; no pasar Prettier sobre las specs (v54, v55, v57) |
| SPA de staging con `Auth0 Management API` autorizada | Equipo (infraestructura) | Pendiente (v52) |
| Comentarios con referencia a la spec en `VersionPlayer.tsx` | Equipo | Pendiente (v51, v53) |
| Tarjetas de `TS-85` en los marcos 29-32 con etiquetas ilustrativas | `TS-88` | Pendiente, cosmético (v58) |
| `.env` local con `MAIL_MAILER=resend` | Equipo | Pendiente (v58) |
| Spec frontend HU-22 §5 sin #28 y #29 en el orden de Green | Spec HU-22 | Cosmético (v57) |

## 6. Bloqueos y pendientes al cerrar v60

- **`TS-34`:** C3 del frontend (`ts-23.08`) e integración (`ts-23.09`, ensayo del gate el 2026-12-10).
- **Pruebas en staging del equipo:** `TS-33` `.09`, `ts-21b.09`, `ts-amp-revision.09`, `ts-amp-ab.09` y `.09` de `TS-95` (migrar `due_date` antes).
- **Variables:** `VITE_STUDIO_CONTACT_EMAIL` en Vercel.
- **Infraestructura:** `TS-98` depende del primer merge `develop → main` (HU-27, `TS-38`).
- **Deuda:** cuatro copias de `artistCanRead`; si aparece una quinta, se extrae (v53). `fetchAllVersions` pide una página tras otra (v55).
- **405 de rutas inexistentes** sin decidir (v51).
- **Rate limiting:** ADR 8.5 ABIERTO; `TS-99` lleva `riesgo-seguridad` (v53).
- **ABIERTOS del ADR:** 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos (tal como quedaron en v60)

1. C3 del frontend de `TS-34` con las mutaciones de v60 §7.
2. Integración de `TS-34`: PR a `develop` y prueba en staging con productor y artista.
3. Resto del S6 según `sprint-06.md`: `TS-94`, `TS-73`..`TS-76`, `TS-98`, `TS-35`..`TS-37` y `TS-39`.

## 8. Huecos de handoffs

Ninguno. La v52 original se llamaba v51 en `chore/TS-44-configurar-produccion` y se renumeró al integrarse.

## 9. Cómo retomar el entorno (referencia de v51–v60)

```fish
cd frontend && npm ci && npx vitest run --maxWorkers=2 && npm run format:check && cd ..
cd backend
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate
./vendor/bin/sail pest
```

- **Producción:** URLs en `docs/global/dns-trackstudio-site.md` §1 y en D9.5.
- **Correos en local:** `MAIL_MAILER=log` en `backend/.env` y `sail artisan config:clear`.

## 10. Regla

Cada 10 handoffs, crear uno nuevo que unifique los 10 previos y nada más. La siguiente consolidación, v61–v70, se escribió en la misma sesión.
