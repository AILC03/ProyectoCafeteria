# RD-07A — Evidencia del menú de cliente

- **Task:** RD-07A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `src/styles/client/client-menu.css`.
- Menú como lista de barra: una fila por producto, categoría, descripción breve, precio mono y acción.
- **Espacio de imagen reservado** (64 px en móvil, 84 px en escritorio) para futuras imágenes de un servicio externo; si no hay imagen se muestra un marcador discreto «Sin imagen».
- Categorías con subrayado de señal y desplazamiento horizontal en móvil.
- Damero de disponibilidad y favorito conservados.

## Evidencia

- [rd07-client-menu-390x844.png](RD-07A/rd07-client-menu-390x844.png)
- [rd07-client-menu-1280x800.png](RD-07A/rd07-client-menu-1280x800.png)

## Verificación

- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/rd07-client-menu.visual.spec.ts` → 2/2.
- axe sobre `.client-layout` → 0 violaciones.
- Sin overflow horizontal a 390/1280.
- `npm.cmd run typecheck` / `lint` / `build` / `test` → pendientes de la pasada final de la task.

## Límites

- La personalización y el carrito se rediseñan en RD-07B.
- No se inventan imágenes ni productos; los datos siguen viniendo de la API.
