# Validación y cierre — DA-002

Registro de decisiones, evidencia, revisiones y pendientes de la spec [DA-002](spec.md). No sustituye la aceptación humana ni la conciliación con API real.

## Estado de tareas

| Task | Estado | Fecha | Evidencia |
| --- | --- | --- | --- |
| DA2-00 | **Aprobada por el responsable el 2026-11-28**; revisión independiente pendiente | 2026-11-28 | [evidence/reference.md](evidence/reference.md), `evidence/baseline/*.png` |
| DA2-01 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-01/](evidence/da2-01/), pruebas abajo |
| DA2-02 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-02/](evidence/da2-02/), pruebas abajo |
| DA2-03 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-03/](evidence/da2-03/), pruebas abajo |
| DA2-04 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-04/](evidence/da2-04/), pruebas abajo |
| DA2-05 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-05/](evidence/da2-05/), pruebas abajo |
| DA2-06 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-06/](evidence/da2-06/), pruebas abajo |
| DA2-07 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-07/](evidence/da2-07/), pruebas abajo |
| DA2-08 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-08/](evidence/da2-08/), pruebas abajo |
| DA2-09 | Implementada; revisión independiente pendiente | 2026-11-28 | [evidence/da2-09/](evidence/da2-09/), pruebas abajo |
| DA2-10–12 | Implementadas; revisión independiente pendiente | 2026-11-28 | [evidence/da2-10-12/](evidence/da2-10-12/), pruebas abajo |
| DA2-13 | Verificación automática completa; revisión y aceptación humanas pendientes | 2026-11-28 | [evidence/da2-13/verification.md](evidence/da2-13/verification.md) |
| DA2-14 | Live ejecutada; revisión independiente y aceptación humana pendientes | 2026-11-28 | [evidence/da2-14/verification.md](evidence/da2-14/verification.md) |

## DA2-00 — Referencia visual y escenarios

### Alcance ejecutado

- Inventario del estado actual de Inicio y Caja mediante el harness Playwright existente, con datos simulados por `page.route` y fixtures de `frontend/unified/src/test/`.
- Capturas full-page a 1440×900, 1280×800, 768×1024 y 390×844 (Inicio) y 1440×900 / 390×844 (Caja).
- Redacción de la referencia canónica: fuentes R1/R2/R3, entorno, tokens vigentes, composición objetivo, selector, matriz de variantes, fixtures y criterio de densidad.
- **Sin cambios en fuentes de producto, contratos, OpenAPI, dependencias o baselines aprobadas de unificación.**

### Archivos

- `specs/dashboard-admin-002/evidence/reference.md` (nuevo).
- `specs/dashboard-admin-002/evidence/baseline/inicio-{1440x900,1280x800,768x1024,390x844}.png` (nuevos).
- `specs/dashboard-admin-002/evidence/baseline/caja-{1440x900,390x844}.png` (nuevos).
- `specs/dashboard-admin-002/evidence/reference-capture.spec.ts` (copia de reproducibilidad; fuera de `testDir`, no se ejecuta en la suite).
- `specs/dashboard-admin-002/validation.md` (este archivo).

### Comandos ejecutados y resultados reales

| Comando | Dónde | Resultado |
| --- | --- | --- |
| `npm.cmd run test:e2e -- da002-baseline-capture.spec.ts` | `frontend/unified/` | **6 pruebas aprobadas, 0 fallidas** (4 Inicio + 2 Caja) en 4,6 s |
| Medición de dimensiones PNG (`System.Drawing`) | raíz | Inicio: 1440×4 940; 1280×5 139; 768→**812**×6 818; 390×8 773. Caja: 1440×900; 390×2 026 |
| `git rev-parse --short HEAD` | raíz | `6914aa4` (base de captura, sin cambios de producto) |

### Hallazgos relevantes

1. Inicio mide 4 940 px de alto a 1440 px y 8 773 px a 390 px.
2. Existe **overflow horizontal de 44 px a 768 px** (contenido 812 px), que la aceptación exige corregir.
3. Caja ya implementa el selector segmentado de R3 y cabe en una pantalla, por lo que es la referencia en producto.

### Limitaciones y omisiones

- Las capturas usan **datos simulados**; no acreditan exactitud de API, BD ni cifras reales.
- El periodo visible depende del reloj del sistema al ejecutar; `generatedAt` está fijado en la fixture.
- No se ejecutaron `lint`, `typecheck`, `test`, `build` ni axe: la tarea no modifica fuentes de producto. La copia del spec se archivó fuera de `testDir` y no altera la suite.
- Las imágenes R1/R2/R3 de la conversación no están versionadas; su contenido queda descrito en `evidence/reference.md`.
- No se realizó captura de todas las secciones de módulo planificadas porque aún no existen; se documentan como composición objetivo.

