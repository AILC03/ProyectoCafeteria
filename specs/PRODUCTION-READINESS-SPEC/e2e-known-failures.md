# T24 — Deuda E2E preexistente y Smoke de CI

- Fecha: 2026-12-11.
- Alcance: documentar los fallos de la suite E2E completa que no bloquean T24 y el subconjunto Smoke que sí bloquea CI.
- Estado: deuda abierta; corrección requerida antes de la aceptación final del despliegue comercial (T30/T47).

## 1. Evidencia de preexistencia

| Comprobación | Resultado |
|---|---|
| Baseline sin cambios de T24 (`git worktree` en `5542800`, antes del workflow/script) | `84 failed`, `40 passed` en 124 pruebas |
| Rama con cambios locales de T24, mismo comando E2E | `84 failed`, `40 passed`; misma lista de pruebas |
| Cambios de T24 | Solo `test:e2e` (quitar `--pass-with-no-tests`), nuevo `playwright.smoke.config.ts` y workflow CI; no tocan runtime de la aplicación |

Conclusión: los 84 fallos son preexistentes al alcance de T24. La única diferencia del script previo era `--pass-with-no-tests`, que no altera pruebas existentes.

## 2. Smoke E2E bloqueante

`npm run test:e2e:smoke` ejecuta un subconjunto estable y no vacío de 9 pruebas:

| Archivo | Cobertura crítica | Resultado local |
|---|---|---|
| `e2e/client-catalog.spec.ts` | catálogo, agotados, opciones y teclado | 1 passed |
| `e2e/client-account.spec.ts` | repetición de pedido sin crear orden ni persistir datos privados | 1 passed |
| `e2e/history.spec.ts` | historial, reimpresión, filtros, cursores y permisos sin cobro | 7 passed |

Comando: `npx playwright test -c playwright.smoke.config.ts --workers=1` → **9 passed**. Si el Smoke falla, CI falla.

## 3. Suite E2E completa (no bloqueante temporalmente)

El workflow `.github/workflows/frontend-ci.yml` ejecuta la suite completa en un job separado `Full E2E` con `continue-on-error: true`. Los resultados quedan visibles en el log, diferenciados del Smoke y sin cancelar el job de checks. No se elimina, deshabilita ni modifica ninguna prueba para obtener verde. Los conteos locales (Windows) pueden variar en `ubuntu-latest`; el Smoke es el gate estable.

| Módulo / archivo | Pruebas fallidas | Esperado | Obtenido | Causa | Severidad |
|---|---:|---|---|---|---|
| `dashboard-ranking.spec.ts` | 10 | encabezado `Ranking de productos`, tabla y estados de error | elemento no encontrado; en algunos casos alerta `El elemento ya no existe. Actualiza la lista.` | pendiente de investigación; vista/estado previo a T24 | Alta |
| `dashboard-no-movement.spec.ts` | 8 | tablas, estados vacío/error y snapshots | encabezados/tablas no encontrados | pendiente de investigación | Alta |
| `dashboard-categories.spec.ts` | 8 | participación, ceros, errores y snapshots | encabezados/tablas no encontrados | pendiente de investigación | Alta |
| `dashboard-series.spec.ts` | 2 | serie y estado de error | encabezado `Serie de ventas` no encontrado | pendiente de investigación | Alta |
| `dashboard-csv-download.spec.ts` | 4 | descargas CSV con filtros visibles | pruebas no completan el flujo esperado | pendiente de investigación | Alta |
| `admin*.spec.ts` (productos, ventas, caja, categorías, navegación, inicio, workspace) | 32 | paneles administrativos, permisos, teclado y axe | encabezados/tablas no encontrados o mensajes distintos | pendiente de investigación; suite administrativa desalineada | Alta |
| `kitchen.spec.ts` | 6 | cola, historial, disponibilidad y conflictos | encabezados/botones no encontrados o timeout | pendiente de investigación | Media |
| `payment-ticket.spec.ts` | 4 | cobro, ticket e impresión | timeout de 30 s | pendiente de investigación | Media |
| `ticket-registration.spec.ts` | 4 | registro y redirección al menú/errores de token | termina en `/cliente/iniciar-sesion` | pendiente de investigación | Media |
| `client-auth.spec.ts` | 1 | login/logout del cliente | botón de menú lateral no disponible | pendiente de investigación | Media |
| `staff-auth.spec.ts` | 1 | enrutamiento por rol | encabezado `Cocina` no encontrado | pendiente de investigación | Media |
| `pos-and-cash.spec.ts` | 1 | pedido con cliente asociado | campo de cliente no disponible | pendiente de investigación | Alta |
| `accessibility.spec.ts` | 3 | administración sin violaciones axe | no completa por vistas administrativas | derivada de la deuda administrativa | Alta |

Total: 84 fallos / 40 aprobadas / 124 ejecutadas.

## 4. Condiciones de cierre

- Un fallo nuevo en Smoke o en unit/component/build/Worker bloquea CI y T24.
- La deuda completa debe corregirse y la suite completa volver a ser bloqueante antes de aceptar el despliegue comercial.
- No se corrigen funcionalidades ajenas en T24; el trabajo se vincula a T30 (verificación local completa) y T47 (revisión final).
- Las capturas/aceptación visual humana de los cambios de T20/T21 tienen capturas en `evidence/t30/`; la aceptación humana final queda en T47.
