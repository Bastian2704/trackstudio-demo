# Handoff v58 — Track Studio

**Fecha:** 2026-12-02 · **Sprint:** 6 · **Capa(s):** backend / frontend
**Foco de la sesión:** `TS-95`, el dashboard del proceso: marcos en `TS-88`, spec frontend, rojo, Green y C3. También la evaluación posterior de ideas para el dashboard (`TS-101`).

## 1. Resumen ejecutivo

`TS-95` está implementada en las dos capas, cada una con su C3 sin supervivientes. El backend (`.01`-`.04`) se cerró al principio de la sesión con el C3 del equipo: 33 mutaciones, todas en rojo (`900654e`). El frontend (`.05`-`.08`) va de `565ae0f` a `c5c85cd`, en `feature/TS-95-dashboard-proceso`. Faltan el PR hacia `develop` y la prueba en staging (`.09`). Las ideas para ampliar el dashboard quedaron en `TS-101`, fuera de los sprints.

## 2. Qué se hizo

| Paso | Commit | Resultado |
| --- | --- | --- |
| `.04` C3 backend (equipo) | `900654e` | 33 mutaciones, 33 en rojo (spec backend §6). |
| Marcos `TS-88` | — | Página «TS-88 · Ampliación», desde y = 12000: 29 escritorio (`2252:518`), 30 fila desplegada (`2253:506`), 31 sin producciones (`2253:652`), 32 móvil (`2254:513`), 33 alta con fecha (`2254:628`), 33b diálogo de edición con el 422 (`2254:658`). Componentes «Chip de proceso» (5 estados) y «Barra de avance» en `2252:504`. Aprobados por el equipo. |
| `.05` spec frontend | `427f5ba`, `565ae0f` | [`docs/specs/frontend/TS-95.md`](../../specs/frontend/TS-95.md), aprobada con nueve decisiones (§3). Las specs frontend `HU-08` y `TS-85` llevan su línea de enmienda. La decisión 7 de la spec backend (marco pendiente) queda cerrada: los marcos no piden datos nuevos. |
| `.06` rojo frontend | `de085b1` | 27 casos en rojo, por tres causas: falta la región «Proceso» (16), falta el campo de la fecha (6) y el cuerpo del `POST`/`PUT` no lleva `due_date` (5 tests existentes ampliados). |
| `.07` Green frontend | `2dad86a` | Lo escribió el agente a petición del equipo (excepción de la regla 2, solo para esta tarea). Archivos: <ul><li>`ProcessSection.tsx` (nuevo);</li><li>`formatDate` en `lib/dates.ts`;</li><li>tipos de `process` en `dashboardApi.ts`;</li><li>`due_date` en `productionSchema.ts`, `ProductionForm.tsx` y `ProductionEditDialog.tsx`.</li></ul> |
| `.08` C3 frontend | `c5c85cd` | 32 mutaciones, 32 en rojo tras reforzar el #3 (§4.3). Cadena: format OK, lint con 0 errores, 664/664 tests, build OK. |
| `TS-101` (Jira) | — | Tarea de evaluación sin sprint, bajo `TS-4`: ocho ideas para el dashboard, entre ellas el riesgo de entrega como candidato a minicore de la tesis. |

## 3. Decisiones tomadas en esta sesión

Todas son del equipo, del 2026-12-02. Viven en la spec frontend §7.

**Aprobadas con los marcos:**

1. Cuatro estados por canción, que salen de `is_approved`, `waiting_since` e `is_review_overdue`: «Aprobada», «Esperando al artista», «Revisión vencida» y «Pendiente del productor». El último junta «cambios pedidos» y «sin versión verificada», que el backend no distingue.
2. En escritorio, una tabla con una fila de detalle desplegable por producción. Se pueden abrir varias a la vez y no se recuerda cuáles quedaron abiertas.
3. Una producción sin canciones muestra «Sin canciones», sin barra de avance ni botón para desplegar.
4. Formatos:
   - la fecha de entrega va como «20 dic 2026», calculada en UTC (es una fecha, no un instante);
   - los tiempos de respuesta se truncan: «1 d 4 h», «18 h», «45 min», «menos de 1 min»;
   - `waiting_since` usa `formatDateTime`, en UTC-5.
5. El cliente no valida la fecha; el 422 se pinta en su campo.
6. La sección no tiene estados propios de carga y error: usa los de la página.

**Aprobadas con la spec:**

7. `due_date` se envía siempre, con `null` si el campo está vacío, también al crear. La nota del marco 33 se corrigió.
8. En móvil se usa la misma tabla, convertida en tarjetas con CSS (`max-md:`), `role` explícitos y `data-label`. No hay dos estructuras.
9. El botón tiene un nombre accesible fijo, «Ver canciones de {producción}», y `aria-expanded` dice si está abierto. El texto visible en móvil sí cambia.

## 4. Trampas y hallazgos (lo que costó tiempo)

