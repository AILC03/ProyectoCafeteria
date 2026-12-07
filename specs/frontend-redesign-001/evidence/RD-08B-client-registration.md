# RD-08B — Evidencia de registro por ticket

- **Task:** RD-08B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/client/client-registration.css`.
- Formulario de registro en tarjeta de superficie, campos, foco y acción en señal.
- Aviso de acceso denegado y estados de sesión conservados.
- Sin cambios en validación, token en memoria ni login posterior.

## Evidencia

- [rd08-client-registration-390x844.png](RD-08B/rd08-client-registration-390x844.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd08-client-registration.visual.spec.ts` → 1/1.
- axe sobre `.client-layout` → 0 violaciones.
- Token sintético validado por mock; no se persiste en storage.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añade registro abierto, correo ni recuperación.
- La captura es a 390×844; el formulario comparte reglas responsive del cliente.