### Revisión y aceptación

- Revisión técnica: **pendiente** (no se ejecutó con revisor independiente).
- Revisión visual independiente: **pendiente**.
- Aceptación del responsable: **aprobada el 2026-11-28** (mensaje «apruebo») sobre las decisiones de `evidence/reference.md` §11, incluidas la composición de Inicio y la meta de densidad.

No se declara DA2-00 cerrada hasta completar la revisión independiente.

## DA2-01 — Navegación por secciones y contexto validado

### Alcance ejecutado

- Módulo de navegación `admin/navigation/` con allowlists por espacio, resolución de `vista`, validación estricta de filtros no sensibles, construcción de enlaces y contexto mínimo en memoria.
- Componente `SectionNav`: navegación real por URL con `aria-current="page"` (no `button` ni `tablist`).
- Caja pasa a usar `?vista=historial|turno`; la sección inválida se normaliza con `replace` y la entrada sigue siendo Historial (decisión 5 del plan).
- `AdminPage` limpia el contexto en memoria al salir del área administrativa.
- Sin nuevas dependencias, endpoints ni cambios de backend.

### Archivos

- `frontend/unified/src/features/terminal/admin/navigation/adminSections.ts` (nuevo).
- `frontend/unified/src/features/terminal/admin/navigation/SectionNav.tsx` (nuevo).
- `frontend/unified/src/features/terminal/admin/navigation/adminSections.unit.test.ts` (nuevo).
- `frontend/unified/src/features/terminal/admin/navigation/SectionNav.component.test.tsx` (nuevo).
- `frontend/unified/src/features/terminal/admin/cash/AdminCashPage.tsx` (sección desde URL).
- `frontend/unified/src/features/terminal/admin/cash/AdminCashPage.component.test.tsx` (+2 pruebas, `MemoryRouter`).
- `frontend/unified/src/features/terminal/admin/AdminPage.tsx` (limpieza de contexto).
- `frontend/unified/src/features/terminal/admin/AdminPage.component.test.tsx` (rol `link` en Caja).
- `frontend/unified/src/layouts/TerminalLayout.tsx` (import de estilos).
- `frontend/unified/src/styles/terminal/admin-sections.css` (nuevo).
- `frontend/unified/e2e/admin-section-navigation.spec.ts` (nuevo).
- `frontend/unified/e2e/visual/hyb09-cash-session.visual.spec.ts` (rol `link`).
- `specs/dashboard-admin-002/evidence/da2-01/*.png` y `selector-capture.spec.ts` (evidencia).

### Comandos ejecutados y resultados reales

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK, sin hallazgos |
| `npm.cmd run test` | **860 pruebas en 60 archivos, todas aprobadas** |
| `npm.cmd run test -- …/navigation …/AdminCashPage… …/AdminPage…` | 30 aprobadas |
| `npm.cmd run test:e2e -- admin-section-navigation.spec.ts` | 3 aprobadas (deep link, sección inválida, 390 px + axe) |
| `npm.cmd run test:e2e` | **100 aprobadas, 1 fallida** (ver bloqueo) |
| `npm.cmd run build` | OK (aviso de tamaño de chunk, preexistente) |
| Captura de selector en 4 viewports | 4 aprobadas; sin overflow global a 390 px |

### Bloqueos y hallazgos ajenos a DA2-01

1. `e2e/staff-auth.spec.ts` › «routes PREPARACION…» falla por ambigüedad de `getByRole('heading', { name: 'Cocina' })`: coincide con `Cocina` (h1) y `Cola de cocina` (h2). Se reproduce **en aislamiento** y no toca ningún archivo de DA2-01; requiere corrección en su propio alcance (`exact: true`) con autorización.
2. La suite visual `playwright.visual.config.ts` (`hyb09-cash-session.visual.spec.ts`) falla en 9/11 casos por expectativas de copy del POS y por solicitudes `/api/v1/admin/cash-sessions` que el mock visual no cubre (la pantalla de Caja ya las hacía al montar, antes de este cambio). No forma parte de la matriz V-FE de DA2-01; se adaptó únicamente el rol `button`→`link`.

### Limitaciones

- El contexto en memoria se implementa y prueba, pero su poblado con filtros empieza en DA2-02; Caja no restaura sección al entrar, por la decisión de entrada en Historial.
- Sin conciliación con API real ni verificación Electron (corresponden a DA2-14).
- El alcance visual se limita al selector; Inicio no lo muestra todavía porque solo tiene una sección real.

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente del selector: **pendiente**.
- Aceptación humana del selector: **pendiente**.

## Corrección previa — test de Cocina

