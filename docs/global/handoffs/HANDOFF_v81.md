# Handoff v81 — Track Studio

**Fecha:** 2026-12-14 · **Sprint:** fuera de sprint (el S6 cerró el 2026-12-11) · **Capa(s):** diseño y docs
**Foco de la sesión:** `TS-101`. Pasa de evaluar ideas del dashboard a diseñar un dashboard nuevo con un módulo de indicadores (el «mini-core» de la tesis). Bocetos con el equipo y documento de diseño aprobado.

> **Rama:** `feature/TS-101-dashboard-indicadores`, desde `develop` (`ca226ea`, con `TS-82` y `TS-103` ya fusionados). **Numeración:** se escribió como v80, pero el mismo día la sesión de `TS-75` publicó su propio `HANDOFF_v80` y el consolidado v71–v80, ya archivados en `trackstudio-documentacion`. Este pasa a v81 antes de subirse. `HANDOFF_v80` y el consolidado v71–v80 llegan con el merge de `feature/TS-75-ui-acceso-artista`; hasta entonces, léelos desde esa rama.

## 1. Resumen ejecutivo

El equipo amplió `TS-101`: ya no es solo una evaluación, ahora se diseña e implementa. El **documento de diseño está aprobado** (`docs/backlog/ts101-dashboard-diseno.md`): dashboard para el productor, con lenguaje directo, y un módulo de indicadores en `backend/app/Metrics/` que el comité ve a través del modal ⓘ de cada número. Se entrega en 5 historias. **Lo siguiente:** dar de alta las historias en Jira con la nota de alcance, y después, para la historia 1, los marcos de Figma (escritorio y móvil), la spec, el rojo y el Green.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Evaluación de las 8 ideas de `TS-101` | Escrita y después sustituida por el diseño (sin commitear). Sus conclusiones están en el registro del diseño |
| Bocetos con el equipo | 9 pantallas en el servidor de bocetos local (`.superpowers/brainstorm/`, fuera del repo): tres direcciones, mezclas v1–v3 y vistas completas v4–v6. **Aprobada la v6** (`completo-v6.html`) |
| Paleta de los gráficos | Validada con el validador de daltonismo sobre el fondo oscuro de la app: `#9887ef`, `#e76624`, `#00a888` pasan todos los pares |
| Documento de diseño | `docs/backlog/ts101-dashboard-diseno.md`, revisado por un subagente que leyó como quien lo va a construir (4 preguntas: 2 resueltas por el agente, 2 por el equipo). Aprobado por el equipo |
| `.gitignore` | Añadido `.superpowers/`: guarda los bocetos y la clave de sesión del servidor local, y el repo es público |
| Numeración | La consolidación v71–v80 ya la hizo la sesión de `TS-75` (ver la cabecera). Este handoff es el primero después de ese consolidado |

## 3. Decisiones tomadas en esta sesión

Todas están en el documento de diseño, que es su dueño. Resumen:

1. **Del equipo:** `TS-101` se amplía para implementar. El dashboard es para el productor y le enseña el mini-core al comité.
2. **Del equipo:** el mini-core es un **módulo de indicadores** (enfoque B): una clase por indicador (datos → regla → resultado + explicación) y una ruta por sección. Se descartaron ampliar el endpoint actual (A) y guardar cierres de periodo (C, que rompe I8).
3. **Del equipo:** pantalla v6. Las secciones son KPIs, resumen, Entregas, Para hoy, Sesiones, Revisiones y calidad del audio, Qué produces y Estudio. Gráficos de pastel donde funcionan (donas); barras cuando hay que comparar.
4. **Del equipo:** el detalle va en un **modal ⓘ**, no en un panel lateral, y el lenguaje es directo y en tú, para el productor.
5. **Del equipo:** los pendientes son **automáticos**, sin casilla y sin guardar nada. «Sin verificación técnica» es el **análisis técnico** de `TS-91`. La **cuota** de almacenamiento es de **100 GB**.
6. **Del equipo:** los indicadores de periodo cuentan **hechos** (la primera aprobación de cada canción), así que un periodo cerrado no cambia. Esto se aparta de la regla 4 de `TS-95`, pero solo para los KPIs.
7. **Del equipo:** una sola página que **crece por pasos**: la nueva sustituye a `/dashboard` desde la historia 1, y lo viejo se queda al final hasta la historia 5.
8. **Del equipo:** las reglas de cálculo de §6 (entregas a tiempo, ritmo, «Justo» a 2 días, «Sin datos» con menos de 2 aprobaciones o de 7 días, días desde que se crea la producción) y **Recharts 3** para los gráficos.
9. **Del agente (marcadas en el diseño):** comparar el mes en curso con el anterior completo; ⓘ solo en los KPIs y en la proyección; qué son «las que más pesaron» en cada KPI; «Horas de estudio» sigue al selector; Recharts se instala en la historia 1; el espacio usado es una aproximación desde la base de datos.

