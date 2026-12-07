# RD-06A — Evidencia del shell y acceso de cliente

- **Task:** RD-06A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/client/client.css`, importado al final del layout cliente.
- Cabecera verde de barra con logo en superficie blanca, navegación y carrito en señal.
- Menú lateral con sección activa marcada por señal.
- Acceso de cliente con hero verde, tarjetas de superficie, PIN mono y acciones claras.
- Se conservan login, invitado, sesión activa, recuperación y cambio de actor.

## Evidencia

- [rd06-client-auth-390x844.png](RD-06A/rd06-client-auth-390x844.png)
- [rd06-client-auth-1280x800.png](RD-06A/rd06-client-auth-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd06-client-auth.visual.spec.ts` → 2/2.
- axe sobre `.client-layout` → 0 violaciones.
- Sin overflow horizontal a 390/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- El menú, carrito y cuenta se rediseñan en RD-07A/07B/08A.
- No se cambian flujos de autenticación ni invitado.