- **Alcance:** desambiguar `getByRole('heading', { name: 'Cocina' })`, que colisionaba con «Cola de cocina» en `e2e/staff-auth.spec.ts`.
- **Cambio:** `exact: true` en una línea; sin cambios de producto.
- **Verificación:** `npm.cmd run test:e2e -- staff-auth.spec.ts` → **5/5 aprobadas**.
- **Commit:** `e38f60e test(terminal): desambiguar encabezado de Cocina en staff-auth`.

## DA2-02 — Resumen y filtros reutilizables

### Alcance ejecutado

- `useDashboardPeriodFilter`: estado y validación del periodo/método, sin consultar ni calcular métricas.
- `PeriodFilters`: controles presentacionales (presets, rango personalizado, método, error accesible).
- `SummaryCards`: cuatro indicadores, comparaciones, mezcla y timestamp a partir del DTO.
- `DashboardSummary` conserva el resto de paneles y ahora compone esas piezas; no se retiró ningún bloque.
- Sin cambios de contrato, backend, dependencias ni semántica de datos.

### Archivos

- `frontend/unified/src/features/terminal/admin/dashboard/periodFilter.ts` (nuevo) + `periodFilter.unit.test.ts`.
- `.../dashboard/PeriodFilters.tsx` (nuevo) + `PeriodFilters.component.test.tsx`.
- `.../dashboard/SummaryCards.tsx` (nuevo) + `SummaryCards.component.test.tsx`.
- `.../dashboard/DashboardSummary.tsx` y su prueba (composición + nueva prueba de vista).
- `specs/dashboard-admin-002/evidence/da2-02/*.png` y `summary-capture.spec.ts`.

### Comandos ejecutados y resultados reales

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK |
| `npm.cmd run test` | **873 pruebas en 63 archivos, todas aprobadas** |
| `npm.cmd run test -- src/features/terminal/admin/dashboard` | 59 aprobadas |
| `npm.cmd run test:e2e` (suites dashboard + navegación) | **36/36 aprobadas** |
| `npm.cmd run build` | OK |

### Regresión visual medida

Capturas del mismo fixture y reloj antes (`evidence/baseline/`) y después (`evidence/da2-02/`):

| Viewport | Antes | Después |
| --- | --- | --- |
| 1440×900 | 1440×4 940 | 1440×4 940 |
| 1280×800 | 1280×5 139 | 1280×5 139 |
| 768×1024 | 812×6 818 | 812×6 818 |
| 390×844 | 390×8 773 | 390×8 773 |

Dimensiones idénticas en los cuatro viewports; inspección visual del bloque de resumen sin cambios.

### Criterios cubiertos

- Presets Hoy/7/30 y rango personalizado inclusivo con `to` exclusivo (unitarias con reloj fijo).
- Cambio de método y descarte del error al editar el rango.
- Cero real y «Sin comparación» sin `NaN`/`Infinity`.
- Importes exactos por encima de `MAX_SAFE_INTEGER` (sin notación científica).
- El resumen no se vuelve a consultar al cambiar la vista de Inicio (prueba con `vista=ventas`).
- Respuestas tardías descartadas y sin polling: pruebas previas conservadas y en verde.

### Limitaciones

- El orden de extracción deja los paneles analíticos todavía montados en Inicio; su traslado corresponde a DA2-04…DA2-09.
- El contexto de filtros en URL se poblará en las tareas de módulo; esta tarea solo entrega el estado reusable y su validación.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente del bloque: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-03 — Primitivas gráficas exactas y accesibles

### Alcance ejecutado

- `exactScale`: escalado con cadenas enteras y `BigInt`; nunca convierte importes o IDs completos a `Number`.
- `ChartFrame`: título, descripción, resumen para lectores de pantalla y datos exactos plegados en tabla.
- `LineChart`, `BarChart`, `ColumnChart` y `DonutChart` como presentación pura, sin consultas ni cálculo de negocio.
- Sin dependencias nuevas: línea y dona en SVG; barras y columnas en CSS.

### Archivos

- `frontend/unified/src/features/terminal/admin/charts/`: `exactScale.ts`, `ChartFrame.tsx`, `LineChart.tsx`, `BarChart.tsx`, `ColumnChart.tsx`, `DonutChart.tsx` y sus pruebas.
- `frontend/unified/src/styles/terminal/admin-charts.css` (nuevo) e import en `TerminalLayout.tsx`.
- `specs/dashboard-admin-002/evidence/da2-03/`: capturas, spec de captura y `ChartsPreview.tsx.txt` (harness retirado del producto).

### Decisiones de implementación

