# TS-101 — Diseño del nuevo dashboard y del módulo de indicadores

> **Jira:** `TS-101` (nació como Task de evaluación y el equipo la amplió el 2026-12-14 para diseñar e implementar) · **Fecha:** 2026-12-14 · **Estado:** aprobado por el equipo (2026-12-14); historias `TS-105`..`TS-109`
> **Boceto aprobado:** v6 (sesión de bocetos del 2026-12-14, `completo-v6.html`, fuera del repo). Pasa a Figma antes de cada spec frontend.
> **Relacionadas:** `TS-85` y `TS-95` (dashboard actual), `TS-91` (análisis técnico), `TS-92` (revisiones), `TS-33`/`TS-34`/`TS-102` (sesiones), `TS-31` (invitaciones)

Este documento no es una spec. Fija qué se construye y por qué, para que cada historia derivada escriba su spec de capa sin volver a preguntar lo ya decidido. Las reglas de cálculo de §6 las confirmó el equipo el 2026-12-14.

## 1. Intención

El dashboard actual cuenta **cuánto hay** (artistas, producciones, canciones, gigas), pero no dice **cómo va el estudio** ni **qué hay que hacer hoy**. El nuevo dashboard sirve a dos públicos:

- **El productor de Millenium Sound, en su día a día** (público principal). Abre el dashboard para saber qué atender hoy, si va a llegar a sus fechas y cómo trabajan él y sus artistas. Todo el texto le habla a él, en tú, sin jerga.
- **El comité de titulación**, que tiene que ver un **mini-core**: un módulo propio que procesa los datos de la aplicación con reglas fijas y produce indicadores, igual que el core de un sistema de facturación procesa movimientos. En pantalla no se nombra el «motor». Se demuestra con el ⓘ de cada indicador, que explica de qué datos sale y cómo.

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- KPIs del periodo con su variación frente al periodo anterior y su tendencia.
- Pendientes automáticos que llevan a la pantalla donde se resuelven.
- Anticipar los atrasos (proyección de entrega), no solo mostrarlos.
- Calidad del proceso y del audio, mezcla de formatos, sesiones y estado del estudio (espacio y artistas).
- Que cada número se pueda explicar (modal ⓘ), con las mismas cifras que lo produjeron.
- Que sea fácil de usar desde el principio (§7).

**No objetivos**
- Dashboard del artista: el AC vigente dice que solo lo ve el productor.
- Avisos o correos por riesgo, atraso o asistencia: `TS-82` los excluye y `TS-94` no se amplía.
- Rentabilidad: la app no guarda precios. Se da el esfuerzo por formato para que el productor lo cruce con lo que cobra.
- Purgar el audio borrado: el dashboard lo muestra, pero no lo borra (D4.5, HU-12).
- Filtros por artista o producción y exportar: nadie los pidió.

**Anti-objetivos (aunque funcione, sería un fracaso)**
- Un número que no cuadra con su explicación.
- Una lista de pendientes que miente: algo marcado como hecho que sigue sin hacerse.
- Una página que espera a todo para mostrar algo, o que cae entera porque falla una sección.
- Texto que suena a informe para el comité en vez de a herramienta para el productor.
- Guardar datos derivados (ERD I8).

## 3. Restricciones

- **Alcance:** el S6 cerró el 2026-12-11 y el roadmap no define sprints después. Es alcance nuevo, como `TS-82`: antes de la primera spec hace falta una decisión en `roadmap.md` y una nota en `CLAUDE.md` §5 que levante el veto.
- **Datos:** ERD I8, todo se calcula al leer. No hacen falta tablas ni columnas nuevas (§8).
- **Rol:** solo el productor (`perform-producer-action`, D8.1), como `TS-85`.
- **Zona horaria:** «hoy», «esta semana» y «este mes» en `America/Guayaquil` (D3.2, ERD §3.3). Las semanas van de lunes a domingo.
- **Umbrales técnicos:** `TechnicalCheck::THRESHOLDS` es la única copia (D7.10, que sigue PARCIAL en sus valores y no bloquea).
- **Figma antes de cada spec frontend** (página de `TS-88`, regla de `CLAUDE.md` §5).
- **Reparto de roles:** el agente escribe specs, tests en rojo y revisión. El código de aplicación lo escribe el equipo, salvo que pida la excepción por tarea.
- **ADR abiertos:** 8.5 (rate limiting) y 11.5 (medición de RNF). No bloquean, pero nada de esto se presenta como evidencia de RNF-03.

