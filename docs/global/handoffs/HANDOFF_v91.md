# Handoff v91 — Track Studio

**Fecha:** 2026-12-21 · **Sprint:** 7 · **Capa(s):** backend / frontend / global
**Foco de la sesión:** `TS-106`: Green y review del backend, `DemoSeeder` y estilo de los KPIs según Figma

## 1. Resumen ejecutivo

El backend de `TS-106` está implementado y revisado con C3. Hay datos de demostración con historia, y las tarjetas, el selector y la franja del resumen siguen al Figma. **La sección «Entregas» aún no existe en el frontend**: sigue `ts-dash2.06`. Backend: 1435 tests, 1432 en verde y 3 omitidos. Frontend: 975 en verde.

## 2. Qué se hizo

- **`ts-dash2.04` (Green):** `DeliveryForecast`, `Deliveries`, dos enums, `firstVerifiedOn`, `GET /api/v1/dashboard/deliveries` y `summary.urgent` con `state` y `estimated_finish`. Lo escribió el agente a petición del equipo.
- **`ts-dash2.05` (review con C3):** 57 mutaciones. 53 murieron a la primera; las otras 4 eran huecos de los tests, ya cubiertos (spec backend §6). Sin cambios en el código.
- **`DemoSeeder`** (spec backend §3.7): siete producciones en curso y ocho entregadas. 7 tests y 7 mutaciones, todas muertas.
- **Estilo** (spec frontend `TS-105`, dos enmiendas del 2026-12-21): degradado de las tarjetas, selector, franja del resumen, «vs. …» en gris y tendencia recta. Capturas a 390, 768 y 1280 px.

## 3. Decisiones tomadas en esta sesión

- **El estilo de `TS-105` se corrige en la rama de `TS-106`** (equipo).
- **La tendencia va en tramos rectos:** la curva sugería valores intermedios que no existen.
- **El seeder se ejecuta a propósito**, con `db:seed --class=DemoSeeder`. No cuelga de `DatabaseSeeder` y no usa Faker, que puede faltar en staging.

## 4. Trampas y hallazgos (lo que costó tiempo)

- **`vendor/` por detrás del lock:** tras `TS-55`, `DependencyAdvisoriesTest` falla en local hasta hacer `sail composer install`.
- **Mutaciones sin tocar el árbol:** se copia `backend/` a `/tmp` dentro del contenedor, con una base de datos por copia y `force="true"` en `phpunit.xml`. Con 4 copias, 57 mutaciones tardan minuto y medio.
- **Suite más rápida:** `sail artisan test tests/Feature --parallel --processes=4` baja a menos de un minuto. `--drop-databases` no borró las bases `testing_test_N`: hay que quitarlas a mano.
- **Ids derivados del nombre en un fixture** tapan los desempates: un criterio esconde al otro.
- **Un test con varios casos juntos** puede probar solo el primero: «no nombra a ninguna» va ahora de uno en uno.
- **Capturas:** la rejilla de KPIs pasa a cuatro columnas en `xl`; por debajo de 1280 px salen dos filas.

## 5. Drift detectado

- El drift de los KPIs vacíos en staging (v90) queda resuelto en código. Falta ejecutar el seeder allí y comprobar antes su `APP_ENV`: con `production` se niega a correr.
- Siguen pendientes los demás de `HANDOFF_v81-v90_consolidado.md` §5.
- En Jira, `ts-dash2.04` y `ts-dash2.05` están sin marcar.

## 6. Bloqueos y pendientes

- **El PR no se fusiona hasta tener el frontend:** el resumen escribe siempre «venció el…», y `urgent` ya puede traer una producción que todavía no vence.
- Las versiones del `DemoSeeder` no tienen audio en S3 y no se reproducen. No hay comando para quitar esos datos.

## 7. Próximos pasos

1. **Agente:** `ts-dash2.06`, spec frontend de «Entregas» sobre los marcos 44-50, con la tabla responsive y el texto del resumen para «No llega».
2. **Agente:** `ts-dash2.07`, tests en rojo.
3. `ts-dash2.08` (Green), `.09` (review) y `.10` (PR a `develop` y staging).

## 8. Cómo retomar el entorno (si cambió)

```bash
(cd backend && ./vendor/bin/sail up -d && ./vendor/bin/sail composer install)
(cd backend && ./vendor/bin/sail artisan db:seed --class=DemoSeeder)
```
