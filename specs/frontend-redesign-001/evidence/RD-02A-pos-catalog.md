# RD-02A — Evidencia del catálogo y la franja de estado del POS

- **Task:** RD-02A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/pos.css`, importado al final del shell de terminal.
- Cabecera del POS sin tarjeta blanca; título y ayuda sobre canvas.
- Franja de estado en una sola superficie: cliente y QR en la primera fila; caja debajo, con fondo de ticket.
- Catálogo como lista de trabajo: filas, precio mono, acción de agregar, sin placeholder dominante.
- Categorías con subrayado de señal; búsqueda y contador compactos.
- Estados de error y caja cerrada visibles sin sustituir la tarea principal.

## Evidencia

- [rd02-pos-1024x768.png](RD-02A/rd02-pos-1024x768.png)
- [rd02-pos-1280x800.png](RD-02A/rd02-pos-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd02-pos-catalog.visual.spec.ts` → 2/2.
- axe sobre `.terminal-pos` → 0 violaciones.
- Sin overflow global a 1024/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- La comanda y la personalización se rediseñan en RD-02B.
- Los diálogos de cliente/QR conservan su presentación hasta la task correspondiente.
