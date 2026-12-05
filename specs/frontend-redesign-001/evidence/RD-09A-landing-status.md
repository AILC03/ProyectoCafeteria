# RD-09A — Evidencia de landing, estados y diálogos

- **Task:** RD-09A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/status-redesign.css`.
- Landing con titular Archivo, dos accesos diferenciados por barra de color y acciones claras.
- 404, denegación y sesión restringida en tarjeta de superficie.
- Diálogo de cambio de actor alineado con el sistema; foco y Escape conservados.

## Evidencia

- [rd09-landing-390x844.png](RD-09A/rd09-landing-390x844.png)
- [rd09-landing-1280x800.png](RD-09A/rd09-landing-1280x800.png)
- [rd09-status-390x844.png](RD-09A/rd09-status-390x844.png)
- [rd09-status-1280x800.png](RD-09A/rd09-status-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd09-landing-status.visual.spec.ts` → 2/2.
- axe en landing y 404 → 0 violaciones.
- Sin overflow horizontal a 390/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se cambian router, guards, destinos ni lógica de sesión.
- La captura de estados cubre 404; denegación y sesión restringida comparten `.status-card`.
