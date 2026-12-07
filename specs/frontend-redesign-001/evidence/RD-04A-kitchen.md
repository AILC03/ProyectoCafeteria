# RD-04A — Evidencia del tablero de cocina

- **Task:** RD-04A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/kitchen.css`.
- Cocina como tablero *pass* oscuro: tickets de papel, tiempo mono, conteo en miel y acción LISTO en verde.
- Vistas «En preparación / Pedidos anteriores» con selección visible.
- Historial de cocina comparte la superficie de ticket.
- Actualización manual y estados de error/vacío conservados.

## Evidencia

- [rd04-kitchen-1280x800.png](RD-04A/rd04-kitchen-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd04-kitchen.visual.spec.ts` → 1/1.
- axe sobre `.terminal-kitchen` → 0 violaciones.
- Datos sintéticos de cola y detalle.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añade polling ni CRUD administrativo.
- La captura es a 1280×800; el reflow móvil se revisará en la validación transversal.