## 4. Trampas y hallazgos

1. **El audio borrado sigue ocupando S3:** la API no tiene `s3:DeleteObject` (HU-12, D4.5). El «Almacenamiento» de `TS-85` solo suma lo vigente, así que se queda corto frente al gasto real.
2. **«Volumen muy bajo» se obtiene de `TechnicalCheck`** partiendo el chequeo de LUFS por el signo. Volumen y pico solo aplican a masters.
3. **`productions` no tiene estado ni fecha de fin:** «terminada» y su fecha se derivan de las aprobaciones (diseño §6.1).
4. **Validador de paleta:** el verde y el ámbar de estado de la app fallan la separación para daltonismo entre ellos como categorías. Se usan solo como estado, siempre con ícono y texto.
5. **El servidor de bocetos se apaga solo tras 4 h sin uso.** Para reabrirlo: `start-server.sh --project-dir <repo>` del skill de brainstorming, que reutiliza el puerto.
6. **Gate de GateGuard:** pide datos antes del primer Bash y de la primera escritura de cada archivo (memoria `gateguard-fact-forcing`).

## 5. Drift detectado

- `TS-101` en Jira sigue descrita como «evaluación, sin código». Al dar de alta las historias, hay que actualizar su descripción o cerrarla apuntando a ellas.
- Heredados de v79: la checklist de Jira de `TS-82` sin marcar y `TS-94` en «Por hacer» en `jira-key-map.md`.

## 6. Bloqueos y pendientes

- **Bloquea la spec de la historia 1:** el alta en Jira (historias y AC) y la nota de alcance en `roadmap.md` y `CLAUDE.md` §5 (diseño §11). Sin la nota, el dashboard nuevo sigue fuera de alcance.
- **Bloquea la spec frontend:** los marcos de Figma de escritorio y móvil de la historia 1, en la página de `TS-88`.
- Siguen ABIERTOS en el ADR el 8.5 (rate limiting) y el 11.5 (medición de RNF). No bloquean.

## 7. Próximos pasos

1. **Equipo:** subir la rama (comandos al final del chat).
2. **Agente:** redactar las 5 historias para Jira (bajo `TS-4`, con AC) y la nota de alcance en `roadmap.md` y `CLAUDE.md` §5. **Equipo:** aprobar. **Agente:** darlas de alta por `atlassian-ts` y actualizar `TS-101`.
3. **Agente:** marcos de Figma de la historia 1 (KPIs, resumen, modal ⓘ, selector de periodo, pie y la convivencia con lo viejo), en escritorio (1280) y móvil (390), desde el boceto v6. **Equipo:** aprobar.
4. **Agente:** plan de la historia 1 (skill `writing-plans`), spec backend y frontend (con la tabla responsive 390/768/1280) y tests en rojo. **Equipo:** Green. **Agente:** C3 y review.

## 8. Cómo retomar el entorno

Sin cambios respecto al consolidado v61–v70 §9 (y al v71–v80 de la rama de `TS-75`). Para volver a ver los bocetos: los HTML están en `.superpowers/brainstorm/71867-1797264551/content/` (fuera de git). Se abren con el servidor del skill de brainstorming o directamente en el navegador, aunque sin el marco de estilos del servidor.
