# Handoff consolidado v71–v80 — Track Studio

**Periodo:** 2026-12-09 → 2026-12-14 · **Sprint:** 6 · **Capa(s):** backend / frontend / diseño (Figma) / global
**Qué es:** la unificación de `HANDOFF_v71.md` a `HANDOFF_v80.md` que pide la regla 9 de `PLANTILLA-HANDOFF.md`. Contiene **solo** lo de esos diez. El estado posterior está en `HANDOFF_v81.md` y siguientes.

> Escrito el 2026-12-14, en la sesión de v80. Los originales v71–v80 se archivan en [`trackstudio-documentacion/Handoffs`](https://github.com/Cheboy04/trackstudio-documentacion/tree/main/Handoffs). Cuando un dato de aquí choque con un handoff posterior, **manda el posterior**.

---

## 1. Resumen ejecutivo

El S6 cerró su alcance funcional y la fidelidad visual, y abrió dos historias fuera del compromiso:

- **Consolidación de v51–v70** y revisión visual de `TS-102` sin Auth0, con un arnés temporal. Todo cumplió (v71, v72).
- **`TS-103` cambió de alcance** a una pasada de responsive por toda la app (R1–R10): spec, rojo, Green escrito por el agente y C3 con un barrido de 120 capturas en 0 fallos. Fusionada en `develop` (v73, v74).
- **`TS-82` (notificaciones en la app y por correo):** veto levantado, ERD §3.10 y D8.1, backend y frontend con Figma, rojo, Green escrito por el agente, C3 (50 + 34 mutaciones) y tres arreglos tras la revisión del PR #91. Fusionada en `develop` (`ca226ea`) (v75–v79).
- **`TS-75` (UI Figma del acceso del artista):** prototipo en Figma aprobado, rojo, Green escrito por el agente y C3. Falta la revisión visual del equipo y el PR (v80).

## 2. Qué se hizo (cronología)

| v | Fecha | Foco | Resultado |
|---|---|---|---|
| v71 | 12-09 | Consolidación v51–v70 | Dos consolidados; 20 originales archivados con `cmp`. Receta de revisión visual sin Auth0 (v71 §9) |
| v72 | 12-09 | `TS-102`: revisión visual | 36 capturas a 390/768/1280; todo cumple; registrado en la spec frontend `TS-102` §6 |
| v73 | 12-11 | `TS-103`: alcance, sketch, barrido, spec y rojo | Canvas https://claude.ai/artifact/LyVpTFRg8HtH9WDTUYXweA; hallazgos R1–R9; `useIsPhone` y calendario del teléfono en rojo; bomba de fecha de un test del calendario arreglada |
| v74 | 12-11 | `TS-103`: Green y C3 | 7 commits; barrido 0 fallos; R10 (fila A/B de Comparar) añadido; panel del menú en `z-20`; 13 mutaciones |
| v75 | 12-11 | `TS-82`: veto, AC, spec backend, ERD y rojo | 8 AC en Jira; tabla `notifications` (§3.10); 68 casos en rojo |
| v76 | 12-12 | `TS-82`: Green backend y C3 | Migración, servicio, correo, Policy, Resource y 3 rutas; `Production::artistHasActiveAccess()`; 50 mutaciones. Backend 1287 |
| v77 | 12-13 | `TS-82`: Figma, spec frontend, rojo y Green | Marcos 34–38 (`2279:*`); `NotificationBell` y `notificationApi`; `schedule()` a `calendar.ts` |
| v78 | 12-13 | `TS-82`: integración, C3 y cierre | Campana en `AppShell`; arreglo del encabezado de `TS-103`; 34 mutaciones. Frontend 887 |
| v79 | 12-13 | `TS-82`: revisión del PR #91 | Escape global de markdown en los correos; fallo del aviso sin 500 (`guarded()`); el productor no mueve una solicitud pendiente a otra producción (HU-23, decisión 14). Backend 1296 |
| v80 | 12-14 | `TS-75` completa | Inventario, spec, prototipo `2285:12`, 7 tests, Green y C3. Frontend 894. Este consolidado |

## 3. Decisiones vigentes (con su documento dueño)

**Proceso**
- **El flujo del código es:** spec (agente) → aprobación (equipo) → rojo (agente) → Green (equipo) → auditoría (agente) (v73).
- **En este periodo el equipo pidió que el agente escribiera el Green** de `TS-103`, `TS-82` y `TS-75`, con comentarios mínimos y sin citar specs ni decisiones en el código. Es una excepción por tarea (regla dura 2), no una regla nueva (v74, v76–v80).
- **El gate R3 no tiene que ser obligatoriamente el 2026-12-11** (v73).
- **Prototipo en Figma antes de los tests** cuando el equipo lo pida. Así se hizo en `TS-75` (v80).

**Responsive (`TS-103`, spec frontend `TS-103.md` §7)**
- La barra lateral se muestra desde `lg`, y el encabezado queda fijo por debajo de `lg` (R9).
- `useIsPhone()` va por JS. «Nueva sesión» toma el día elegido en el teléfono.
- El panel del menú va en `z-20`. R5 se resuelve con `viewBox` y una fuente mínima de 11 px. R10 lleva `min-w-0` en el control de posición (v73, v74).

**Notificaciones (`TS-82`, specs backend y frontend `TS-82.md`, ERD §3.10, D8.1)**
- **Canales:** campana por consulta periódica (60 s, solo con la pestaña visible) y correo por `MailerContract`.
- **Eventos:** comentario nuevo, y solicitud, confirmación y rechazo de sesión. Cada aviso va a la otra parte de la producción.
- **Destinatarios:** el productor recibe como persona (`user_id`, desde `artists.created_by`) y el artista por `artist_id`. Un `CHECK` exige uno solo. Sin `ON DELETE CASCADE` (I3).
- **Destino de los avisos:** el de comentario lleva a la canción, no a la versión (desviación del AC anotada en la spec).
- **Si falla el `INSERT` del aviso,** la acción responde igual y el error va a `report()` (`guarded()`).
- **Escape del markdown:** es global para todos los correos markdown (`Markdown::withSecuredEncoding()`).
- **El correo sigue siendo síncrono,** con `MAIL_TIMEOUT=10`. Una cola necesitaría un worker en Railway (v79).
- **Una solicitud `solicitada`** no se puede mover a otra producción (HU-23, decisión 14).

**Acceso del artista, UI (`TS-75`, spec `TS-75.md` §0.4)**
- La invitación usa la tarjeta del login, con el CTA «Crear cuenta →», «Ya tengo cuenta» como acción secundaria y el pie en todos los estados. La pantalla de Auth0 no se tematiza: es infraestructura.
- El detalle del artista lleva migas y una cabecera en panel con «{formato} · {N} canciones». No hay portada ni avance.
- La edición del productor va en dos columnas desde `xl`, con el panel de acceso a la derecha; por debajo de `xl`, el panel va después de las canciones.
- Los chips del dashboard usan tokens (v80).

## 4. Trampas y hallazgos útiles

**Frontend**
- **Revisión visual sin Auth0:** se monta `App` dentro de un arnés temporal (`zz-scratch.html` y `src/zz-scratch.tsx`), con `Auth0Context.Provider`, un adaptador de axios y los datos de `src/test/*.ts`. Se captura con `chrome-headless-shell` y `playwright-core` desde la caché de `npx` (v71 §9, v73 §4.1). Hay que esperar unos 400 ms tras Tab para ver el foco (v72).
- **El detector del barrido solo mide desbordes respecto al viewport,** no respecto a la tarjeta (v74).
- **`QueryClient` de la app:** desactiva `refetchOnWindowFocus`. Un test que dependa del foco debe usar los valores de la app (v78).
- **El nombre accesible calculado desde el contenido pega los `span`:** usa `aria-label` (v77).
- **Bombas de fecha:** fija el reloj en todo test con sesiones de fechas cercanas (v73, v77).
- **Con Vite y el navegador abiertos,** la suite completa tiene *timeouts* esporádicos; ejecutados aparte, pasan (v73, v74).

**Backend**
- **Todos los tokens de prueba comparten `sub`:** para el productor, usa `SUB_DEL_PRODUCTOR` y `claimsDelProductor()` (v75).
- **`--filter` de Pest es una expresión regular** (v76).
- **Dos protecciones que protegen lo mismo esconden mutaciones.** Y en un dataset de `CHECK`, cada caso debe violar solo el check que prueba (v76).
- **Para simular un fallo de `INSERT`,** usa `Notification::creating(fn () => throw …)`, no un trigger de PostgreSQL (v79).
- **Mira la configuración antes de aceptar un escenario de *timeout*** (v79).
- **PHPStan `LARAVEL_VERSION`:** `clear-result-cache` (v76).

**Figma**
- **El archivo no tiene variables ni librería:** para los prototipos, clona el marco original y toca sus nodos. Vacía los `fills` de los contenedores nuevos. Los hijos con posición absoluta no se reacomodan solos (v80).

**Herramientas y git**
- **Nunca `git stash`** para comparar ramas: usa `git diff` o `git show` (regla 1) (v77).
- **GateGuard** pide datos antes de la primera escritura de cada archivo (v75–v79).
- **`graphify` no está en el `PATH`** en todo el periodo.

## 5. Drift: estado al cerrar v80

| Drift | Dueño | Estado |
| --- | --- | --- |
| Chips del dashboard en hexadecimal | `TS-75` | Resuelto (v80) |
| Checklist de Jira de `TS-82` sin marcar | Equipo | Pendiente (v77–v79) |
| `TS-94` en «Por hacer» en `jira-key-map.md` | Quien cierre `TS-94` | Pendiente (v75) |
| La spec de `TS-94` no menciona el escape global de los correos | Spec `TS-94` | Añadir referencia si se toca (v79) |
| ADR 11.4 sigue `ABIERTO`, pero la descripción de `TS-35` lo da por cerrado | ADR | Pendiente al cerrar `TS-35` (v73) |
| PRs #53–#55 (TS-35/36/37) abiertos desde el 2-nov | Equipo | Pendiente (v73) |
| `develop` muy por delante de `main` | Equipo | Pendiente; depende del gate R3 (v73) |
| Del consolidado v61–v70 §5: el marco `42:2807` dice 48 h; flechas de 28 px; correcciones de Auth0 v7 y D2.1 pendientes de llevar a la tesis | — | Sin cambios |

## 6. Bloqueos y pendientes al cerrar v80

- **`TS-75`:** revisión visual del equipo (`ts-46.05`), PR a `develop` y checklist de Jira.
- **`TS-82`:** confirmar en Jira y en staging los AC con dos cuentas; checklist sin marcar. Siguen pendientes de confirmar `HANDOFF_v76` §3, decisiones 2 (un aviso de un objeto borrado da 403) y 3 (sin factory de `Notification`).
- **Resto del S6:** `TS-35`..`TS-37`, `TS-39`, `TS-98` y `TS-104` (infraestructura, del equipo).
- **ABIERTOS del ADR:** 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos (tal como quedaron en v80)

1. Revisión visual y PR de `TS-75`; tras el merge, «Listo».
2. Cierre de `TS-82` en Jira tras comprobar en staging.
3. Lo que queda del S6 (§6).

## 8. Huecos de handoffs

Ninguno. `HANDOFF_v73` y `v74` se escribieron en `feature/TS-103-responsive` y llegaron a `develop` con su merge (v75 lo advierte).

## 9. Cómo retomar el entorno (referencia de v71–v80)

```fish
cd frontend && npm ci && npx vitest run --maxWorkers=2 && npm run format:check && npm run build && cd ..
cd backend
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate
./vendor/bin/sail pest
```

- **Correo en local:** `MAIL_MAILER=log`; los correos quedan en `backend/storage/logs/laravel.log`.
- **Revisión visual sin Auth0:** `HANDOFF_v71` §9 y `HANDOFF_v73` §4.1.

## 10. Regla

Cada 10 handoffs, crear uno nuevo que unifique los 10 previos y nada más. **La próxima consolidación toca al cerrar v90 y cubre v81–v90.**
