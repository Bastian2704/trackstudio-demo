# Sprint 6 - Revisión completa, sesiones, producción y entrega

**Estado:** iniciado en Jira el 2026-11-30 al cerrar `TS Sprint 5` (id 73). `TS Sprint 6` es el id 74. Jira manda sobre estado, checklist y criterios de aceptación.
**Ventana:** 2026-11-30 a 2026-12-11 (10 días hábiles; Jira cierra el 2026-12-14). **Releases:** gate R2 (beta con artista en staging) y gate R3 (producción y aceptación).
**Compromiso:** **38 SP** = 27 SP planificados (HU-22, HU-23, HU-27, HU-28, `TS-93`, `TS-94`, `TS-95`) + 8 SP de cierre de HU-24..HU-26 + 3 SP de `TS-92` arrastrada del S5. Es el último sprint: no hay S7 al que arrastrar.

## Cierre del S5

`TS Sprint 5` se cerró el 2026-11-30 con **25 de 28 SP**: TS-28..TS-32, TS-90 y TS-91 en `Listo`, más TS-44, TS-86, TS-87 y TS-88. Pasaron al S6:

| Jira | SP | Motivo |
| --- | --: | --- |
| `TS-92` Flujo de revisión | 3 | Sin empezar: esperaba a la parte B de HU-21. |
| `TS-99` HU-21 parte B (nueva, Story) | — | `TS-32` quedó en `Listo` con la parte A; `CommentPolicy` sigue solo con el productor (decisión del equipo del 2026-11-30). |
| `TS-73`, `TS-74` UI Figma | — | Sin empezar. |
| `TS-35`..`TS-37` HU-24..HU-26 | (8) | Estaba previsto que cierren en S6; faltan las casillas `.s4` y `.s5`. |

## Capacidad y riesgo de alcance

La velocidad real fue de 16 SP (S4) y 25 SP (S5). La cifra del S5 cuenta los 3 SP de `TS-32` (HU-21) aunque la parte B pasó a `TS-99`, por decisión del equipo. Sin ellos, contando solo lo completo como pide el roadmap, la velocidad del S5 es de unos 22 SP. 38 SP en 10 días está por encima de lo que el equipo ha cerrado. Decisión del equipo del 2026-11-30: entran todas, con **corte el lunes 2026-12-07** y el orden de recorte ya acordado en el S5:

1. Si `TS-92` no está Done el 2026-12-07 → `TS-94` (correos) sale al backlog.
2. Si `TS-93` no está en Green el 2026-12-09 → `TS-95` (dashboard) sale también.

No se recortan: `TS-92`, `TS-99`, HU-22, HU-23, HU-27, HU-28, `TS-93`, el cierre de HU-24..HU-26 ni las Tasks de Figma.

## Dependencias

```mermaid
flowchart LR
    B["TS-99 · artista comenta"] --> R["TS-92 · revisión"]
    R --> AB["TS-93 · A/B"]
    R --> MAIL["TS-94 · correos"]
    R --> DASH["TS-95 · dashboard"]
    S22["TS-33 · HU-22 sesiones"] --> S23["TS-34 · HU-23 calendario"]
    INF["TS-44 · PR #73"] --> PROD["TS-38 · HU-27 producción"] --> UP["TS-98 · uptime"]
    AB --> R2{"Gate R2 · 10 dic"}
    S23 --> R2
    R2 --> R3{"Gate R3 · 11 dic"}
    PROD --> R3
    Q["TS-35..TS-37 · calidad"] --> R3
    DOC["TS-39 · HU-28 docs y aceptación"] --> R3
```

El camino crítico es `TS-99 → TS-92 → TS-93`. Las sesiones (HU-22/HU-23) no dependen de él y corren en paralelo.

## Cronograma

Cada historia sigue el ciclo de la metodología: spec → rojo (agente) → Green (equipo) → C3 y review (agente). Tres carriles en paralelo: **A** revisión, **B** sesiones, **C** infraestructura, calidad y documentación (equipo).

### Semana 1 (30 nov - 4 dic): desbloquear y producción

| Día | Carril A (revisión) | Carril B (sesiones) | Carril C (equipo) |
| --- | --- | --- | --- |
| Lun 30 | `TS-99` spec backend + rojo; Green backend | — | Revisar y mergear PR #73 (`TS-44`). Decidir PR #53..#55. |
| Mar 1 | `TS-99` spec frontend + rojo + Green + C3. `TS-92` spec backend (`version_reviews`, ERD §3.9) | — | — |
| Mié 2 | `TS-92` rojo + Green backend + C3 | HU-22 spec backend (`studio_sessions`, ERD §3.8) + rojo | Ensayo de despliegue a producción (`TS-38`): solo comprueba la infraestructura y permite activar `TS-98`. El incremento no se libera hasta el gate R3. |
| Jue 3 | `TS-92` spec frontend (marco de `TS-88`) + rojo + Green | HU-22 Green backend + C3 | `TS-98` uptime tras el despliegue |
| Vie 4 | `TS-92` C3 frontend → **Done**. `TS-93` spec (curvas con las series de `TS-91`) | HU-22 spec frontend + rojo + Green | `TS-35`..`TS-37`: casillas `.s4` y `.s5` |

