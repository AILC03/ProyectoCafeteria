# DA2-13 — Verificación transversal

- Fecha: 2026-11-28.
- Alcance: verificación automática de navegación, consultas por sección, precisión, accesibilidad y regresión. **No sustituye** la revisión independiente ni la aceptación visual humana.
- Diferencia clave: toda la evidencia es **simulada** (MSW/Playwright con mocks). La conciliación con API real corresponde a DA2-14.

## Resultados ejecutados

Desde `frontend/unified/`:

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK, sin errores |
| `npm.cmd run lint` | OK, sin hallazgos |
| `npm.cmd run test` | **895 pruebas en 70 archivos**, todas aprobadas |
| `npm.cmd run test:e2e` | **124 pruebas**, todas aprobadas |
| `npm.cmd run build` | OK (`✓ built`) |
| `git diff --check` | OK (solo avisos LF/CRLF de Git) |

## Matriz requisito → evidencia

| RF/CA | Evidencia principal |
| --- | --- |
| RF-01/CA-01 Resumen conservado | `DashboardSummary.component.test.tsx`, `HomeViews.component.test.tsx`, capturas `evidence/da2-09` |
| RF-02/CA-02 Secciones y una sola vista activa | `HomeViews`, `AdminProductsPage`, `AdminCategoriesPage`, `AdminCashPage`, `admin-section-navigation.spec.ts`; URL con `from`/`to`/`method` y recarga/Atrás en `admin-home-views.spec.ts` |
| RF-03/CA-02 Sin tablas operativas en Inicio | `DashboardSummary.component.test.tsx` |
| RF-04 Gráficas con métrica, unidad y detalle | `charts.component.test.tsx`, `charts` (axe en e2e); etiquetas con offset/parcial en `HomeViews` |
| RF-05/CA-03 Ventas dividida | `AdminSalesPage.component.test.tsx`, `AdminSalesAnalytics.component.test.tsx`, `dashboard-series.spec.ts` (selector montado y tabla en «Ver datos») |
| RF-06/CA-03 Productos dividido | `AdminProductsPage.component.test.tsx`, `admin-products.spec.ts` |
| RF-07/CA-03 Categorías dividido | `AdminCategoriesPage.component.test.tsx`, `admin-categories.spec.ts` |
| RF-08 Caja por secciones | `AdminCashPage.component.test.tsx`, `admin-cash-sections.spec.ts` |
| RF-09/CA-04 Respuestas obsoletas | Pruebas de carrera en DashboardSummary y paneles analíticos (conservadas) |
| RF-10/CA-06 Estados por panel | Pruebas de error parcial en Inicio, Ventas, Productos, Categorías y Caja |
| RF-11/CA-07 Alternativa exacta | `charts.component.test.tsx` + axe en `admin-home-views`, `admin-products`, `admin-categories`, `admin-sales` |
| RF-12 CSV por conjunto | `dashboard-csv-download.spec.ts` (cinco datasets, ahora por módulo) |
| RF-13/CA-05 Enlaces con filtros | `DashboardSummary.component.test.tsx` (href con `from`/`to`/métrica/top/dirección), `HomeViews.component.test.tsx` y `admin-home-views.spec.ts` (detalle y URL) |
| RF-14 Solo sección activa consulta | Conteos de llamadas en `admin-products`, `admin-categories`, `admin-cash-sections`, `admin-home-views` |
| RF-15 Actualización manual | Pruebas de refresco sin polling (DashboardSummary y paneles) |
| CA-08 Viewports | Capturas a 1440/1280/768/390 en `da2-09`, `da2-10-12`, `da2-04…08`; overflow global = 0 |
| CA-10 Regresión de roles y rutas | `staff-auth.spec.ts`, `admin.spec.ts`, `history.spec.ts`, `e2e/visual` (parcial) |
| CA-11 Revisión y aceptación | **Pendiente**: revisión independiente y aprobación humana |

## Correcciones aplicadas durante la verificación

1. Contraste de la etiqueta central de la dona (axe `color-contrast`): fondo blanco y halo.
2. Jerarquía de encabezados en Productos y Categorías (`h2` de análisis antes de los `h3`).
3. Etiquetas de columna ocultas con más de 12 intervalos para evitar solapamiento; datos exactos en la tabla.

## Corrección de bloqueos de la revisión independiente (2026-11-28)

La matriz anterior sobrestimaba cobertura en RF-05 y RF-13. Tras la corrección:

- **B1:** `AdminSalesPage` monta `AdminSalesAnalytics` (selector importe/tickets/unidades y hora/día); `analytics/SalesSeries.tsx` se retiró y su formato exacto vive en `seriesCount.ts`. Evidencia: `AdminSalesAnalytics.component.test.tsx`, `dashboard-series.spec.ts`, `admin-sales.spec.ts`.
- **B2:** `useAdminPeriodUrl` sincroniza `from`/`to`/`method` con `replace`, rehidrata en recarga y Atrás/Adelante, y conserva el contexto de sesión. Evidencia: `admin-home-views.spec.ts` y casos de URL en páginas de módulo.
- **B3:** Inicio añade enlaces de detalle con métrica/top/dirección; Ventas, Ranking y Participación hidratan su selección desde la URL. Evidencia: `HomeViews.component.test.tsx`, `DashboardSummary.component.test.tsx` y E2E del enlace.
- **B4:** etiquetas horarias con offset explícito y notas de parcial/hora repetida/cambio de horario en Inicio. Evidencia: `HomeViews.component.test.tsx` y `seriesDisplay.ts`.
- **B5:** esta matriz y la sección DA2-05 de `validation.md` se ajustaron a la cobertura ejecutada.

Resultado: `typecheck`, `lint`, `test` (895), `test:e2e` (124), `build` y `git diff --check` en verde. La revisión independiente formal y la aceptación humana siguen pendientes.

## Bloqueos y pendientes reales

- **hyb09 (suite visual heredada)**: falla por mocks incompletos y expectativas antiguas del POS; documentado en DA2-01/08 y fuera de la matriz V-FE.
- **Revisión independiente**: pendiente en DA2-00 a DA2-12.
- **Aceptación visual humana**: pendiente; requiere comparar las capturas y aprobar diferencias.
- **Electron y API real**: DA2-14, con entorno autorizado.

No se declara DA2-13 cerrada como aceptada: la parte automática está ejecutada y en verde; falta la revisión y la aceptación humanas.
