# RD-03C — Evidencia de historial y reimpresión

- **Task:** RD-03C.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/history-redesign.css`.
- Filtros en superficie, métricas como libro de ventas, tabla operativa y acciones nombradas.
- Importes y folios en mono; paginación con estados deshabilitados distinguibles.
- Ticket reimpreso dentro del sistema de ticket cálido; foco al heading conservado.

## Evidencia

- [rd03-history-1280x800.png](RD-03C/rd03-history-1280x800.png)
- [rd03-history-ticket-1280x800.png](RD-03C/rd03-history-ticket-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd03-history.visual.spec.ts` → 1/1.
- axe sobre `.terminal-history` → 0 violaciones.
- Datos sintéticos de ventas, resumen y ticket.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añade búsqueda local, cobro ni QR nuevo.
- La reimpresión sigue siendo una lectura GET del ticket autorizado.
