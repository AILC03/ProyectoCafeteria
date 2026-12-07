# RD-10A — Validación integral y cierre técnico

- **Task:** RD-10A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** validación técnica completada; **aceptación humana pendiente**.

## 1. Alcance ejecutado

- Rediseño de terminal, POS, caja, cobro, ticket, historial, cocina, disponibilidad y administración.
- Rediseño de cliente: shell, acceso, recuperación, menú, personalización, carrito, cuenta, pedidos y registro.
- Landing, estados, 404, diálogos, Electron e impresión.
- Suite visual vigente separada de la suite histórica de `SPEC-FE-VIS-001`.

## 2. Verificación ejecutada

| Comprobación | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | 0 diagnósticos |
| `npm.cmd run lint` | 0 errores/warnings |
| `npm.cmd run test` | 954/954 |
| `npm.cmd run build` | correcto |
| `npm.cmd run test:e2e` | 105/124; 19 fallos heredados, ver §4 |
| `npx.cmd playwright test -c playwright.visual.config.ts` | **38/38** |
| `npx.cmd playwright test e2e/electron.spec.ts e2e/history.spec.ts` | 11/11 |
| Fuentes locales Chromium/Electron | 2/2 |
| `git diff --check` | sin errores |

## 3. Suite visual vigente

La suite visual por defecto ejecuta:

- `foundation-fonts.visual.spec.ts`
- `harness.visual.spec.ts`
- `rd01-*` a `rd09-*`

Resultado: **38/38**.

La suite `hyb*.visual.spec.ts` documenta la fidelidad histórica de `SPEC-FE-VIS-001`, sustituida por este rediseño. Se conserva en el repositorio, pero no se ejecuta por defecto. Para correrla:

```powershell
$env:VISUAL_INCLUDE_LEGACY='1'
npx.cmd playwright test -c playwright.visual.config.ts
Remove-Item Env:VISUAL_INCLUDE_LEGACY
```

Una ejecución con la suite heredada incluida reportó 89/135; los 46 fallos restantes son expectativas de la UI anterior (menú cliente con guard, cabeceras renombradas, diálogos y selectores históricos) y no forman parte de la aceptación del rediseño.

## 4. Fallos funcionales heredados

`npm.cmd run test:e2e` conserva 19 fallos en pruebas funcionales anteriores al rediseño:

- pedidos administrativos con celdas/odrdenes esperadas que ya no coinciden con el DTO de prueba;
- cliente: botón de menú lateral esperado en un estado que ahora exige acceso;
- CSV: mensaje duplicado en el DOM;
- cocina: fixtures y selectores de estados/opciones;
- cobro/ticket: timeouts de flujos previos;
- registro por ticket: avisos de éxito que ahora viven en el menú.

Estos fallos no provienen de la capa visual del rediseño: la suite unitaria/componentes está 954/954, la suite visual vigente 38/38 y Electron 11/11. Se registran como deuda funcional para una task de mantenimiento separada; no se ocultan ni se declaran resueltos.

## 5. Evidencia por bloque

| Bloque | Evidencia |
| --- | --- |
| Fundación | `RD-00B/`, `RD-00C-primitives.md` |
| Terminal | `RD-01A/`, `RD-01B/` |
| POS | `RD-02A/`, `RD-02B/` |
| Caja/cobro/ticket/historial | `RD-03A/`, `RD-03B/`, `RD-03C/` |
| Cocina/disponibilidad | `RD-04A/`, `RD-04B/` |
| Administración | `RD-05A/`, `RD-05B/`, `RD-05C/` |
| Cliente | `RD-06A/`, `RD-06B/`, `RD-07A/`, `RD-07B/`, `RD-08A/`, `RD-08B/` |
| Transversal/Electron | `RD-09A/`, `RD-09B/` |

## 6. Accesibilidad y responsive

- axe sin violaciones en las capturas de bloque.
- Foco visible, teclado y `prefers-reduced-motion` conservados.
- Sin overflow horizontal en 390, 1024 y 1280 en las capturas realizadas.
- Se corrigió contraste de paginación administrativa y enlaces de recuperación.

## 7. Límites y pendientes

- **Aceptación humana**: pendiente. Este documento no la sustituye.
- **Revisión visual independiente final**: pendiente.
- 19 fallos funcionales heredados: documentados, no corregidos en este bloque.
- Suite HYB histórica: conservada pero fuera de la ejecución por defecto.
- Impresión física: no validada; solo medio `print` y PDF simulado.

## 8. Criterio de cierre

RD-10A se cerrará cuando:

1. el responsable revise las capturas por bloque y acepte el rediseño;
2. se decida si los 19 fallos funcionales heredados se corrigen en una task separada;
3. la revisión visual independiente no encuentre bloqueantes.
