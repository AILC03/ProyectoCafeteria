# RD-05B — Evidencia de catálogo y módulos administrativos

- **Task:** RD-05B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/admin-modules.css`.
- Catálogo administrativo como filas operativas: nombre, ID, imagen/estado, precio y acciones.
- Formularios administrativos con campos, foco, checkbox y acción principal en señal.
- Paginación, alerts, estados de producto/personal y diálogos de opciones alineados al sistema.
- Se conservan los flujos de alta, edición, baja, configuración y bloqueo incierto.

## Evidencia

- [rd05-admin-catalog-1280x800.png](RD-05B/rd05-admin-catalog-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd05-admin-catalog.visual.spec.ts` → 1/1.
- axe sobre `.terminal-admin` → 0 violaciones.
- Datos sintéticos de productos y categorías.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- La captura cubre Catálogo; Categorías, Grupos y Personal comparten las mismas primitivas y se validarán en la revisión visual del bloque.
- No se modifican contratos, roles, validaciones ni reglas de baja.