### Semana 2 (7 - 11 dic): ampliación, gates y entrega

| Día | Carril A | Carril B | Carril C |
| --- | --- | --- | --- |
| Lun 7 | **Corte.** `TS-93` rojo + Green (componente de curvas y reproductor A/B) | HU-22 C3 → Done. HU-23 spec backend + rojo + Green | `TS-73` UI versiones |
| Mar 8 | `TS-93` Green (decisión desde el A/B) + C3. `TS-95` spec + rojo backend | HU-23 frontend: spec + rojo + Green | `TS-74` UI comentarios |
| Mié 9 | `TS-95` Green backend y frontend + C3. `TS-94` si sigue dentro | HU-23 C3 → Done | `TS-75`, `TS-76` UI artista y sesiones |
| Jue 10 | Regresión en staging de punta a punta | — | **Gate R2:** ensayo integral HU-20..HU-23 en staging (`ts-26`). Cierre de `TS-35`..`TS-37` |
| Vie 11 | — | — | **Gate R3:** merge `develop` → `main`, verificación en producción, `TS-39` (documentación final y acta de aceptación con Millenium Sound). Handoff de cierre |

El 12-14 de diciembre queda como margen hasta el cierre de Jira; no se planifica trabajo nuevo en él.

## Fronteras de alcance

- **`TS-99`:** solo las filas de `comments` en D8.1 «✅ con acceso vigente desde HU-21». Sin reabrir HU-17..HU-19.
- **`TS-92`:** ERD §3.9 y D8.1 (`TS-87`). En S6 el artista decide desde el historial; la decisión desde el A/B llega con `TS-93`.
- **HU-22/HU-23:** ERD §3.8. Se levanta el veto de `studio_sessions` solo para `TS-33` y `TS-34`.
- **`TS-102` (asistencia del artista):** entra el 2026-12-09 por decisión del equipo, fuera del compromiso de 38 SP y sin desplazar los gates R2 y R3. Enmienda el ERD §3.8 y D8.1 (`docs/specs/backend/TS-102.md`).
- **`TS-103` (pasada de responsive y calendario en el teléfono):** entra el 2026-12-11 por decisión del equipo, fuera del compromiso de 38 SP. Su alcance pasa de solo el calendario a toda la app. Solo frontend, sin cambios de API ni migraciones ([`docs/specs/frontend/TS-103.md`](../../specs/frontend/TS-103.md)). Aporta la evidencia de responsive de RNF-07 para `TS-37`.
- **`TS-93`..`TS-95`:** según [`ampliacion-alcance-2026-11.md`](../ampliacion-alcance-2026-11.md) y los marcos aprobados en `TS-88`.
- **Infraestructura:** el agente no toca Railway, Vercel, Auth0, S3 ni Resend (`CLAUDE.md` §0.6). `TS-38`, `TS-98` y el merge a `main` son del equipo.
- **Siguen fuera:** resumen con IA, varios productores, aislamiento por productor, `TS-81`, `TS-82`. ADR 8.5 y 11.5 siguen ABIERTOS; se documentan como limitación en `TS-37`/`TS-39`.

## Riesgos

| Riesgo | Señal | Respuesta |
| --- | --- | --- |
| La velocidad no da para 38 SP | `TS-92` sin Done el 7 dic | Sale `TS-94`; si `TS-93` no está en Green el 9, sale `TS-95`. |
| Producción llega tarde | PR #73 sin merge el 1 dic | El equipo lo escala; sin producción no hay gate R3. |
| Varias ramas tocan `VersionPlayer` | `TS-99`, `TS-93` y `TS-73` a la vez | Integrar en ese orden; no trabajar en paralelo sobre el mismo archivo. |
| El gate R2 se movió del 7 al 10 dic | — | Aceptado y llevado al roadmap (hito «Cierre R2»); el ensayo integral cubre R2 y R3 en dos días seguidos. |
| La tesis no tiene ticket abierto | TS-46..TS-48 en `Listo` | El equipo confirma si hay que reabrirlas para el cierre. |

## Sincronización con Jira ejecutada

- [x] 2026-11-30: creada `TS-99` (HU-21 parte B) en `TS Sprint 6`; comentario en `TS-32`.
- [x] 2026-11-30: `TS-92`, `TS-73`, `TS-74`, `TS-35`, `TS-36` y `TS-37` movidas a `TS Sprint 6`; comentario en `TS-92`.
- [x] 2026-11-30: `TS Sprint 5` (id 73) cerrado con 25/28 SP.
- [x] 2026-11-30: `TS Sprint 6` (id 74) iniciado, con el objetivo actualizado (38 SP y regla de corte).
- [x] 2026-11-30: creada `TS-100` (Sprint Planning S6) con la checklist de esta planificación.
- [x] 2026-12-11: `TS-103` con el alcance nuevo (descripción, criterios y checklist), movida a `TS Sprint 6` y a «En curso».
- [ ] Responsables por historia (equipo).
