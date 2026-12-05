# RD-05A — Evidencia del shell administrativo y dashboard

- **Task:** RD-05A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/admin.css`.
- Rail lateral en tinta con sección activa marcada por señal; sin duplicar la barra superior.
- Encabezado administrativo con foco programático sin outline visual innecesario.
- Dashboard en superficie, filtros de periodo, métricas como libro y mezcla por importe.
- Selector de secciones administrativas con estado activo.

## Evidencia

- [rd05-admin-1280x800.png](RD-05A/rd05-admin-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd05-admin-shell.visual.spec.ts` → 1/1.
- axe sobre `.terminal-admin` → 0 violaciones.
- Datos sintéticos de resumen, series, ranking y categorías.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- Los módulos CRUD y analítica conservan su presentación hasta RD-05B/05C.
- No se modifican rutas, permisos ni consultas.
