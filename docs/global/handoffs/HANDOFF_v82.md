# Handoff v82 — Track Studio

**Fecha:** 2026-12-14 · **Sprint:** fuera de sprint (el S6 cerró el 2026-12-11) · **Capa(s):** Jira y docs
**Foco de la sesión:** dar de alta en Jira las historias del diseño de `TS-101`, cerrar `TS-101` y levantar el veto del dashboard nuevo.

> **Rama:** `feature/TS-105-dashboard-kpis`, **apilada sobre `feature/TS-101-dashboard-indicadores`** (PR abierto hacia `develop`, en revisión del equipo). Ver §4.1 antes de abrir el PR de `TS-105`.

## 1. Resumen ejecutivo

El diseño de `TS-101` ya tiene sus historias en Jira: `TS-105`..`TS-109` bajo `TS-4`, y `TS-101` está en «Listo» con el diseño como entregable. La nota de alcance está en `CLAUDE.md` §5 y en `roadmap.md`, dentro del PR de `TS-101`. **Lo siguiente:** los marcos de Figma de `TS-105` (escritorio 1280 y móvil 390) en la página de `TS-88`, a partir del boceto v6.

## 2. Qué se hizo

| Paso | Resultado |
| --- | --- |
| Alta de historias (decisión del equipo: 5 Stories bajo `TS-4`, no subtareas de `TS-101`) | `TS-105` base del módulo, KPIs, resumen, modal ⓘ y pie · `TS-106` entregas y proyección · `TS-107` para hoy y sesiones · `TS-108` revisiones y calidad del audio · `TS-109` qué produces y estudio. Cada una con historia, alcance, AC, referencias al diseño y checklist `ts-dashN.01..10` (Figma → spec → rojo → verde → C3, backend y frontend → PR). Etiquetas `ampliacion-alcance` y `capa-ambas`, sin sprint ni SP |
| Enlaces | `TS-105` bloquea a `TS-106`..`TS-109`; las cinco «relates to» `TS-101` |
| `TS-101` | «Listo», con comentario que apunta al diseño y a las cinco historias |
| Alcance | Nota en `CLAUDE.md` §5 (2026-12-14) y decisión en `roadmap.md` |
| Docs | `jira-key-map.md` con `TS-101` y `TS-105`..`TS-109`; `ts101-dashboard-diseno.md` marcado como aprobado y §11.1 hecho |
| PR | `feature/TS-101-dashboard-indicadores` → `develop`, abierto por el equipo y en revisión |

## 3. Decisiones tomadas en esta sesión

1. **Del equipo:** el diseño se entrega en 5 Stories bajo `TS-4` (como `TS-85` y `TS-95`), y `TS-101` se cierra en vez de quedar como contenedor.
2. **Del equipo:** se avanza sin esperar el merge de `TS-101`. Los marcos de Figma no necesitan rama, y la rama de `TS-105` se apila sobre la de `TS-101`.

## 4. Trampas y hallazgos

1. **Rama apilada y squash:** los PR de este repo se fusionan con squash, así que `develop` no tendrá los commits de `TS-101` uno por uno.

### 4.1 Al fusionarse el PR de `TS-101`, antes de abrir el de `TS-105`

```bash
git fetch origin
git rebase --onto origin/develop feature/TS-101-dashboard-indicadores feature/TS-105-dashboard-kpis
```

El PR de `TS-105` va contra `develop`. Si la review cambia algo en `TS-101`, se corrige en su rama y el rebase sigue sirviendo.

## 5. Drift detectado

- `jira-key-map.md` arrastra desfase anterior: faltan `TS-99`, `TS-100`, `TS-102`..`TS-104`, y `TS-90`..`TS-95` siguen con su estado de noviembre. Este cambio no lo corrigió para no salirse de la tarea.
- El «Próximos pasos» del v81 aún daba el alta en Jira como pendiente. Este handoff lo sustituye.
- Heredado de v79: la checklist de Jira de `TS-82` sin marcar.

## 6. Bloqueos y pendientes

- **Bloquea la spec frontend de `TS-105`:** sus marcos de Figma aprobados por el equipo (checklist `ts-dash1.01`).
- **Para escribir specs con la nota de §5 en `develop`:** el merge del PR de `TS-101`. Mientras tanto vale la rama apilada.
- Siguen ABIERTOS en el ADR el 8.5 (rate limiting) y el 11.5 (medición de RNF). No bloquean.

## 7. Próximos pasos

1. **Agente:** marcos de Figma de `TS-105` en la página de `TS-88`, a partir del boceto v6 (`.superpowers/brainstorm/71867-1797264551/content/completo-v6.html`, fuera de git). Escritorio 1280 y móvil 390: los KPIs con su tendencia, el resumen, el modal ⓘ, el selector de periodo, el pie y la convivencia con las tarjetas de `TS-85` y la tabla de `TS-95` al final. Cargar antes el skill `figma-use`. **Equipo:** aprobar.
2. **Equipo:** fusionar el PR de `TS-101` y hacer el rebase de §4.1.
3. **Agente:** plan de `TS-105` (skill `writing-plans`), spec backend (con la enmienda de `TS-95` por los KPIs que cuentan hechos) y frontend (tabla responsive 390/768/1280), y tests en rojo. **Equipo:** Green. **Agente:** C3 y review.

## 8. Cómo retomar el entorno

Sin cambios respecto al v81 §8.
