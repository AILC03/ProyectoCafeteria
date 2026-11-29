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
| `npm.cmd run test` | **907 pruebas en 70 archivos**, todas aprobadas |
| `npm.cmd run test:e2e` | **122 pruebas**, todas aprobadas |
| `npm.cmd run build` | OK (`✓ built`) |

## Matriz requisito → evidencia

| RF/CA | Evidencia principal |
| --- | --- |
| RF-01/CA-01 Resumen conservado | `DashboardSummary.component.test.tsx`, `HomeViews.component.test.tsx`, capturas `evidence/da2-09` |
| RF-02/CA-02 Secciones y una sola vista activa | `HomeViews`, `AdminProductsPage`, `AdminCategoriesPage`, `AdminCashPage`, `admin-section-navigation.spec.ts` |
| RF-03/CA-02 Sin tablas operativas en Inicio | `DashboardSummary.component.test.tsx` |
| RF-04 Gráficas con métrica, unidad y detalle | `charts.component.test.tsx`, `charts` (axe en e2e) |
| RF-05/CA-03 Ventas dividida | `AdminSalesPage.component.test.tsx`, dashboard-series retargetizado |
| RF-06/CA-03 Productos dividido | `AdminProductsPage.component.test.tsx`, `admin-products.spec.ts` |
| RF-07/CA-03 Categorías dividido | `AdminCategoriesPage.component.test.tsx`, `admin-categories.spec.ts` |
| RF-08 Caja por secciones | `AdminCashPage.component.test.tsx`, `admin-cash-sections.spec.ts` |
| RF-09/CA-04 Respuestas obsoletas | Pruebas de carrera en DashboardSummary y paneles analíticos (conservadas) |
| RF-10/CA-06 Estados por panel | Pruebas de error parcial en Inicio, Ventas, Productos, Categorías y Caja |
| RF-11/CA-07 Alternativa exacta | `charts.component.test.tsx` + axe en `admin-home-views`, `admin-products`, `admin-categories`, `admin-sales` |
| RF-12 CSV por conjunto | `dashboard-csv-download.spec.ts` (cinco datasets, ahora por módulo) |
| RF-13/CA-05 Enlaces con filtros | `DashboardSummary.component.test.tsx` (href con `from`/`to`), `admin-home-views.spec.ts` |
| RF-14 Solo sección activa consulta | Conteos de llamadas en `admin-products`, `admin-categories`, `admin-cash-sections`, `admin-home-views` |
| RF-15 Actualización manual | Pruebas de refresco sin polling (DashboardSummary y paneles) |
| CA-08 Viewports | Capturas a 1440/1280/768/390 en `da2-09`, `da2-10-12`, `da2-04…08`; overflow global = 0 |
| CA-10 Regresión de roles y rutas | `staff-auth.spec.ts`, `admin.spec.ts`, `history.spec.ts`, `e2e/visual` (parcial) |
| CA-11 Revisión y aceptación | **Pendiente**: revisión independiente y aprobación humana |

## Correcciones aplicadas durante la verificación

1. Contraste de la etiqueta central de la dona (axe `color-contrast`): fondo blanco y halo.
2. Jerarquía de encabezados en Productos y Categorías (`h2` de análisis antes de los `h3`).
3. Etiquetas de columna ocultas con más de 12 intervalos para evitar solapamiento; datos exactos en la tabla.

## Bloqueos y pendientes reales

- **hyb09 (suite visual heredada)**: falla por mocks incompletos y expectativas antiguas del POS; documentado en DA2-01/08 y fuera de la matriz V-FE.
- **Revisión independiente**: pendiente en DA2-00 a DA2-12.
- **Aceptación visual humana**: pendiente; requiere comparar las capturas y aprobar diferencias.
- **Electron y API real**: DA2-14, con entorno autorizado.

No se declara DA2-13 cerrada como aceptada: la parte automática está ejecutada y en verde; falta la revisión y la aceptación humanas.
