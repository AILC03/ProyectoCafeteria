# RD-08A — Evidencia de cuenta, pedidos y favoritos

- **Task:** RD-08A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/client/client-account.css`.
- Cuenta, pedidos y favoritos como páginas de superficie con tarjetas de ticket, filas y acciones claras.
- Totales, folios e importes en mono; estados de pago con chip.
- Formularios y campos alineados al sistema; enlaces y botones secundarios distinguibles.

## Evidencia

- [rd08-client-orders-390x844.png](RD-08A/rd08-client-orders-390x844.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd08-client-orders.visual.spec.ts` → 1/1.
- axe sobre `.client-layout` → 0 violaciones.
- Datos sintéticos de orden y detalle.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se cambia la paginación por cursor ni la repetición de pedido.
- La captura cubre Pedidos; Cuenta y Favoritos comparten las mismas primitivas.