- Barras y columnas parten de cero; el piso de visibilidad de 2 px/2 % solo aplica a magnitudes no nulas y no altera el valor mostrado.
- La dona calcula fronteras acumuladas con enteros y el último segmento absorbe el residuo, de modo que la suma es exactamente la circunferencia y no quedan huecos.
- Un solo punto se dibuja como marcador; cero y base cero muestran estado vacío, no una dona o línea ficticia.
- El orden de los elementos es el recibido; las primitivas no reordenan ni agrupan categorías.
- Los datos exactos viven en `<details>` con tabla y no requieren una segunda consulta.

### Comandos ejecutados y resultados reales

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK |
| `npm.cmd run test` | **894 pruebas en 65 archivos, todas aprobadas** |
| `npm.cmd run test -- src/features/terminal/admin/charts` | 21 aprobadas |
| `npm.cmd run test:e2e` (captura del harness) | 4/4 (3 viewports + estado vacío) |
| `npm.cmd run test:e2e` (navegación + ranking + admin) | 22/22 |
| `npm.cmd run build` | OK |

### Evidencia visual

- `charts-1440x900.png`, `charts-768x1024.png`, `charts-390x844.png`: seis gráficas con datos simulados; sin overflow horizontal medido en el harness.
- `charts-vacio-1440x900.png`: estado vacío y «Ver datos».
- La ruta de inspección `/terminal/administracion/__graficas` **se retiró**; el harness queda archivado como texto y no forma parte del build.

### Limitaciones

- Las primitivas aún no se montan en Inicio ni en módulos; su integración corresponde a DA2-05…DA2-12.
- La verificación axe definitiva sobre estas gráficas ocurre al integrarlas en las superficies reales.
- Sin conciliación con datos reales.

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-04 — Historial en Ventas administrativas

### Alcance ejecutado

- Nueva página `/terminal/administracion/ventas` con historial paginado, filtros de negocio en America/Tijuana y método de pago.
- El enlace lateral «Ventas» deja de salir del shell administrativo; `/terminal/historial` conserva su comportamiento y permisos.
- Una sola tabla paginada (más reciente primero), ticket protegido por fila y exportación CSV completa.
- No se consulta `/sales/summary` en esta pantalla: los indicadores del resumen pertenecen al contrato administrativo y a DA2-09.
- Analítica se añade en DA2-05; no se muestra una sección inexistente.

### Archivos

- `frontend/unified/src/features/terminal/admin/sales/AdminSalesPage.tsx` (nuevo) y su prueba de componentes.
- `frontend/unified/src/features/terminal/admin/AdminPage.tsx` (ruta, sección y enlace).
- `frontend/unified/src/styles/terminal/admin-sales.css` (nuevo) e import en `TerminalLayout.tsx`.
- `frontend/unified/e2e/admin-sales.spec.ts` (nuevo).
- `specs/dashboard-admin-002/evidence/da2-04/` (capturas y spec de captura).

### Criterios cubiertos

- Historial por defecto, `order=desc`, límites UTC de Tijuana y reutilización de `periodQuery`.
- Cursor opaco enviado sin modificar; cambio de periodo o de tamaño de página reinicia la paginación.
- Ticket mediante lectura protegida existente; sin POST de cobro ni accesos nuevos.
- CSV con el rango y método visibles, aviso de que incluye todas las filas.
- Estados de carga, vacío y error diferenciados; un 500 no se presenta como periodo sin ventas.
- Foco devuelto al botón del ticket al cerrar.

### Comandos ejecutados y resultados reales

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK |
| `npm.cmd run test` | **901 pruebas en 66 archivos, todas aprobadas** |
| `npm.cmd run test -- src/features/terminal/admin` | 574 aprobadas |
| `npm.cmd run test:e2e -- admin-sales.spec.ts` | 4/4 |
| `npm.cmd run test:e2e` (suite completa) | **105/105 aprobadas** |
| `npm.cmd run build` | OK |

### Evidencia visual

- `ventas-1440x900.png`, `ventas-1280x800.png`, `ventas-768x1024.png`, `ventas-390x844.png`, sin overflow global.
- Se observa que los presets inactivos conservan el relleno azul heredado de `base.css`; se revisará en el pase visual de DA2-09/DA2-13 para no cambiar el dashboard a mitad de la migración.

### Limitaciones

- El detalle de una orden concreta se consulta en Pedidos; no se añadió un deep link por orden en esta tarea.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-05 — Analítica de Ventas

### Alcance ejecutado

- `Ventas` pasa a tener secciones `Historial` y `Analítica` (enlaces con `aria-current`).
- El periodo y método se comparten entre secciones; cambiar filtros remonta solo la sección activa y reinicia cursor/ticket. La sección y los filtros se reflejan en la URL.
- Analítica monta `AdminSalesAnalytics` y consulta `/admin/dashboard/sales-series` con selector de métrica (importe, tickets, unidades) y granularidad hora/día; la tabla exacta vive en «Ver datos».
- Historial sigue disponible sin consultar la serie; Analítica no consulta `/sales`.
- Solo se consulta la sección montada; no hay prefetch ni polling.

