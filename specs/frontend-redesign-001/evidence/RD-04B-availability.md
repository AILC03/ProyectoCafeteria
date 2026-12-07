# RD-04B — Evidencia de disponibilidad

- **Task:** RD-04B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/availability.css`.
- Disponibilidad como lista operable: grupos desplegables, filas, precio mono y estado visible.
- Botones «Agotar/Habilitar» con nombres accesibles y estados deshabilitados.
- Toolbar y cabecera alineadas al sistema; sin formularios administrativos.

## Evidencia

- [rd04-availability-1280x800.png](RD-04B/rd04-availability-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd04-availability.visual.spec.ts` → 1/1.
- axe sobre `.terminal-availability` → 0 violaciones.
- Catálogo sintético con productos disponibles/agotados y grupo de opciones.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añade CRUD ni simulación local.
- Los cambios siguen aplicándose sólo tras la respuesta verificada de la API.