## 4. Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
| --- | --- | --- | --- |
| A. Ampliar `GET /api/v1/dashboard` | Más bloques en la respuesta actual | Lo más rápido | Endpoint enorme; la página espera a todo; no se ve un motor |
| **B. Módulo de indicadores (elegido)** | Una clase por indicador: datos → regla → resultado + explicación; API por secciones | El número y su explicación salen de la misma clase; cada sección carga sola; se prueba sin base de datos; es un mini-core que se explica | Más archivos y más endpoints que A |
| C. Cierres de periodo guardados | Un proceso programado calcula y guarda los indicadores de cada periodo | Lo más parecido a un core de facturación; tendencias baratas | Rompe I8 (ERD y ADR), necesita un proceso programado en Railway (infraestructura, §0.6) |

**Elegido B por el equipo (2026-12-14).** B no cierra la puerta a C: si un día el cálculo pesa, los mismos indicadores pueden guardar su resultado por periodo.

## 5. La pantalla (boceto v6)

Orden de arriba abajo, de lo urgente a lo analítico. El selector **Este mes / Esta semana** afecta a los KPIs, el resumen, Sesiones (salvo «Hoy») y Revisiones y calidad. Entregas, Para hoy y Estudio muestran siempre el estado actual. «Qué produces» va siempre a 6 meses.

| Sección | Contenido |
| --- | --- |
| KPIs | Entregadas a tiempo · Aprobadas sin cambios · Respuesta del artista · Cambios por canción. Valor, variación frente al periodo anterior, tendencia de 6 periodos y ⓘ. |
| Resumen | Una o dos frases armadas por reglas (sin IA): lo que más mejoró, lo que más empeoró y la producción más urgente. |
| Para hoy | «Por hacer» (pendientes automáticos con su acción) y «¿A quién se espera?» (al artista / a ti). |
| Entregas | Contadores: Vencidas · Vencen en 2 días · Vencen en 3 a 7 días · Más adelante. Al tocar uno se filtra la lista de proyección. |
| Sesiones | Agenda de hoy con la asistencia · esta semana · por responder · promedio por semana · horas de estudio del periodo · «¿Confirman que vienen?». |
| Revisiones y calidad del audio | Dona «Versiones que enviaste» + «Nadie comentó» · dona «Revisión técnica del audio» · «Problemas más comunes» (barras sobre N versiones revisadas). |
| Qué produces · 6 meses | Dona «Terminadas por formato» · tabla «Cuánto trabajo lleva cada formato». |
| Estudio | «Espacio usado» de 100 GB (en uso / borrado / subidas que fallaron) · «Qué ocupa más» (producción o artista) · «Artistas» por estado e invitaciones. |
| Todas las producciones | La tabla actual de `TS-95`, plegada. Entra en `TS-109` y pide sus datos al abrirse (decisión del equipo, 2026-12-28). |
| Pie | «Datos de este mes: N versiones, N respuestas, N comentarios y N sesiones. Actualizado a las HH:MM.» |

**Modal ⓘ** (sustituye al panel lateral; decisión del equipo): «Qué mide», «Cómo sale el número» (cuántos datos entraron, el resultado y el del periodo anterior) y «Las que más pesaron» (hasta 3 + «Ver todas»). Usa el `Dialog` de shadcn que ya está en `frontend/src/components/ui/dialog.tsx`.

**Qué lleva ⓘ** (decisión del agente): los cuatro KPIs (paso 1 de §10) y el estado de cada fila de la proyección (paso 2). En la proyección, el modal muestra el ritmo, las canciones pendientes, el fin estimado y la regla del estado. Las donas, los contadores y Estudio no llevan ⓘ: son conteos directos, con su texto alternativo, y no hay regla que explicar. Si el equipo lo pide para alguno, se añade en su historia.

**Lenguaje** (decisión del equipo): directo, en tú, para el productor. El glosario del boceto v6 manda: «Cambios por canción» (no «rondas»), «¿A quién se espera?» («Al artista» / «A ti»), «Revisión técnica del audio», «Satura», «Silencio en medio», «Viene / No confirma».

## 6. Indicadores: definiciones

