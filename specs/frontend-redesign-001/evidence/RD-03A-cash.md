# RD-03A — Evidencia de caja del turno

- **Task:** RD-03A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/cash.css`, importado antes de `pos.css`.
- Caja como libro de turno: métricas en mono, separadores, esperado destacado y cierre en superficie de ticket.
- Acción de cierre en peligro; apertura en señal.
- Estados de caja cerrada, abierta, ajena, error, éxito e incertidumbre conservan su copy y lógica.
- Caja administrativa con cabecera y ayuda alineadas al sistema.

## Evidencia

- [rd03-cash-close-1280x800.png](RD-03A/rd03-cash-close-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd03-cash.visual.spec.ts` → 1/1.
- axe sobre `.pos-cash-card` → 0 violaciones.
- Flujo de cierre abierto con caja sintética verificable.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añaden aperturas automáticas, métricas demo ni exportaciones.
- La captura usa el panel de caja dentro del POS; la vista administrativa comparte el mismo componente.