### Archivos

- `admin/sales/AdminSalesPage.tsx` (shell con filtros y selector), `AdminSalesHistory.tsx` (extraído), `AdminSalesAnalytics.tsx` (montado en la sección Analítica).
- `admin/navigation/adminSections.ts`: espacio `ventas` con sus dos secciones y filtros de módulo.
- `admin/analytics/seriesApi.ts`: `MAX_HOUR_SERIES_MS` y `hourSeriesAllowed`; `seriesCount.ts` y `seriesDisplay.ts` conservan conteo exacto y etiquetas/notas de intervalo.
- El componente legado `analytics/SalesSeries.tsx` se retiró al quedar sin montaje; su cobertura de formato se trasladó a `seriesCount.unit.test.ts`.
- Pruebas: `AdminSalesAnalytics.component.test.tsx` y nuevos casos en `AdminSalesPage.component.test.tsx`; E2E en `admin-sales.spec.ts` y `dashboard-series.spec.ts`.
- Evidencia: `evidence/da2-05/`.

### Criterios cubiertos

- Selector de métrica y Hora/Día según el máximo de 31 días; fallback diario explicado y Hora deshabilitada.
- Etiquetas horarias conservan el offset explícito para distinguir horas repetidas; los datos plegados marcan cobertura parcial, hora repetida y cambio de horario.
- Datos exactos plegados con una fila por intervalo; sin segunda consulta al cambiar métrica.
- Error de serie recuperable (no se muestra como cero) y carga independiente.
- Filtros compartidos: cambiar método en Analítica y volver a Historial conserva el método; la URL también conserva métrica y granularidad.
- Sin escrituras durante la consulta del ticket ni la exportación.

### Comandos ejecutados y resultados reales

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK |
| `npm.cmd run test` | **895 pruebas en 70 archivos, todas aprobadas** |
| `npm.cmd run test:e2e` (suite completa) | **124/124 aprobadas** |
| `npm.cmd run build` | OK |

### Evidencia visual

- `analitica-1440x900.png`, `analitica-768x1024.png`, `analitica-390x844.png`; sin overflow global.

### Limitaciones

- Solo se dibuja la serie elegida; la gráfica de actividad por intervalo en Inicio corresponde a DA2-10.
- La comparación actual/anterior en Inicio es DA2-10, no de esta pantalla.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-06 — Catálogo, Ranking y Sin movimiento en Productos

### Alcance ejecutado

- Nuevo `AdminProductsPage` que envuelve el CRUD existente y añade las secciones `Ranking` y `Sin movimiento` con el selector compartido.
- El catálogo se inyecta como nodo para evitar un ciclo de importación con `AdminPage`; no se reescribió el CRUD.
- Los filtros de periodo/método se muestran **solo** en las secciones analíticas; el catálogo no se filtra silenciosamente.
- Cada sección monta únicamente su recurso: Catálogo no consulta ranking, Ranking no consulta sin movimiento, etc.
- Se añadió un `h2` «Análisis de productos» para no saltar de `h1` a `h3` (hallazgo real de axe).

### Archivos

- `admin/products/AdminProductsPage.tsx` (nuevo) + prueba.
- `admin/AdminPage.tsx` (rama de catálogo).
- `admin/navigation/adminSections.ts`: espacio `productos`.
- `styles/terminal/admin-products.css` (nuevo) e import.
- `e2e/admin-products.spec.ts` (nuevo) y evidencia en `evidence/da2-06/`.

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` / `lint` | OK |
| `test` | **914 pruebas en 68 archivos** |
| `test:e2e -- admin-products.spec.ts` | 4/4 |
| `test:e2e` (completa) | **111/111** |
| `build` | OK |

### Evidencia y limitaciones

- Capturas de catálogo y ranking a 1440 y 390 px, sin overflow. En la captura de 390 se ocultó el enlace «Saltar al contenido» solo para la imagen (artefacto de `position: fixed` en capturas de página completa); no se cambió su comportamiento.
- Las gráficas de ranking llegan en DA2-11 (Inicio); esta tarea conserva tabla, métricas y CSV existentes.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-07 — Catálogo y Participación en Categorías

### Alcance ejecutado

- `AdminCategoriesPage` envuelve el CRUD existente y añade la sección `Participación` con el selector compartido.
- Los filtros de periodo/método solo se muestran en Participación; el catálogo no se filtra por ellos.
- Una sola consulta de participación alimenta gráfica, métricas y tabla; el catálogo no se consulta en esa sección.
- Se añadió el `h2` «Análisis de categorías» para evitar el salto de jerarquía detectado en axe.

### Archivos

- `admin/categories/AdminCategoriesPage.tsx` + prueba.
- `admin/AdminPage.tsx` (rama de categorías), `admin/navigation/adminSections.ts` (espacio `categorias`).
- `styles/terminal/admin-categories.css` e import.
- `e2e/admin-categories.spec.ts` y evidencia en `evidence/da2-07/`.

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` / `lint` | OK |
| `test` | **918 pruebas en 69 archivos** |
| `test:e2e -- admin-categories.spec.ts` | 3/3 |
| `test:e2e` (completa) | **114/114** |
| `build` | OK |