Notación: **periodo** = el mes o la semana elegidos, en `America/Guayaquil`; **anterior** = el periodo completo anterior. Todos los KPIs son proporciones o medias, así que comparar un mes a medias con uno completo es justo (decisión del agente). Las versiones, canciones, producciones y decisiones borradas no cuentan, como en `TS-95` §3.3 regla 1.

### 6.1 Conceptos compartidos

- **Canción aprobada:** su última versión verificada vigente tiene decisión `aprobada` (`TS-95` regla 4, la misma definición en todo el dashboard).
- **Producción terminada:** tiene al menos una canción y todas están aprobadas. **Fecha de fin:** la más reciente de esas aprobaciones (`version_reviews.created_at`, pasada a fecha en Guayaquil).
- **Cambios de una canción:** sus versiones verificadas vigentes con `cambios_pedidos` (`TS-95` regla 9).
- **Los indicadores de periodo cuentan hechos, no el estado actual** (decisión del equipo, 2026-12-14). Un periodo cerrado no cambia después, igual que una factura emitida no se reescribe:
  - Una canción cuenta **una vez, en el periodo de su primera aprobación**. Si después se sube otra versión y se reabre, eso no mueve el periodo ya contado.
  - Para los KPIs, **«Cambios»** son los `cambios_pedidos` anteriores a esa primera aprobación.
  - Una producción queda **terminada en la fecha en que su última canción recibió su primera aprobación**, y esa fecha no cambia aunque una canción se reabra.
  - Lo que muestra **el ahora** (Entregas, Por hacer, la tabla de `TS-95`) sigue usando el estado actual: responde a otra pregunta.
  - Esto se aparta a propósito de la regla 4 de `TS-95` para los KPIs. La spec de la historia 1 lo anota en la de `TS-95`.

### 6.2 KPIs

| Indicador | Regla | Sin datos |
| --- | --- | --- |
| Entregadas a tiempo | Producciones con `due_date` dentro del periodo y ya pasada, más las que vencen hoy si están terminadas. Una que vence más adelante no cuenta todavía, aunque esté terminada (`TS-120`). «A tiempo» = terminada con fecha de fin ≤ `due_date`. Se muestra «N de M». (decisión del equipo) | «—» y «Aún sin entregas que contar este mes» |
| Aprobadas sin cambios | De las canciones cuya aprobación cae en el periodo, el % que se aprobó con 0 cambios. | «—» |
| Respuesta del artista | Media de `version_reviews.created_at − versions.verified_at` de las decisiones del periodo, en horas. Es la regla 10 de `TS-95`, acotada al periodo. | «—» |
| Cambios por canción | Media de los cambios de las canciones aprobadas en el periodo. | «—» |

**«Las que más pesaron» en el modal** (decisión del agente): en «Entregadas a tiempo», las que llegaron tarde o siguen sin terminar, de la más atrasada a la menos. En «Aprobadas sin cambios», las canciones que más cambios necesitaron. En «Respuesta del artista», las esperas más largas. En «Cambios por canción», las canciones con más cambios. Siempre salen de los mismos datos que dieron el número.

**Variación:** valor del periodo menos el del anterior. La flecha va en verde si mejora y en rojo si empeora: subir es bueno en las dos primeras y malo en las dos últimas. **Tendencia:** el mismo cálculo en los 6 periodos que terminan en el actual.

### 6.3 Resumen escrito (reglas, sin IA)

1. De los KPIs con variación, el que más mejoró y el que más empeoró, comparados por variación relativa. Si ninguno cambia, «Este mes va igual que el anterior».
2. Si hay alguna producción «No llega» o vencida, «Ojo con «X»: …», con la más urgente según el orden de §6.4.
3. Como mucho dos frases. Las plantillas viven en el frontend, y el backend devuelve los datos que las rellenan (qué KPI, cuánto, qué producción).

### 6.4 Entregas

