# RD-03B — Evidencia de cobro y ticket

- **Task:** RD-03B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/payment.css`.
- Total a cobrar como héroe real, en papel de ticket y mono.
- Formulario de efectivo con foco, importe tabular y acción en señal.
- Ticket térmico en papel cálido, mono, total destacado, QR y botón de impresión.
- Confirmación de venta con resumen de total/cambio.
- Copy «Total a cobrar» en sentence case.

## Evidencia

- [rd03-payment-1280x800.png](RD-03B/rd03-payment-1280x800.png)
- [rd03-ticket-1280x800.png](RD-03B/rd03-ticket-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd03-payment.visual.spec.ts` → 1/1.
- axe sobre `.terminal-payment` → 0 violaciones.
- Flujo de escaneo, cobro, confirmación y ticket con datos sintéticos.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añaden métodos de pago, QR nuevos ni cobros simulados.
- La impresión física no se valida; la vista de ticket conserva el estilo de impresión existente.
