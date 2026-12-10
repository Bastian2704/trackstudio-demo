# Handoff consolidado v61–v70 — Track Studio

**Periodo:** 2026-12-03 → 2026-12-09 · **Sprint:** 6 · **Capa(s):** backend / frontend / diseño (Figma) / global
**Qué es:** la unificación de `HANDOFF_v61.md` a `HANDOFF_v70.md` que pide la regla 9 de `PLANTILLA-HANDOFF.md`. Contiene **solo** lo de esos diez. El estado posterior está en `HANDOFF_v71.md` y siguientes.

> Escrito el 2026-12-09, en la sesión de v70, junto con `HANDOFF_v51-v60_consolidado.md`. Los originales v61–v70 se archivan en [`trackstudio-documentacion/Handoffs`](https://github.com/Cheboy04/trackstudio-documentacion/tree/main/Handoffs). Cuando un dato de aquí choque con un handoff posterior, **manda el posterior**.

---

## 1. Resumen ejecutivo

El S6 llegó a sus últimas historias funcionales y a la fidelidad visual:

- **`TS-34` (HU-23) cerrada en código:** revisión visual del equipo con cuatro cambios (estados y leyenda, bloques opacos, carriles por grupo y estado `rechazada` con motivo, v61) y C3 de todo (99 mutaciones, v62).
- **`TS-94` (correos del flujo de revisión):** backend completo; el correo del productor sale de `STUDIO_PRODUCER_EMAIL` (v63). Pasa a «Pendiente de Verificación».
- **Fidelidad visual con Figma:**
  - `TS-73` (versiones, subida y reproductor; v64 y v65);
  - `TS-74` (comentarios: controles propios, marcadores y globo; v66);
  - `TS-76` (sesiones: cabecera, rejilla, tarjetas y panel lateral; v67 y v68; PR #88, fusionado).
- **`TS-102` (asistencia del artista a las sesiones):** entra en el S6 fuera de los 38 SP. Backend (v69) y frontend (v70) con spec, rojo, Green y C3.
- **Día de corte del S6 (2026-12-07):** no se activó ninguna regla de recorte (v63).

Al cerrar v70 quedaban la revisión visual y el PR de `TS-102`, `TS-75`, `TS-98`, `TS-35`..`TS-37` y `TS-39`. Gate R2 el 2026-12-10 y R3 el 2026-12-11.

## 2. Qué se hizo (cronología)

| v | Fecha | Foco | Resultado |
|---|---|---|---|
| v61 | 12-03 | `TS-34`: revisión visual del equipo | Estados de tarjetas y leyenda; bloques «Ocupado» opacos; carriles por grupo; `rechazada` con `rejected_at`, `rejection_reason` y `…/reject` (migración aditiva). Backend 1123; frontend 742. Medición de responsive para `TS-103` (§9 de v61). |
| v62 | 12-03 | `TS-34`: C3 (`ts-23.08`) | 99 mutaciones (76 frontend, 23 backend); 6 huecos cerrados con casos nuevos y 1 de estilo comprobado a la vista. Backend 1124; frontend 744. |
| v63 | 12-07 | `TS-94` (correos) | `VersionInReviewMail` y `VersionReviewedMail`, envío tras el commit, enmienda de D6.4. C3 20. Backend 1179. |
| v64 | 12-08 | `TS-73`: spec, rojo y Green | Token `--warning`, chips, historial, reproductor partido en barra `sticky` y detalles, subida en diálogo, canción en una pantalla. Frontend 779. |
| v65 | 12-08 | `TS-73`: review y C3 | 24 mutaciones; test 8 (contador de versiones); áreas táctiles de 40 × 40; X del reproductor en móvil. Frontend 781. |
| v66 | 12-08 | `TS-74` completo | Controles propios del reproductor, marcadores sobre la línea, globo con `Popover`, comentarios en tarjeta propia. C3 27. Frontend 796. |
| v67 | 12-08 | `TS-76`: spec, rojo, Green y revisión visual | Token `--weekend`, hoy con `aria-current="date"`, detalle en panel lateral, cuatro rondas de ajustes. Frontend 803. |
| v68 | 12-08 | `TS-76`: review y C3 | 11 mutaciones; `isWeekend` único y `titleClass` calculado una vez. PR #88. |
| v69 | 12-09 | `TS-102` backend | `studio_sessions.artist_attendance` con `CHECK` y relleno; `PUT …/attendance`; reinicio al mover la sesión; enmiendas del ERD §3.8 y de D8.1. C3 31. Backend 1222. |
| v70 | 12-09 | `TS-102` frontend | «¿Podrás asistir?» del artista, fila «Asistencia del artista» del productor, marca «No podrá asistir» en tarjetas y leyenda. C3 28. Frontend 831. Consolidación v51–v60 y v61–v70. |

## 3. Decisiones vigentes (con su documento dueño)

**Sesiones de estudio** (specs HU-23 y `TS-102`, ERD §3.8, D8.1)
- **Estados de las tarjetas y leyenda dentro de `TS-34`**, con `data-estado` y etiqueta visible; `TS-76` solo ajusta los tonos (v61).
- **`rechazada` es un estado propio**, con motivo opcional de hasta 500 caracteres que ven los dos roles. Una rechazada no ocupa la franja. El productor no cancela solicitudes: las rechaza (v61).
- **Responsive del calendario en `TS-103`**, manteniendo la vista Semana en el teléfono (v61; opciones en v61 §9).
- **Asistencia del artista (`TS-102`):** columna `artist_attendance` en `studio_sessions`, `NOT NULL DEFAULT 'sin_responder'`; solo se responde a una `confirmada` que no ha empezado, sin antelación mínima; mover el horario o la producción la devuelve a `sin_responder`; la edición del artista deja `asistira`; `PUT` con cuerpo; el productor no responde por él (v69).
- **Interfaz de la asistencia:** sin marco de Figma; dos botones con `aria-pressed` que guardan al pulsarlos; el panel sigue abierto tras responder; fila del productor solo en confirmadas; solo se marca «No podrá asistir», en `data-asistencia` y en la leyenda (v70).
- **Fuera de `TS-102`:** correos de la asistencia (`TS-94` no se amplía) y notificaciones dentro de la app (`TS-82`) (v69).

**Correos** (spec `TS-94`, ADR D6.4)
- **El correo del productor sale de `STUDIO_PRODUCER_EMAIL`** en la configuración del backend: `users.email` nunca se llena (v63).
- El envío va después de `DB::transaction(...)`; un fallo se registra sin cambiar la respuesta (v63).

**Fidelidad visual** (specs `TS-73`, `TS-74`, `TS-76`)
- **La información de cada página se ve en una pantalla** («Editar canción» y «Ver canción»; el detalle de producción va con `TS-75`) (v64).
- Solo la barra compacta del reproductor queda fija, dentro del reproductor (v64).
- La tarjeta de una versión abre el reproductor en pausa; el marcador salta, reproduce y abre el globo; la etiqueta del segundo solo con ratón o foco (v66).
- El panel del detalle de sesión toma el fondo y los campos del modal de editar; las flechas de paginación de 28 px quedan fuera de `TS-76` (v67).
- `text-[#32009a]` sin token: un solo uso y contraste 7.69:1 (v68).

**Proceso** (decisiones del equipo)
- **El agente escribe código cuando el equipo lo pide, sin anotarlo como excepción:** arreglos de `TS-73` (v65), Green de `TS-74` (v66) y `TS-76` (v67, v68), y el Green de `TS-102` en las dos capas (v69, v70). `TS-94` sí se anotó como excepción (v63).
- **Comentarios del código mínimos,** con el porqué y sin citar specs ni decisiones (v65, v67).
- **El responsive se diseña y se revisa dentro de cada Task de UI,** a 390, 768 y 1280 px por pieza (v64).
- **Commits por archivo o por grupo con una misma función** (v64).

## 4. Trampas y hallazgos (las que siguen siendo útiles)

**C3**
- **Una mutación mal planteada da un falso verde:** tiene que producir lo que el test busca y pasar por el camino que el test ejercita (v68, v70).
- **Un nombre accesible duplicado** (`aria-label` y `title` iguales) esconde la mutación (v65).
- **En la vista de día hay una sola columna:** algunas mutaciones solo las detecta el caso de semana (v68).
- **Arnés de mutaciones sin git:** copia en el scratchpad, reemplazo exacto, `npx vitest run <carpeta>` y restauración en `finally`; con GateGuard, `python3 -I <script>` (v62, v65, v68).
- **El C3 de una migración funciona** porque `RefreshDatabase` hace `migrate:fresh` por proceso (v62). Un test puede ejecutar `down()` y `up()` de una migración concreta dentro de la transacción: el DDL de PostgreSQL es transaccional (v69).
- **`MinimumSchemaTest` compara definiciones de `CHECK`, no nombres** (v69).
- **Antes de dar un verde por hueco,** corre la suite relacionada, no solo el filtro (v69).

**Frontend**
- **jsdom no calcula estilos:** fondos, colores e iconos se comprueban a la vista (v61, v70).
- **Base UI reserva el hueco de la barra de scroll** al bloquearlo; un `fixed right-0` se cubre con `right-[calc(100%-100vw)]` y `w-screen` (v67).
- **Los diálogos de Base UI son modales:** cierra el diálogo antes de leer lo de detrás (v64).
- **Los clics de un portal suben por el árbol de React:** filtra con `event.currentTarget.contains(event.target)` (v66).
- **Tailwind 4:** `border-dashed` también afecta a `border-l-2` (usa `[border-left-style:solid]`); `tailwind-merge` no deduplica `tw-animate-css`; `rounded-lg` mide 12 px; `icon-sm` 28 px (v64, v65, v67).
- **`sticky` solo funciona dentro de su caja** (v64). **`peer-*` solo mira hacia atrás** (v66).
- **`react-hooks/immutability`** prohíbe reasignar en un `map` del render (v66).
- **`tsc -b` falla en el rojo** si los dobles usan un campo que el tipo aún no tiene; Vitest no comprueba tipos (v70). Un índice sin usar rompe `tsc -b` aunque los tests pasen (v68).
- **Exportar una constante desde un componente** dispara `react-refresh/only-export-components` (v64).
- **Timeouts por carga:** con Sail arriba, `--maxWorkers=2` (v61).

**Backend**
- **Un helper de test que añade una columna nueva** solo debe mandarla si se le pasa (`rejected_at`, `artist_attendance`), para que el rojo no tumbe toda la suite (v61, v69).
- **`artistaConAcceso()` usa un único `sub`:** para un segundo artista, `produccionDeInvitadoConAcceso()` (v61, v63).
- **La salida de `sail pest` es JSON;** filtra con `grep -o '{"tool":"pest".*'` (v63).
- **PHPStan `LARAVEL_VERSION`:** `clear-result-cache` (v61).
- **Carrera aceptada:** la Policy comprueba el acceso antes de bloquear la fila (v69).

**Herramientas**
- **Captura sin navegador del sistema:** `chrome-headless-shell` de la caché de Playwright sobre un arnés temporal de Vite con `Auth0Context.Provider` y axios simulado (v61 §9, v62).
- **`pkill -f` sobre el propio proceso** devuelve 144 (v62).
- **GateGuard** pide hechos antes del primer Edit/Write de cada archivo y frena heredocs largos, `rm -rf` y `git checkout` (v62, v65, v66, v67).
- **El equipo commitea mientras el agente trabaja:** revisa `git status` y `git log` antes de entregar comandos (v67, v68).
- **`graphify` no está en el `PATH`** en todo el periodo.

## 5. Drift: estado al cerrar v70

| Drift | Dueño | Estado |
| --- | --- | --- |
| El marco `42:2807` dice 48 h | Figma (equipo) | Pendiente; las specs mandan 36 h |
| Flechas de paginación de 28 px en artistas, producciones, canciones y versiones | Tarea nueva | Pendiente (v67) |
| Chips del dashboard en hexadecimal | `TS-75` | Pendiente (v64) |
| Prettier marca los `.md` de `docs/` | Equipo | Pendiente, cosmético |
| El historial móvil no tiene marco en `TS-88` | Figma | Construido con el marco 24 (v64) |
| Sin `duration_ms`, `CommentTimeline` no pinta marcadores | HU-18 | Sin cambiar (v66) |
| El criterio de `TS-94` dice «los productores» | Acta `TS-39` | Anotarlo en el acta (v63) |
| `VITE_STUDIO_CONTACT_EMAIL` podría leer `STUDIO_PRODUCER_EMAIL` del backend | HU-23 | Pendiente (v63) |
| Rollback de plataforma tras rechazar solicitudes | Spec backend HU-23 | Se avanza con un arreglo (v61) |
| Correcciones de Auth0 v7 y D2.1 sin llevar a la tesis | Tesis | Pendiente |

## 6. Bloqueos y pendientes al cerrar v70

- **`TS-102`:** revisión visual del equipo a 390, 768 y 1280 px; PR a `develop`; en staging, comprobar que las sesiones que creó el artista quedan en `asistira`.
- **Variables del equipo:** `STUDIO_PRODUCER_EMAIL` en Railway (staging y producción) y `VITE_STUDIO_CONTACT_EMAIL` en Vercel.
- **Jira:** `TS-94` en «Pendiente de Verificación»; `TS-76` con `ts-47.04` y `ts-47.05` por marcar.
- **Revisiones visuales pendientes:** `ts-45.05` de `TS-74`.
- **Markdown en el texto del artista** en `VersionReviewedMail`: un enlace llega clicable al productor. Riesgo bajo; se retoma en `TS-39` o con el ADR 8.5 (v63).
- **Resto del S6:** `TS-75`, `TS-98`, `TS-35`..`TS-37` y `TS-39`. **`TS-103`** (responsive del calendario).
- **ABIERTOS del ADR:** 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos (tal como quedaron en v70)

1. Revisión visual y PR de `feature/TS-102-asistencia-artista` a `develop`; tras el merge, `TS-102` a «Listo».
2. Gate R2 el 2026-12-10 y R3 el 2026-12-11.
3. Lo que queda del S6 (§6).

## 8. Huecos de handoffs

Ninguno.

## 9. Cómo retomar el entorno (referencia de v61–v70)

```fish
cd frontend && npm ci && npx vitest run --maxWorkers=2 && npm run format:check && npm run build && cd ..
cd backend
./vendor/bin/sail up -d
./vendor/bin/sail artisan migrate
./vendor/bin/sail pest
```

- **Ver `/sesiones`:** `npm run dev` y entrar como productor; como artista para «¿Podrás asistir?», el pie de 36 h y el detalle sin «Artista».
- **Invitación en local:** `MAIL_MAILER=log`, `config:clear` y el enlace en `storage/logs/laravel.log` (v61).

## 10. Regla

Cada 10 handoffs, crear uno nuevo que unifique los 10 previos y nada más. **La próxima consolidación toca al cerrar v80 y cubre v71–v80.**
