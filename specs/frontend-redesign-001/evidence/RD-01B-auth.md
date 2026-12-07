# RD-01B — Evidencia de bienvenida y acceso de personal

- **Task:** RD-01B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/terminal-auth.css`, importado después del shell.
- Bienvenida editorial: titular Archivo de gran escala, contenido alineado a la izquierda y panel de reloj oscuro con línea de señal.
- CTA «Empezar» en señal, rectangular y sin mayúsculas forzadas.
- Acceso de personal en tarjeta de superficie, formulario legible, foco tokenizado y botón principal en señal.
- Enlaces de acceso de personal en formato de fila/panel, no pills decorativas.

## Evidencia

- [rd01-welcome-1024x768.png](RD-01B/rd01-welcome-1024x768.png)
- [rd01-welcome-1280x800.png](RD-01B/rd01-welcome-1280x800.png)
- [rd01-access-1024x768.png](RD-01B/rd01-access-1024x768.png)
- [rd01-access-1280x800.png](RD-01B/rd01-access-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd01-terminal-auth.visual.spec.ts` → 4/4.
- axe sobre bienvenida y acceso → 0 violaciones.
- Sin overflow global a 1024/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- Los estados de sesión activa se conservan con el markup existente.
- El contenido interior del POS se rediseña en RD-02A/RD-02B.
