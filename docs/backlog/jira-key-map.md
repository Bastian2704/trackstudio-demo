# Mapa vigente de claves Jira

**Fuente de verdad:** Jira de MediHealth, proyecto `TS`, board 3.  
**Última verificación:** 2026-11-03.

**Planificación sincronizada 2026-10-02:** el roadmap activo termina en S6. `TS Sprint 2` (id 37) contiene TS-16..TS-20, TS-41, TS-46 y TS-49 (el 2026-10-13 TS-21 sustituye a TS-20, que vuelve al backlog con `target-s3`; también están TS-53 y TS-62); TS-35..TS-39 tienen objetivo S6 y TS-35..TS-37 conservan seguimiento incremental S2-S5.

**Sprint 3 creado el 2026-10-15:** `TS Sprint 3` (id 38, futuro, 2026-10-19 a 2026-10-30) con TS-20, TS-22, TS-23, TS-24 (13 SP) y TS-42. Enlaces: TS-42 bloquea TS-24 y TS-24 bloquea TS-23. TS-46, TS-53 y TS-35..TS-37 pasan del S2 al S3 al cerrar `TS Sprint 2` (2026-10-15).

**Sprint 4 planificado el 2026-11-03:** `TS Sprint 3` cerrado el 2026-11-03. `TS Sprint 4` (id 72, activo, 2026-11-02 a 2026-11-16) con TS-25, TS-26, TS-27 (13 SP), TS-71, TS-72, TS-45 y, por arrastre, TS-35..TS-37 y TS-46. Enlaces sin cambios: TS-24 bloquea TS-25 y TS-27; ambas bloquean TS-26.

Este mapa evita confundir los IDs locales del backlog y las claves del tablero anterior con las claves actuales. Jira manda; si una fila difiere del tablero, se corrige aquí después de corregir Jira.

## Baseline importada

| Alcance           | ID local                           | Jira actual       |
| ----------------- | ---------------------------------- | ----------------- |
| Épicas            | `ts-epic-infra` … `ts-epic-thesis` | `TS-1` … `TS-11`  |
| HU-01 … HU-28     | `ts-01` … `ts-28`                  | `TS-12` … `TS-39` |
| Tasks del backlog | `ts-29` … `ts-38`                  | `TS-40` … `TS-49` |

La correspondencia dentro de cada rango es consecutiva: HU-01 = `TS-12`, HU-02 = `TS-13`, HU-03 = `TS-14`, HU-04 = `TS-15`; ts-29 = `TS-40` y ts-38 = `TS-49`.

## Trabajo creado después de la importación

