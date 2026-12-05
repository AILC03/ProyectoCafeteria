# RD-01A — Evidencia del shell de terminal

- **Task:** RD-01A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/terminal-shell.css`, importado al final del shell para prevalecer sobre los estilos heredados.
- Barra superior en tinta (`--ink`) con marca, punto de señal, navegación por subrayado y sesión.
- Navegación con `aria-current` y foco visible; scroll horizontal interno en anchos pequeños.
- `main` de terminal sobre `--canvas`.

## Evidencia

- [shell-1024x768.png](RD-01A/shell-1024x768.png)
- [shell-1280x800.png](RD-01A/shell-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd01-terminal-shell.visual.spec.ts` → 2/2.
- axe sobre `.pos-top-nav` → 0 violaciones.
- Sin overflow global a 1024/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- El contenido del POS, las tarjetas superiores y la comanda aún pertenecen a RD-02A/RD-02B.
- La bienvenida y el acceso se rediseñan en RD-01B.
