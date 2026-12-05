# RD-05C — Evidencia de operaciones administrativas

- **Task:** RD-05C.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/terminal/admin-operations.css`.
- Pedidos, clientes, ventas y caja comparten paneles, filtros, tablas y métricas.
- Se corrigió el contraste de la paginación reutilizada de Cocina dentro de administración.
- Tablas con scroll interno, importes mono, detalles en superficie de ticket y acciones claras.
- Gráficas administrativas heredan superficie, borde y tipografía del sistema.

## Evidencia

- [rd05-admin-orders-1280x800.png](RD-05C/rd05-admin-orders-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd05-admin-orders.visual.spec.ts` → 1/1.
- axe sobre `.terminal-admin` → 0 violaciones tras corregir contraste de paginación.
- Datos sintéticos de pedidos.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- La captura cubre Pedidos; Clientes, Ventas, Analítica, Caja y Configuración comparten las primitivas y se revisarán en la validación visual del bloque.
- No se añaden endpoints, métricas ni cambios de permisos.