| Jira    | Tipo                         | Alcance                                                                          | Estado verificado                    |
| ------- | ---------------------------- | -------------------------------------------------------------------------------- | ------------------------------------ |
| `TS-50` | Subtask de `TS-42`           | Preparar cuenta AWS; no provisiona bucket/IAM de la aplicación                   | Listo                                |
| `TS-51` | Task de `TS-2`               | Manejador centralizado D3.1 y correlación con Sentry; trazabilidad retrospectiva | Listo                                |
| `TS-52` | Task relacionada con `TS-44` | Health check, runbook y uptime en staging                                        | Listo                                |
| `TS-53` | Task relacionada con `TS-46` | Evidencia SCRUM del Sprint 1 en la tesis                                         | En curso; Sprint 1 y Sprint 2        |
| `TS-54` | Task relacionada con `TS-49` | Modelo mínimo `users`/`artists` y decisión sobre `production_access`             | Listo (2026-10-02)                   |
| `TS-55` | Task                         | Actualizar dependencias backend con avisos de seguridad (laravel/framework, league/commonmark) | Por hacer; sin sprint |
| `TS-56` | Task                         | Content Security Policy estricta en el frontend (D5.1)                           | Por hacer; sin sprint                |
| `TS-57` | Task                         | Cubrir con test el replace del retorno de Auth0 (mutación C3 superviviente)      | Por hacer; sin sprint                |
| `TS-58` | Task                         | Mover `Auth0ProviderRouter` de `main.tsx` a su propio archivo                    | Por hacer; sin sprint                |
| `TS-59` | Task                         | Carrera entre la consulta de `/me` y el interceptor de `Authorization`           | Por hacer; sin sprint                |
| `TS-60` | Task de `TS-1`               | Replanificar el roadmap a seis sprints sin reducir alcance                       | Listo; `TS Sprint 1`                 |
| `TS-62` | Task                         | Reunión con el docente guía                                                      | Por hacer; `TS Sprint 2`             |
| `TS-63` | Task de `TS-1`, bloquea `TS-44` | DNS de producción (`@`, `www`, `api`); sale de dividir `TS-41`                | Verificado 2026-12-30; monitores en `TS-98` |
| `TS-67` | Epic (`ts-epic-ui`)          | Fidelidad visual con Figma                                                       | Por hacer (2026-10-15)               |
| `TS-68`..`TS-76` | Tasks de `TS-67` (`ts-39`..`ts-47`) | Base y shell, luego un módulo por Task; mapa consecutivo (ts-39 = TS-68 … ts-47 = TS-76) | TS-68..TS-70 en `TS Sprint 3`; el resto, `target-s4`..`s6` |
| `TS-80` | Story de `TS-2` (candidata)  | Mi perfil: ver mis datos (productor y artista); sustituye la pantalla técnica de `/me` | Por hacer; sin sprint, no Ready (2026-10-28) |
| `TS-81` | Story de `TS-4` (candidata)  | Reorganizar artistas y producciones: listado de producciones con filtros por artista y tipo | Por hacer; sin sprint, no Ready, post-S6 (2026-11-02) |
| `TS-82` | Story de `TS-7` (candidata)  | Notificaciones en la aplicación y por correo de comentarios y solicitudes de sesión | Por hacer; veto levantado (2026-12-11), sin sprint; falta AC, spec y slice del ERD |
| `TS-84` | Task de `TS-1`               | Sprint Planning S4                                                               | Listo; `TS Sprint 4` (2026-11-03) |
| `TS-85` | Story de `TS-4` (alcance nuevo) | Dashboard parcial del productor con los datos existentes (`/dashboard`)       | Listo; `TS Sprint 4`, 3 SP (2026-11-12) |
| `TS-86` | Task de `TS-1`               | Sprint Planning S5                                                               | Por hacer; `TS Sprint 5` (2026-11-16) |
| `TS-87` | Task de `TS-1` (ampliación)  | ERD y ADR de la ampliación de alcance                                            | Por hacer; `TS Sprint 5` (2026-11-16) |
| `TS-88` | Task de `TS-67` (ampliación) | Diseño en Figma de la ampliación: revisión, A/B, chequeo y dashboard             | Por hacer; `TS Sprint 5` (2026-11-16) |
| `TS-89` | Task de `TS-1` (ampliación)  | Segunda cuenta de productor en Auth0 (staging)                                   | Descartada (2026-11-23, decisión del equipo); fuera de sprint |
| `TS-90` | Story de `TS-6` (ampliación) | Motivo de la versión: qué cambió y por qué                                      | Por hacer; `TS Sprint 5`, 2 SP (2026-11-16) |
| `TS-91` | Story de `TS-6` (ampliación) | Análisis técnico de la versión al subir                                          | Por hacer; `TS Sprint 5`, 5 SP (2026-11-16) |
| `TS-92` | Story de `TS-6` (ampliación) | Flujo de revisión y aprobación de versiones                                      | Por hacer; `TS Sprint 5`, 3 SP (2026-11-16) |
| `TS-93` | Story de `TS-6` (ampliación) | Comparación A/B de versiones con curvas y decisión                               | Por hacer; `TS Sprint 6`, 8 SP (2026-11-16) |
| `TS-94` | Story de `TS-6` (ampliación) | Correos del flujo de revisión                                                    | Por hacer; `TS Sprint 6`, 3 SP (2026-11-16) |
| `TS-95` | Story de `TS-4` (ampliación) | Dashboard del proceso: entregas, atrasos y rondas de revisión                    | Por hacer; `TS Sprint 6`, 5 SP (2026-11-16) |
| `TS-96` | Story de `TS-2` (ampliación) | Varios productores: autoría visible en artistas y versiones                      | Descartada (2026-11-23, decisión del equipo); fuera de sprint |
| `TS-98` | Task de `TS-1`, bloqueada por `TS-38`, relacionada con `TS-44` | Monitores de UptimeRobot de producción (sale del criterio 3 de `TS-44`, D9.5) | Por hacer, `TS Sprint 6` (2026-11-25) |
| `TS-101` | Task de `TS-4` | Evaluar ampliaciones del dashboard del proceso | Listo (2026-12-14); entregable: `ts101-dashboard-diseno.md` |
| `TS-105` | Story de `TS-4` (dashboard nuevo), bloquea `TS-106`..`TS-109` | Dashboard nuevo: KPIs del periodo, resumen y detalle de cada indicador | Por hacer; fuera de sprint (2026-12-14) |
| `TS-106` | Story de `TS-4` (dashboard nuevo) | Dashboard: entregas y proyección de cada producción | Por hacer; fuera de sprint (2026-12-14) |
| `TS-107` | Story de `TS-4` (dashboard nuevo) | Dashboard: para hoy y sesiones | Por hacer; fuera de sprint (2026-12-14) |
| `TS-108` | Story de `TS-4` (dashboard nuevo) | Dashboard: revisiones y calidad del audio | Por hacer; fuera de sprint (2026-12-14) |
| `TS-109` | Story de `TS-4` (dashboard nuevo) | Dashboard: qué produces y estado del estudio | Por hacer; fuera de sprint (2026-12-14) |

## Claves históricas

Las referencias `TS-27`, `TS-28` y `TS-29` en commits, ramas y handoffs v1-v3 pertenecen al tablero anterior y significaban, respectivamente, manejador de errores, JWT y `/me`. En el Jira actual esas claves son HU-16, HU-17 y HU-18. No se reescribe el historial Git ni los handoffs históricos; las specs activas usan `TS-51` y `TS-14`.