1. **El marco bloqueaba la spec frontend.** La nota del 2026-11-16 en `CLAUDE.md` §5 dice que ninguna pantalla nueva se especifica sin su marco aprobado en `TS-88`. Antes de escribir una spec frontend de la ampliación, comprueba la página de Figma con `get_metadata` de `2162:12`. La salida es muy grande: filtra los nombres de los marcos con `jq`.
2. **Una fecha sin hora no pasa por UTC-5.** `new Date('2026-12-01')` es medianoche UTC, y en `America/Guayaquil` sale «30 nov». `formatDate` usa `timeZone: 'UTC'`. Lo cubre el test #2.
3. **Hueco real en el C3 del #3.** 95000000 ms deja 2,39 h, que da lo mismo truncado que redondeado. El ejemplo pasó a 96600000 ms (1 d 2 h 50 min). Elige siempre ejemplos cuyo resto quede por encima de la mitad.
4. **Otra vez, mutaciones mal escritas (v55 §4.5).**
   - El chip «Atrasada» mutado no se pintaba, porque su contenedor sigue condicionado a `is_overdue`.
   - La mutación de «detalle antes de su fila» dejaba la fila real en su sitio.

   Antes de concluir que hay un hueco, comprueba que la mutación cambia lo que se ve.
5. **C3 sin tocar git.** Las mutaciones se aplicaron con un script del scratchpad: guarda el archivo, lo muta, corre el test y lo restaura en un `finally`. Un intento de `git stash` para comparar los avisos de lint lo bloqueó el clasificador (regla 1). Para comparar, lista los archivos con avisos y no uses stash.
6. **`user.type` funciona con `<input type="date">` en jsdom.** Escribe `'2026-12-20'` y `user.clear` lo deja vacío. Se comprobó antes del rojo.
7. **Tablas anidadas en los tests.** `getAllByRole('cell')` dentro de una fila también devuelve las celdas de la tabla anidada. Los helpers `celdas()` y `filas()` de `DashboardPage.test.tsx` filtran por `parentElement` y `closest('table')`.
8. **Tiempos agotados en la suite completa.** `main.test.tsx`, `main.redirect.test.tsx` y dos casos de `audioAnalysis.test.ts` superan los 5 s cuando la máquina va cargada; solos pasan. Con `--maxWorkers=2` pasó todo (664/664).
9. **Enlace de invitación en local.**
   - El `.env` local tiene `MAIL_MAILER=resend`, no `log` como dejó v42. Una invitación a un correo inventado sale por Resend.
   - El token solo se guarda como SHA-256: no se puede recuperar.
   - Para obtener el enlace: pon `MAIL_MAILER=log` y ejecuta `config:clear`. Luego decodifica el log con `quoted_printable_decode` y busca `/invitacion/`. También se puede emitir un token con tinker, igual que `issueInvitation`.
10. **`graphify` no está en el PATH de esta sesión** (salida 127), al contrario de lo que dice v55 §6. `graphify update .` queda pendiente.

## 5. Drift detectado

| Drift | Dueño | Estado |
| --- | --- | --- |
| Spec backend `TS-95`: la contraparte figuraba «bloqueada» y la decisión 7 seguía abierta | Spec backend `TS-95` | **Resuelto**: enlace a la spec frontend y decisión 7 cerrada. |
| Nota del marco 33: «vacío al crear no la envía», contra la decisión 7 | `TS-88` | **Resuelto** en Figma. |
| Las tarjetas de `TS-85` en los marcos 29-32 llevan etiquetas que no son las de la app («Activos» o «Inactivos», en vez de los estados reales) | `TS-88` | Pendiente, cosmético. La spec frontend §1 dice que son ilustrativas y que las tarjetas no cambian. |
| `.env` local con `MAIL_MAILER=resend`, contra v42 | Equipo | Pendiente (§4.9). |
| La checklist de Jira de `TS-95` sigue sin marcar | Equipo | Pendiente. |

## 6. Bloqueos y pendientes

- **PR de `feature/TS-95-dashboard-proceso` hacia `develop`** y prueba en staging (`.09`, equipo). Antes, en la base de staging, `migrate` (`add_due_date_to_productions_table`). Los pasos de prueba local que se dieron en esta sesión sirven de guion: alta y edición con fecha, atraso, revisión vencida (retrasando `verified_at` con tinker), móvil a 390 px y 403 para el artista.
- **`TS-101`**: evaluación de las ideas del dashboard. No entra en S6; cualquier idea aprobada necesita historia, marcos, spec y, si pide datos nuevos, ERD y ADR.
- **Fidelidad visual:** los colores de los chips están en hexadecimal hasta `TS-73`..`TS-76`.
- ADR: siguen ABIERTOS 5.8, 8.5 y 11.5; D7.10, PARCIAL. Ninguno bloquea `TS-95`.
- Lo demás de v55 §6 sigue vigente (PR de `TS-93` y recorrido de staging tras la corrección de `App.tsx`).

## 7. Próximos pasos

1. Equipo: abrir el PR de `TS-95`, migrar staging, probar y hacer el merge. Marcar la checklist de Jira.
2. Siguiente historia del S6 según `sprint-06.md`: `TS-94` (correos del flujo). El corte del 2026-12-07 decide si entra.
3. `TS-33`/`TS-34` (sesiones de estudio, HU-22/HU-23).
4. Ejecutar `graphify update .` desde un terminal donde esté instalado.

## 8. Cómo retomar el entorno

Sin cambios respecto a v51 §8 y v55 §8, salvo esto:

- En la rama de `TS-95`: `docker exec -u sail backend-laravel.test-1 php artisan migrate` (columna `due_date`).
- Para recibir los correos en local, `MAIL_MAILER=log` en `backend/.env` y `sail artisan config:clear` (§4.9).

La próxima consolidación toca al cerrar v60 y cubre v51–v60.