### Evidencia y limitaciones

- Capturas de catálogo y participación a 1440 y 390 px, sin overflow.
- La dona de participación llega en DA2-12; aquí se conserva la representación y tabla existentes con CSV.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-08 — Aislar Historial y Caja del turno

### Alcance ejecutado

- `AdminCashPage` queda como shell: encabezado, selector y una sola sección montada.
- `CashHistory` conserva filtros, métricas, tabla, detalle y paginación existentes.
- `Caja del turno` ya no ejecuta la consulta del historial; Historial no consulta la caja actual.
- Entrada por defecto: Historial. Se conservan `CashSessionPanel`, permisos, motivo de cierre excepcional y bloqueo ante resultado incierto.

### Archivos

- `admin/cash/AdminCashPage.tsx` (shell) y `admin/cash/CashHistory.tsx` (nuevo).
- Pruebas: dos casos nuevos de aislamiento en `AdminCashPage.component.test.tsx`; `e2e/admin-cash-sections.spec.ts`.
- Evidencia: `evidence/da2-08/`.

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` / `lint` | OK |
| `test` | **920 pruebas en 69 archivos** |
| `test:e2e -- admin-cash-sections.spec.ts` | 4/4 |
| `test:e2e` (completa) | **118/118** |
| `build` | OK |

### Evidencia y limitaciones

- Capturas de Historial y Turno a 1440 y 390 px, sin overflow.
- La suite visual `hyb09` sigue fallando por su mock incompleto: el escenario abre `/caja` (Historial) y su mock no cubre `/api/v1/admin/cash-sessions`, además de expectativas antiguas del POS. No es una regresión de esta tarea; el aislamiento se verifica en la suite nueva.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-09 — Inicio ejecutivo y retirada de detalles

### Alcance ejecutado

- `DashboardSummary` conserva el bloque de la imagen 1 y ya no monta series, ranking, sin movimiento, categorías, caja ni últimas ventas.
- `HomeCharts` añade cuatro gráficas: tendencia de ventas, dona de pagos, top 5 productos y barras por categoría.
- Cada panel consulta su recurso con aborto y estado independiente; una caída no oculta los demás.
- «Actualizar resumen» refresca el resumen y las gráficas; no hay polling.
- Los enlaces a Ventas/Productos/Categorías llevan `from`, `to` y `method`; las páginas leen esos filtros al entrar (`periodRangeFromInstants` + `parseAdminFilters`).
- Se ajustó el contraste de la etiqueta central de la dona detectado por axe.

### Archivos

- `dashboard/HomeCharts.tsx`, `dashboard/DashboardSummary.tsx`, `dashboard/periods.ts`, `dashboard/periodFilter.ts`.
- `styles/terminal/admin-dashboard-charts.css`; ajuste en `admin-charts.css`.
- Páginas de Ventas/Productos/Categorías: filtros iniciales desde URL.
- Pruebas: `DashboardSummary.component.test.tsx` reescrita; suites `dashboard-*` retargetizadas a sus módulos; `accessibility.spec.ts` actualizada; casos de ProductRanking/SalesSeries limitados a su panel (la cobertura de Inicio vive en la nueva suite).

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` / `lint` | OK |
| `test` | **902 pruebas en 69 archivos** |
| `test:e2e` (completa) | **118/118** |
| `build` | OK |

### Evidencia y limitaciones

- Capturas a 1440, 1280, 768 y 390 px; sin overflow global. Altura de Inicio ≈1 500 px a 1440 (antes 4 940).
- En la ejecución original de DA2-09 se conservó `SalesSeries` en Ventas; la corrección de bloqueos posterior monta `AdminSalesAnalytics` y retira el componente legado. Ver «Corrección de bloqueos de la revisión independiente».
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-10/11/12 — Vistas de Inicio: Ventas, Productos y Categorías

### Alcance ejecutado

