# Handoff v64 — Track Studio

**Fecha:** 2026-12-08 · **Sprint:** 6 · **Capa(s):** frontend y docs
**Foco de la sesión:** `TS-73` (UI Figma: versiones, subida y reproductor): inventario, spec, rojo y Green, con dos ampliaciones aprobadas por el equipo (`ts-44.01`–`.04`).

> **Consolidación pendiente:** sigue la nota de v60 (v58 vive en `feature/TS-95-dashboard-proceso`). Con este, hay siete sueltos (v58–v64).

## 1. Resumen ejecutivo

`TS-73` tiene la spec aprobada, los tests en rojo y el Green en `feature/TS-73-ui-versiones`, todo commiteado (último commit `c25a2ca`). Falta solo `ts-44.05`: el review del diff, el C3 y la revisión visual del equipo a 390, 768 y 1280 px. Frontend: 779/779; Prettier y build limpios; ESLint con 0 errores y 4 avisos conocidos (`button.tsx`, `combobox.tsx`, `main.tsx`, `RequireAuth.tsx`).

Durante la sesión el equipo revisó la página en el navegador y aprobó dos ampliaciones: la canción en una pantalla (§0.7 de la spec) y la barra compacta del reproductor con botón de cerrar (§0.8).

## 2. Qué se hizo

| Paso | Commits | Resultado |
| --- | --- | --- |
| Inventario y spec | `58c1774` | `docs/specs/frontend/TS-73.md` (marco 5 `2175:64` y los demás de `TS-88`) y token `--warning` en TS-68 §3.1 |
| Rojo | `2e67580` | Tests 1-4 (formato y duración, versión que suena, `ReviewStatusBadge`, cabecera «Sonando») y tres tests de HU-15 enmendados |
| Green | `50d01e2`..`bfef25f` | Token, chips (`FormatBadge`, `ReviewStatusBadge`, `CHIP_CLASS`), tarjeta del historial, reproductor, chequeo, subida y anchos de página |
| §0.7: una pantalla | `9c2bcaf`..`86f1e14` | Tests 5-6 y enmiendas en `SongEditPage.test.tsx`; cabecera con «Subir nueva versión» y «Eliminar canción», dos columnas desde `xl` y subida en un diálogo que no se cierra mientras sube (`onBusyChange`) |
| §0.8: barra y cierre | `062f0fe`..`c25a2ca` | Test 7; el reproductor se parte en barra `sticky` (cabecera, audio, «Cerrar reproductor») y detalles (chequeo y comentarios) |
| Jira | — | `TS-73`: casillas `.01`–`.04` marcadas, con comentarios de evidencia del rojo y del Green |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** las siete decisiones de §0.6. La 1 se ajustó: las páginas de canción siguen el patrón de `ProductionEditPage` (todo el ancho, formularios en `max-w-lg`), no centradas en `max-w-4xl`.
2. **Del equipo (§0.7):** la información de cada página debe verse en una pantalla. En `TS-73` se aplica a «Editar canción» y «Ver canción». El detalle de producción va con `TS-75`; «Editar artista» queda fuera.
3. **Del equipo (§0.8):** solo la barra compacta queda fija, dentro del reproductor. Se descartan la barra acoplada abajo (estilo Spotify) y el «salto» al hacer scroll: no hace falta escuchar al cambiar de página. Que la barra siga fija sobre la lista exige partir el reproductor y se deja para `TS-74`.
4. **Del equipo:** el responsive se diseña y se revisa dentro de cada Task de UI (§3.1b de la spec: 390, 768 y 1280 px por pieza).
5. **Del equipo:** commits por archivo o por conjunto de archivos con una misma función, no uno grande por fase.

## 4. Trampas y hallazgos

1. **`rounded-lg` mide 12 px** en este proyecto (`--radius: 0.75rem`) y `rounded-xl` unos 17 px. Ya estaba en `HANDOFF_v32` §4; esta sesión volvió a caer en ello.
2. **Los diálogos de base-ui son modales:** dejan inerte lo de detrás. Un test que lee el historial con el diálogo de subida abierto no encuentra los `listitem`; hay que cerrarlo antes (Escape).
3. **`sticky` solo funciona dentro de su caja.** Por eso la barra del reproductor no puede seguir fija sobre la lista sin sacarla de `VersionPlayer`.
4. **Exportar una constante desde un archivo de componente** dispara `react-refresh/only-export-components`. Las clases compartidas van a `artistStyles.ts`.
5. **En zsh, `$F` con varias rutas no se parte en palabras:** `prettier $F` busca una sola ruta. Hay que escribir las rutas sueltas.
6. **`graphify` sigue sin estar en el `PATH`.** No se ejecutó `graphify update .`.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Prettier marca `docs/specs/frontend/TS-73.md`, como el resto de `docs/` | v62 §5 | Sin tocar |
| Chips del dashboard (`TS-95`) en hexadecimal | `TS-75`/`TS-76` | Anotado en TS-73 §1 |
| El historial móvil no tiene marco rediseñado en `TS-88` | Figma | Se construyó con el marco 24 (ADR 1.6, criterio 6) |

## 6. Bloqueos y pendientes

- **Sin bloqueos para `ts-44.05`.**
- **Para `TS-74`:** la barra fija sobre la lista y los controles propios (play/pausa, cabezal y tiempos), que irían en esa barra.
- **Para `TS-75`:** el detalle de producción en una pantalla (dos columnas), con el panel «Acceso del artista».
- Siguen los pendientes de v63 §6: `STUDIO_PRODUCER_EMAIL` en Railway, `ts-amp-correos.09`, v60 §6 y la prueba con dos artistas. ABIERTOS del ADR: 5.8, 8.5 y 11.5; D7.10 PARCIAL.

## 7. Próximos pasos

1. **`ts-44.05`, review del diff** `develop..feature/TS-73-ui-versiones` contra §3 de la spec, incluidas §0.7, §0.8 y el registro de §6.
2. **C3:** las garantías y mutaciones de §4 de la spec (tests 1-7 y la tabla de tests existentes), en `src/routes/versions` y `src/routes/songs`. Conviene mutar al menos:
    - el `aria-current` y su condición;
    - el `!== null` de la duración;
    - el `aria-label` del botón de icono;
    - la guarda `if (!uploading)` del diálogo;
    - el `onBusyChange` del `useEffect`;
    - el `setSelected(null)` y el foco al cerrar;
    - la cabecera sin etiqueta («V3» frente a «V3 · v3»).
3. **Revisión visual (equipo):** a 390, 768 y 1280 px contra el marco 5 y el marco 24, con teclado (foco en el botón de icono, la X y el diálogo) y el árbol de accesibilidad.
4. Abrir el PR a `develop` con el review cerrado.
5. Lo que queda del S6: `TS-74`, `TS-75`, `TS-76`, `TS-98`, `TS-35`..`TS-37` y `TS-39`. Gate R2 el 2026-12-10; R3 el 2026-12-11.

## 8. Cómo retomar el entorno

Igual que en v61 §8. Frontend: `cd frontend && npm test`. Para ver la página: `npm run dev`, entrar como productor en una canción con varias versiones.
