# RD-07B — Evidencia de personalización y carrito

- **Task:** RD-07B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/client/client-cart.css`.
- Personalización como panel inferior en móvil y modal en escritorio; cabecera verde, opciones en canvas y selección en barra.
- Carrito con drawer lateral, líneas, cantidades, totales mono, pago y confirmación.
- Confirmación de pedido y QR conservan copy y estados existentes.
- Acciones primarias en señal y secundarias en tinta/superficie.

## Evidencia

- [rd07-client-customization-390x844.png](RD-07B/rd07-client-customization-390x844.png)
- [rd07-client-cart-390x844.png](RD-07B/rd07-client-cart-390x844.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd07-client-cart.visual.spec.ts` → 1/1.
- axe sobre `.client-cart-drawer` → 0 violaciones.
- Flujo de personalización, añadir al carrito y abrir drawer ejercitado.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- No se añade checkout, cobro ni pago con tarjeta.
- La captura es a 390×844; el modal de escritorio comparte las mismas reglas de ≥640 px.