- Inicio añade las secciones `Resumen · Ventas · Productos · Categorías`, con el bloque de resumen persistente.
- **Ventas:** una sola consulta de serie alimenta evolución (selector de métrica), actividad por intervalo y comparación actual/anterior del resumen.
- **Productos:** dos consultas diferenciadas (top y bottom) con métrica y top 5/10/20; no consulta catálogo ni participación.
- **Categorías:** una sola consulta alimenta dona y barras, conservando `sharePercent` del servidor.
- Errores por panel, sin polling; actualizar refresca solo la vista activa.
- Se ocultan las etiquetas de columna cuando hay más de 12 intervalos para evitar solapamiento; la tabla exacta conserva todas.

### Archivos

- `dashboard/HomeSalesView.tsx`, `HomeProductsView.tsx`, `HomeCategoriesView.tsx`, ajuste en `DashboardSummary.tsx`.
- `navigation/adminSections.ts` (secciones de Inicio), `charts/ColumnChart.tsx` (etiquetas).
- Pruebas: `HomeViews.component.test.tsx`, `e2e/admin-home-views.spec.ts`, actualización de `admin.spec.ts`.
- Evidencia: `evidence/da2-10-12/`.

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` / `lint` | OK |
| `test` | **907 pruebas en 70 archivos** |
| `test:e2e` (completa) | **122/122** |
| `build` | OK |

### Evidencia y limitaciones

- Capturas de las tres vistas a 1440 y 390 px, sin overflow.
- En las capturas, los mocks de ranking devuelven el mismo orden para `top` y `bottom`; el orden real lo decide el servidor.
- Sin conciliación con API real ni Electron (DA2-14).

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-13 — Verificación transversal

### Alcance ejecutado

- Ejecución completa de tipos, lint, pruebas, E2E y build sobre la rama.
- Matriz RF/CA → evidencia en [evidence/da2-13/verification.md](evidence/da2-13/verification.md).
- Correcciones aplicadas dentro del alcance: contraste de la dona, jerarquía de encabezados en Productos/Categorías y etiquetas de columna con muchos intervalos.
- La matriz se corrigió para no atribuir cobertura inexistente: RF-05 exige el selector montado en Analítica y RF-13 exige enlaces con métrica/top/dirección y persistencia en URL, todos verificados tras la corrección de bloqueos.

### Comandos ejecutados

| Comando | Resultado |
| --- | --- |
| `typecheck` | OK |
| `lint` | OK |
| `test` | **895 pruebas en 70 archivos** |
| `test:e2e` | **124 pruebas** |
| `build` | OK |

### Limitaciones

- Evidencia **simulada**: no acredita exactitud de API/BD (DA2-14).
- `hyb09` (suite visual heredada) sigue fuera de la matriz por mocks incompletos y expectativas antiguas del POS.
- Revisión independiente y aceptación visual humana permanecen pendientes; no se declara el cierre como aceptado.

### Aceptación visual del responsable (2026-11-28)

El responsable revisó las capturas de `evidence/` (baseline, selector, gráficas, Ventas, Productos, Categorías, Caja, Inicio y las tres vistas) y las aprobó como correctas («muy bien»). Esta aceptación cubre **solo la evidencia visual simulada**, no la conciliación con API real ni los hallazgos de la revisión técnica independiente.

**La revisión independiente posterior identificó bloqueos** (Analítica sin selector de métrica, filtros no persistidos en URL, enlaces de detalle ausentes en las vistas de Inicio, horas repetidas/parciales no distinguidas y documentación que sobrestima cobertura). Esos bloqueos se corrigieron el 2026-11-28; el detalle y la verificación están en la sección siguiente. No se declara aceptada la entrega.

## Corrección de bloqueos de la revisión independiente (2026-11-28)

Los cinco bloqueos señalados antes de DA2-14 se corrigieron con cambios acotados y verificación completa. No se declara aceptación final ni conciliación live.

### B1 — Analítica sin selector

- `AdminSalesPage` monta `AdminSalesAnalytics` en la sección Analítica; retira el montaje de `analytics/SalesSeries`.
- `SalesSeries.tsx` y su prueba de componente se retiraron. `formatSeriesCount` se movió a `analytics/seriesCount.ts` (con prueba unitaria) y las etiquetas/notas de intervalo a `analytics/seriesDisplay.ts`.
- `AdminSalesAnalytics` expone importe/tickets/unidades y hora/día; concentra el conteo exacto con BigInt y marca parcial, hora repetida y cambio de horario en la tabla plegada.
- `dashboard-series.spec.ts` y `admin-sales.spec.ts` se ajustaron al encabezado «Serie de ventas», tabla dentro de «Ver datos» y etiquetas con offset explícito.

### B2 — Filtros y contexto en URL

- Nuevo `dashboard/useAdminPeriodUrl.ts`: escribe `from`, `to` y `method` con `setSearchParams(..., { replace: true })` y rehidrata desde la URL en recarga y Atrás/Adelante.
- Inicio, Ventas, Productos y Categorías usan el mismo hook; los selectores de sección conservan los filtros y el contexto de sesión se recuerda/lee al volver por el menú.
- Inicio normaliza `vista` inválida sin bucles y el hook ignora rangos inválidos.
- Pruebas: componente de Inicio/Productos/Categorías/Ventas y E2E de recarga, Atrás/Adelante y enlace con filtros en `admin-home-views.spec.ts`.

### B3 — Enlaces de detalle en las vistas

- Ventas, Productos y Categorías de Inicio añaden enlaces con `buildAdminHref` que incluyen periodo, método, métrica, top y dirección según la gráfica.
- Los módulos leen esa selección desde la URL: Analítica (métrica/granularidad), Ranking (métrica/dirección/top) y Participación (métrica); sus cambios también se reflejan en la URL.
- Pruebas: `HomeViews.component.test.tsx`, `DashboardSummary.component.test.tsx`, casos de URL en páginas de módulo y E2E del enlace de detalle.

### B4 — DST y parciales

- `seriesDisplay.ts` genera etiquetas horarias con offset explícito y notas por intervalo.
- Inicio (Resumen y vista Ventas) usa esas etiquetas y notas; una hora repetida se distingue por `UTC-07:00`/`UTC-08:00` y un intervalo recortado se marca «Parcial».
- Pruebas: caso de hora repetida y cobertura parcial en `HomeViews.component.test.tsx`; `LineChart` admite columna de nota sin alterar las gráficas sin notas.

### B5 — Documentación

- Esta sección, la DA2-05 y la matriz de [evidence/da2-13/verification.md](evidence/da2-13/verification.md) se corrigieron para describir solo cobertura ejecutada.
- `git diff --check` desde la raíz queda limpio (solo avisos de conversión LF/CRLF de Git).

### Verificación de la corrección

| Comando | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run lint` | OK |
| `npm.cmd run test` | **895 pruebas en 70 archivos** |
| `npm.cmd run test:e2e` | **124 pruebas, todas aprobadas** |
| `npm.cmd run build` | OK |
| `git diff --check` | OK |