- **Contadores** (producciones vigentes sin terminar y con `due_date`): Vencidas (`due_date` < hoy) · Vencen en 2 días (hoy a hoy+2) · Vencen en 3 a 7 días (hoy+3 a hoy+7) · Más adelante (> hoy+7). Las que no tienen fecha no cuentan y se nombran debajo («3 sin fecha»).
- **Proyección por producción** (riesgo de entrega, la pieza central del mini-core):
  - **Ritmo** = canciones aprobadas ÷ semanas desde la primera versión verificada de la producción. (decisión del equipo)
  - **Fin estimado** = hoy + pendientes ÷ ritmo.
  - Estados: **No llega** (fin estimado > `due_date`) · **Justo** (fin estimado a 2 días o menos de `due_date`) · **A tiempo** · **Sin datos suficientes** (menos de 2 aprobaciones o menos de 7 días de historia; con 2 canciones en total basta 1 aprobación, enmienda del 2026-12-22). (decisión del equipo)
  - Orden: vencidas, No llega, Justo, A tiempo, Sin datos; después por `due_date`.
  - Se implementa como una función pura sin base de datos (`DeliveryForecast`), con tests unitarios.

### 6.5 Para hoy

**Por hacer:** pendientes automáticos (decisión del equipo). Cada uno desaparece cuando deja de cumplirse su condición: no hay casillas y no se guarda nada. Tipos y orden:

1. Producción «No llega» o vencida → «Abrir» (la producción).
2. Versión esperando al artista desde hace más de `REVIEW_OVERDUE_AFTER_HOURS` (72 h, la misma constante de `TS-95`) → «Abrir» (la canción).
3. Última versión de una canción con `cambios_pedidos` → «Subir» (la canción).
4. Solicitud de sesión `solicitada` con inicio futuro → «Responder» (la sesión).
5. Artista `invitado` con `invitation_expires_at` pasado y un acceso vigente → «Abrir» (la producción de ese acceso, desde donde se renueva).

Dentro de cada tipo, del más antiguo al más nuevo. Como mucho 8 visibles y «Ver todos (N)».

**¿A quién se espera?** (periodo): **espera al artista** = `verified_at` → decisión. **Espera al productor** = decisión `cambios_pedidos` → `verified_at` de la siguiente versión verificada de la misma canción. Solo cuentan los tramos cerrados dentro del periodo. Se muestra la media de cada uno y su proporción sobre la suma. Una versión superada sin decisión no cuenta para nadie (ERD §3.9).

### 6.6 Sesiones

- **Hoy:** sesiones `confirmada` y `solicitada` de hoy, por hora, con su `artist_attendance` (Viene / No viene / No confirma). Las solicitadas llevan la marca «Por responder».
- **Esta semana:** `confirmada` de la semana en curso. **Por responder:** `solicitada` con inicio futuro. **Por semana:** media de `confirmada` por semana en las 4 últimas semanas completas. **Horas de estudio:** suma de duraciones `confirmada` del periodo elegido, pasadas y futuras. La etiqueta sigue al selector: «Este mes» o «Esta semana» (decisión del agente).
- **¿Confirman que vienen?** (periodo): `artist_attendance` de las `confirmada` del periodo.

### 6.7 Revisiones y calidad del audio (periodo = versiones verificadas en el periodo)

- **Versiones que enviaste:** aprobada / con cambios / sin respuesta (sin fila en `version_reviews`). **Nadie comentó:** versiones sin ningún comentario.
- **Revisión técnica del audio:** sin problemas (con `analysis` y ningún chequeo en `warning`) / con problemas / sin revisar (`analysis` nulo).
- **Problemas más comunes:** sobre las revisadas, cuántas versiones tienen cada chequeo en `warning`. El de volumen se parte por el signo: «muy bajo» si `integrated_lufs` < objetivo − tolerancia y «muy alto» si está por encima. Encima de las barras, «De N versiones revisadas». Las cifras «sin problemas» y «con problemas» solo van en la dona (decisión del equipo, 2026-12-22). Volumen y pico solo aplican a masters (`TechnicalCheck`).

### 6.8 Qué produces (últimos 6 meses)

- **Terminadas por formato:** producciones con fecha de fin en los últimos 6 meses, por `format`.
- **Esfuerzo por formato:** terminadas · media de cambios por canción · media de días desde `productions.created_at` hasta la fecha de fin. (decisión del equipo)

### 6.9 Estudio

