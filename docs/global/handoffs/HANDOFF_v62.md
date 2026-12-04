# Handoff v62 — Track Studio

**Fecha:** 2026-12-03 · **Sprint:** 6 · **Capa(s):** backend, frontend y docs
**Foco de la sesión:** `TS-34` (HU-23): C3 del frontend y de la enmienda del rechazo (`ts-23.08`).

> **Consolidación pendiente:** sigue la nota de v60 (v58 vive en `feature/TS-95-dashboard-proceso`).

## 1. Resumen ejecutivo

El C3 de `ts-23.08` está hecho, con 99 mutaciones: 76 sobre el frontend de HU-23 (#1–#27, carriles por grupo, ruta y enlace) y 23 sobre la enmienda del rechazo en el backend (#26–#37). En la primera pasada sobrevivieron 7. Seis se cerraron con un caso de test nuevo y la séptima, de estilo, se justificó y se comprobó a la vista. El fondo opaco de los bloques y las tarjetas también se comprobó a la vista. Backend: 1124 tests (1121 passed y 3 skipped); Pint y PHPStan limpios. Frontend: 744 tests en verde, con Prettier, ESLint (0 errores) y build limpios. Falta la integración (`ts-23.09`).

## 2. Qué se hizo

| Paso | Commit | Resultado |
| --- | --- | --- |
| C3 backend (rechazo) | pendiente | 21/23 mutaciones murieron en la primera pasada. Huecos: `rechazada` ajenas en `busy` → el #2 gana una `rechazada` ajena; rechazar con el modelo leído y no con `lockedRow` → nuevo #38, `no rechaza una solicitud que otra petición ya confirmó`. Con eso mueren las 23. |
| C3 frontend | pendiente | 71/76 mutaciones murieron en la primera pasada. Huecos cerrados: #14 gana el 422 `errors.production_id`; #15 comprueba que el motivo descartado con «Volver» no reaparece; #19 gana «la otra está rechazada»; #21 prohíbe cualquier etiqueta en la confirmada y la cancelada. |
| Comprobación visual | — | El bloque «Ocupado» de 16:00 a 18:00 (artista) y la confirmada de 16:00 a 18:00 (productor) tapan la línea de las 17:00. El motivo respeta los saltos de línea. |
| Specs | pendiente | Backend: #2 y #38 en §4, registro del C3. Frontend: #14, #15, #19 y #21 en §4, registro del C3. |
| Jira | — | `TS-34`: `ts-23.08` marcada, con la evidencia. |

## 3. Decisiones tomadas en esta sesión

Ninguna del equipo. El agente justificó una mutación superviviente: quitar `whitespace-pre-wrap` del motivo. jsdom no calcula estilos y las «Notas» de HU-22 tienen la misma clase sin test, así que se comprobó a la vista.

## 4. Trampas y hallazgos

1. **Cómo se hizo el C3:** un script de Node en el scratchpad aplicaba cada mutación (cambio de texto que solo aparece una vez), ejecutaba los tests afectados con `--bail` y restauraba el archivo en `finally`. Backend: `docker exec -u sail backend-laravel.test-1 php vendor/bin/pest …`. Las mutaciones de la migración funcionan porque `RefreshDatabase` hace `migrate:fresh` en cada proceso.
2. **Captura sin navegador del sistema:** `chrome-headless-shell --screenshot --virtual-time-budget=…` (caché de Playwright, v61 §9) sobre un arnés temporal de Vite. El arnés monta `SessionCalendarPage` con `Auth0Context.Provider` y el adaptador de axios simulado. Para abrir un diálogo sin poder hacer clic, un `setInterval` busca la tarjeta y la pulsa. El arnés se borró.
3. **`pkill -f` sobre el propio Vite** devuelve 144 porque mata la shell que lo lanzó. No es un error.
4. **GateGuard** pide los hechos antes del primer `Edit`/`Write` de cada archivo de test (memoria `gateguard-fact-forcing`).

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| §3.6 del frontend nombraba `errors.production_id` sin test | Spec frontend #14 | Corregido en esta sesión. |
| El #32 del backend ya no cubría las `rechazada` en `busy` | Spec backend #2 | Corregido en esta sesión. |
| El marco `42:2807` dice 48 h y no tiene los estados nuevos | `TS-76` | Como en v61. |
| Prettier sobre `docs/` | v55 §5 | Sigue pendiente. |

## 6. Bloqueos y pendientes

- **`VITE_STUDIO_CONTACT_EMAIL` en Vercel**, **correo del productor fuera de la variable** y **`TS-33` `.09`**: como en v60 §6.
- **Prueba del equipo con dos artistas** (v61 §7.1): sigue pendiente si no se hizo.
- **ABIERTOS del ADR:** 5.8, 8.5 y 11.5; D7.10 PARCIAL. Ninguno bloquea.

## 7. Próximos pasos

1. **Equipo:** commitear el C3 (bloque de comandos del reporte de esta sesión).
2. **Integración (`ts-23.09`):** PR a `develop` con CI verde y prueba en staging con productor y artista (ensayo del gate el 2026-12-10). La migración del rechazo se aplica sola en el despliegue (D9.2).
3. **Responsive → `TS-103`** (v61 §9).

## 8. Cómo retomar el entorno

Igual que en v61 §8.