Sigue **pendiente** la revisión independiente formal, la aceptación visual humana de esta corrección y la conciliación live/Electron de DA2-14.

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana: **pendiente**.

## DA2-14 — Conciliación live, Electron y aceptación final

### Alcance ejecutado

- Backend de ensayo temporal contra PostgreSQL local `cafeteria-local-postgres-1`, base `cafeteria_da_e2_07`. No se tocó `ProyectoCafeteria` ni datos de negocio.
- Manifiesto temporal externo `da214-manifest.json`, generado con consultas SQL de solo lectura (resumen, ranking y categorías) y credenciales QA existentes; no se versiona ni se imprimió.
- Nueva suite `e2e-live/dashboard-da2-acceptance.spec.ts`, separada de las suites históricas E1/E2.
- Ejecución con Vite proxy temporal a `localhost:3100`; sin mocks, interceptores, escrituras de catálogo/ventas ni cambios de cookies.

### Cobertura ejecutada

- Inicio: resumen contra oráculo SQL, cuatro gráficas, `method=CASH` en URL y recarga; `/cash-sessions/current` conserva el mismo `id` antes/después del cambio de periodo.
- Ventas: selector importe/tickets/unidades, 24 intervalos horarios, cambio a día con una fila, totales conciliados y ticket reimpreso sin escrituras.
- Productos: ranking top 5 contra SQL y Sin movimiento con universo del backend.
- Categorías: participación contra denominador, IDs, nombres y totales SQL.
- CSV: ventas en rango amplio con más de una página visible y las cuatro exportaciones analíticas.
- Permisos: ADMINISTRADOR 200; CAJERO y PREPARACIÓN 403; anónimo 401.
- Electron: `/terminal` con `terminalOnly`, sin `require`, y navegación administrativa real tras login.

### Comandos y resultados

| Comando | Resultado |
| --- | --- |
| `npm.cmd run test:e2e:live -- dashboard-da2-acceptance.spec.ts` | **6/6 aprobadas** |
| `npm.cmd run lint` | OK |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run test` | **895 pruebas / 70 archivos** |
| `npm.cmd run test:e2e` | **124/124** |
| `npm.cmd run build` | OK |
| `git diff --check` | OK |

### Limitaciones

- Dataset local sintético/autorizado; no acredita producción.
- No se indujeron 429/503, DTO inválido live, expiración/refresh ni caos.
- Las suites live históricas E1/E2 no se ejecutan con el manifiesto DA2-14.
- No se empaquetó ni desplegó Electron.

### Revisión y aceptación

- Revisión técnica independiente: **pendiente**.
- Revisión visual independiente: **pendiente**.
- Aceptación humana final: **pendiente**. La corrida automática no la sustituye.

