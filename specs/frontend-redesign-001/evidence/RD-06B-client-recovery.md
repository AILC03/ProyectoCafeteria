# RD-06B — Evidencia de recuperación y verificación de cliente

- **Task:** RD-06B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Recuperación de NIP usa la superficie de cliente: tarjeta centrada, tipografía del sistema y acción principal en señal.
- Enlaces de navegación vuelven a ser enlaces de texto, no botones primarios.
- Cuenta de recuperación en bloque canvas con datos mono.
- Verificación de correo hereda la misma tarjeta y estados.

## Evidencia

- [rd06-client-recovery-390x844.png](RD-06B/rd06-client-recovery-390x844.png)
- [rd06-client-recovery-1280x800.png](RD-06B/rd06-client-recovery-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd06-client-recovery.visual.spec.ts` → 2/2.
- axe sobre `.client-layout` → 0 violaciones.
- Sin overflow horizontal a 390/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se cambian tokens, correos ni flujos de seguridad.
- La verificación de correo redirige al acceso; su estado se prueba en el flujo existente.