- **Espacio usado** sobre una cuota de **100 GB** (decisión del equipo; una constante, como los umbrales). Desglose:
  - **En uso:** versiones vigentes `verificada`.
  - **Borrado, aún ocupa espacio:** versiones con `deleted_at` que llegaron a `verificada`. El audio sigue en S3 hasta la purga (D4.5, HU-12).
  - **Subidas que fallaron:** `fallida`, más las `pendiente` vencidas según `Version::ABANDON_AFTER_MINUTES`, por su `size_bytes` declarado. No suman en el total ni en la barra: se muestran aparte como «hasta N», porque pocas llegan a S3 (decisión del equipo, 2026-12-28).
  - Es una **aproximación desde la base de datos**, no un inventario de S3: el texto del ⓘ lo dice.
- **Qué ocupa más:** espacio en uso por producción o por artista, las 5 primeras y «Otras N».
- **Artistas:** por `status` (`ArtistStatus`), separando las invitaciones vencidas (`invitado` con `invitation_expires_at` pasado) y los que aún no se han invitado (`invitado` sin esa fecha; decisión del equipo, 2026-12-28). Debajo, los nombres de los que no aceptaron (hasta 5).

### 6.10 Pie

Cuántas versiones verificadas, decisiones, comentarios y sesiones entraron en los cálculos del periodo, y la hora de la respuesta.

## 7. Requisitos de uso (decisión del equipo: desde el inicio)

- **Filas enteras clicables**, con un área de al menos 44 px de alto, y una acción con verbo claro por fila («Responder», «Subir», «Abrir»).
- **Teclado y lector de pantalla:** todo se recorre con Tab y el foco se ve siempre. El modal atrapa el foco, se cierra con Esc y devuelve el foco al ⓘ. Cada gráfico lleva un texto alternativo con sus cifras y una tabla accesible.
- **Los gráficos no dependen del color:** cada parte lleva ícono y texto, y la paleta pasa la validación de daltonismo sobre el fondo oscuro de la app (validada en la sesión de bocetos).
- **Números alineados a la derecha, con cifras del mismo ancho**, y formatos en español (coma decimal, «31 h», «38,4 GB»).
- **Cada sección carga, falla y se vacía por su cuenta:** esqueleto mientras llega, un error local con «Reintentar» y un estado vacío que dice qué hacer.
- **Responsive 390 / 768 / 1280** (tabla responsive en cada spec frontend): en el teléfono, los KPIs van de dos en dos, las tablas pasan a tarjetas y las donas se ponen encima de su leyenda.

## 8. Arquitectura

### 8.1 Backend: el módulo de indicadores

- Carpeta nueva `backend/app/Metrics/`. Cada indicador es una clase con `compute(Period $period): IndicatorResult`. `IndicatorResult` lleva `value`, `previous`, `trend` (6 valores), `inputs` (cuántos datos entraron) y `contributors` (los que más pesaron, para el modal).
- Las **reglas puras** (proyección, variación, tramos de plazos, resumen) son funciones sin base de datos con tests unitarios. Las consultas van aparte, en un lector por sección que carga lo necesario en un número constante de consultas (el patrón de `TS-95` §3.4 y su test #12).
- `Period` (semana o mes, en Guayaquil) es un valor inmutable con `previous()` y `lastN(6)`.
- Sin tablas nuevas. Las constantes nuevas (`STORAGE_QUOTA_BYTES`, margen de «Justo», mínimos de la proyección) viven cada una en un solo sitio.

### 8.2 API (una ruta por sección, todas del productor)

| Ruta | Sección | `period` |
| --- | --- | --- |
| `GET /api/v1/dashboard/kpis` | KPIs + resumen + pie | `week` · `month` |
| `GET /api/v1/dashboard/deliveries` | Contadores + proyección | — |
| `GET /api/v1/dashboard/today` | Por hacer + ¿A quién se espera? | `week` · `month` (solo la espera) |
| `GET /api/v1/dashboard/sessions` | Sesiones | `week` · `month` |
| `GET /api/v1/dashboard/quality` | Revisiones y calidad | `week` · `month` |
| `GET /api/v1/dashboard/production-mix` | Qué produces | — (6 meses fijos) |
| `GET /api/v1/dashboard/studio` | Estudio | — |
| `GET /api/v1/dashboard/indicators/{id}` | Detalle del modal ⓘ | `week` · `month` |

- `GET /api/v1/dashboard` sigue sirviendo la tabla de `TS-95` hasta que se decida moverla. Las tarjetas de inventario de `TS-85` desaparecen de la pantalla, porque sus datos pasan a Estudio. Es una enmienda de `TS-85` que se registra en su spec. Lo que Estudio no recoge (canciones por estado y sin versión verificada, y duración total) y «Actividad reciente» se retiran sin sustituto (decisión del equipo, 2026-12-28).
- Errores D3.1; `period` inválido → 422 `VALIDATION_ERROR`. 401/403 como `TS-85`.
- Rate limiting: ADR 8.5 sigue ABIERTO; se anota como limitación, igual que en `TS-82`.

### 8.3 Frontend

- Cada sección es un componente con su propia consulta de TanStack Query (clave `['dashboard', sección, period]`). El selector de periodo vive en la URL (`?period=month`), para poder enlazarlo y para que la vista sobreviva a una recarga.
- **Gráficos: Recharts 3** (decisión del equipo, 2026-12-14), directamente para la línea de tendencia de los KPIs; el componente de gráficas de shadcn (`chart.tsx`, que el proyecto aún no tiene) se añade con la primera historia que dibuje donas. Es compatible con React 19 y trae accesibilidad por defecto desde la 3.0. Se descartó el SVG propio porque habría que programar a mano el tooltip, el teclado y el lector de pantalla de 5 gráficos. Se instala en la primera historia que dibuje un gráfico (la 1, por las tendencias de los KPIs), con la versión fijada en el lockfile (D2.1).
- Las plantillas de texto (resumen, modal, estados vacíos) viven en el frontend, en un único archivo de textos del dashboard.

## 9. Rendimiento

- Cada ruta hace un número constante de consultas, con un test como el #12 de `TS-95`.
- Las tendencias calculan 6 periodos sobre los datos que ya se cargaron (un solo rango de fechas), sin una consulta por periodo.
- `analysis` se lee resumido con `jsonb_build_object`, como en `TS-95` §3.4.
- **Límite conocido:** se calcula todo al leer, como en `TS-95`. Para un estudio con decenas de producciones no pesa. Si llegara a pesar, el camino es el enfoque C (§4).

## 10. Orden de entrega

Cada paso es una historia bajo `TS-4`, con su marco en Figma, spec backend, spec frontend, rojo, Green y C3.

**Convivencia durante la entrega** (decisión del equipo, 2026-12-14): la página nueva sustituye a `/dashboard` desde el paso 1. Cada paso añade su sección arriba, en el orden de §5. Las tarjetas de `TS-85` y la tabla de `TS-95` quedan al final hasta el paso 5. Siempre hay una sola página y nada desaparece antes de tener reemplazo.

1. **Base del módulo + KPIs + resumen + modal ⓘ + pie.** Es el corazón del mini-core y deja montada la página nueva con el selector de periodo.
2. **Entregas** (contadores + proyección, `DeliveryForecast`).
3. **Para hoy + Sesiones.**
4. **Revisiones y calidad del audio.**
5. **Qué produces + Estudio** (y la retirada de las tarjetas de `TS-85`).

## 11. Pendiente antes de la primera spec

1. ~~Alta de las cinco historias en Jira (bajo `TS-4`) con sus AC, y la nota de alcance en `roadmap.md` y `CLAUDE.md` §5.~~ Hecho el 2026-12-14: `TS-105` (paso 1) a `TS-109` (paso 5); `TS-101` cerrada.
2. Marco en Figma de la historia 1 (página de `TS-88`), a partir del boceto v6.

## 12. Lo que queda a quien construye

- Nombres concretos de clases y archivos dentro de `app/Metrics/`, siguiendo `backend/docs/nomenclatura.md`.
- Estructura de componentes del frontend, siguiendo `frontend/docs/nomenclatura.md`.
- Textos finales de estados vacíos y errores, dentro del glosario de §5.

## Registro

- 2026-12-29: ajustes de `TS-120`: «Entregadas a tiempo» solo cuenta fechas que ya llegaron (§6.2), «Vencen en 3 a 7 días» (§5 y §6.4) y «Para hoy» antes de «Entregas» (§5). Aprobada por el equipo e implementada el mismo día.
- 2026-12-14: sustituye a `evaluacion-ts101.md` (análisis de las 8 ideas originales, sin commitear). Sus conclusiones quedan absorbidas: la idea 6 (zonas calientes) y la 7 (actividad semanal) quedan fuera, y la 8 (carga por artista) se queda en «Qué ocupa más» y «Artistas».
