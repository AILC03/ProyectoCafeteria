# Tasks — DA-002

- Fecha: 2026-11-28.
- Estado: **backlog aprobado por el responsable el 2026-11-28**; ejecución autorizada en secuencia, una tarea a la vez. DA2-00 aprobada; DA2-01 a DA2-12 implementadas y DA2-13 con verificación automática completa. Revisión independiente y aceptación humana pendientes según [validation.md](validation.md). DA2-14 requiere entorno live autorizado.
- Fuentes: [spec.md](spec.md) y [plan.md](plan.md), aprobados por el responsable en esta conversación.
- Encargo actual: redactar tareas; no implementar, ejecutar verificaciones de runtime ni crear commits.

## Reglas de ejecución

1. Aprobar este backlog y seleccionar expresamente una tarea antes de comenzar. La aprobación documental no autoriza ejecución en bloque. Una tarea a la vez, salvo encargo explícito de otra secuencia/coordinación.
2. Mantener reglas, roles, contratos, CSV y protección ante resultados inciertos. Sin dependencias, polling, endpoints, migraciones o cambios backend por extensión.
3. Revisar Git antes de editar; conservar cambios ajenos y traslados documentales existentes. Archivos esperados son orientativos, no autorización de refactorización general.
4. Confirmar autor y revisor independiente antes de cada tarea. No hay personas ni agentes asignados automáticamente; delegar requiere autorización aplicable.
5. Cada tarea entrega implementación/pruebas propias y revisión técnica, no solo código feliz. Las tareas visuales requieren `frontend-design`, referencia trazable y aceptación visual humana. Registrar pendientes sin inventar aprobaciones.
6. Cierres y decisiones de DA-002 se registran en `specs/dashboard-admin-002/validation.md` al ejecutar, con referencias cruzadas a DA-001 cuando proceda, sin reescribir sus cierres ni el STATUS de unificación.
7. No retirar un bloque de Inicio antes de verificar su destino. La coexistencia durante las tareas de migración es transitoria; no cumple la aceptación final de Inicio.
8. No commits, push, merge, empaquetado ni despliegue sin encargo propio. Los mensajes de commit de abajo son solo propuestas futuras.

## Verificación común

Todas las rutas `src/`, `e2e/` y `e2e-live/` siguientes son relativas a `frontend/unified/`. Usar Node >=22.13 y <23 conforme al proyecto; no instalar dependencias para ejecutar este backlog por inferencia.

### V-DOC — documentos y alcance

- Revisar diff, archivos nuevos/no rastreados, enlaces, trazabilidad RF/CA y `git diff --check` desde raíz. Revisar contenido de archivos nuevos explícitamente porque el diff normal no los incluye.
- Registrar qué se ejecutó, resultados, omitidos/bloqueados, revisor y aceptación. No se requiere compilar una entrega exclusivamente documental.

### V-FE — cambios de código

Desde `frontend/unified/`:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:e2e
npm.cmd run build
```

- Todas las tareas de código incluyen V-DOC y V-FE. Las pruebas dirigidas se agregan a esta matriz, no la sustituyen silenciosamente.
- Dirigidas Vitest: `npm.cmd run test -- <ruta-del-test>`; Playwright: `npm.cmd run test:e2e -- <archivo.spec.ts>` con archivo real existente/creado en la tarea.
- Verificar descubrimiento y número real de tests: el script E2E permite cero tests, que no acredita cobertura.
- Adaptar las suites existentes cuando cambie la ubicación de un bloque; no borrar sus garantías ni ocultar regresiones hasta la tarea final.

### V-VIS — tareas visuales

- Referencia por superficie con commit base, rol, tema vigente, fixture, reloj y estado; capturas comparables a 1440×900, 1280×800, 768×1024 y 390×844.
- axe WCAG A/AA aplicable, teclado, foco, contraste, zoom 200 %, movimiento reducido y ausencia de overflow global. axe no sustituye revisión manual.
- Capturas con datos simulados identificados y sin secretos. Revisión visual independiente y aprobación humana de la superficie; no actualizar baselines para hacer pasar una diferencia sin revisión.
- Tarea 00 prepara referencias y no requiere aprobación previa de una UI que aún no existe. Las siguientes tareas visuales sí usan esa referencia; variantes no cubiertas se acuerdan antes de reproducirlas.

### V-REAL — aceptación integrada

- Solo API de ensayo autorizada, dataset controlado y estable: `npm.cmd run test:e2e:live` desde `frontend/unified/`.
- Conciliar cifras y CSV con respuestas reales y evidencia de agregados/BD del entorno autorizado cuando sea necesaria; no crear datos en bases de negocio ni inferir exactitud de mocks.
- Conservar traces, vídeo, capturas y HAR desactivados en live conforme a la configuración. No imprimir credenciales, `.env`, tokens ni información privada.
- Si no hay entorno autorizado, dejar aceptación bloqueada, no ejecutar contra otro entorno ni declarar éxito.

## Backlog y dependencias

| ID | Resultado | Depende de |
| --- | --- | --- |
| DA2-00 | Referencia visual y matriz de evidencia | Aprobación de backlog y tarea |
| DA2-01 | Navegación por secciones y contexto validado | 00 |
| DA2-02 | Resumen/filtros reutilizables sin regresión | 01 |
| DA2-03 | Primitivas gráficas exactas y accesibles | 00 |
| DA2-04 | Ventas: Historial administrativo | 01, 02 |
| DA2-05 | Ventas: Analítica y series actualizadas | 03, 04 |
| DA2-06 | Productos: Catálogo, Ranking y Sin movimiento | 01, 02, 03 |
| DA2-07 | Categorías: Catálogo y Participación | 01, 02, 03 |
| DA2-08 | Caja: vistas aisladas sin consultas ocultas | 01 |
| DA2-09 | Inicio: Resumen gráfico y retirada de detalles | 02, 03, 05, 06, 07, 08 |
| DA2-10 | Inicio: vista gráfica Ventas | 09 |
| DA2-11 | Inicio: vista gráfica Productos | 09 |
| DA2-12 | Inicio: vista gráfica Categorías | 09 |
| DA2-13 | Verificación transversal y visual integrada | 10, 11, 12 |
| DA2-14 | Conciliación live, Electron y aceptación final | 13 |

Orden sugerido: **00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12 → 13 → 14**. Las dependencias no autorizan trabajo paralelo ni ejecución automática de la siguiente tarea.

## DA2-00 — Fijar referencia visual y escenarios

- **Objetivo / RF-CA:** convertir las tres imágenes de la conversación y el diseño vigente en una referencia verificable; CA-08/11, sección 8 de spec.
- **Precondiciones:** aprobación de backlog/tarea, autor y revisor confirmados. No necesita referencia previamente aprobada: esta tarea la produce.
- **Alcance / exclusiones:** inventariar estado actual y componer referencia anotada de Inicio y al menos una sección detallada con `frontend-design`; definir variantes de todas las superficies afectadas y fixtures. Sin modificar fuentes, contratos o baselines de aceptación.
- **Archivos esperados:** `specs/dashboard-admin-002/evidence/reference.md`, artefactos sin secretos y `validation.md`; usar harness actual sin introducir tooling nuevo.
- **Criterios:** identificar imágenes/referencia accesible, commit base real, tema/tokens, rol ADMINISTRADOR, reloj, datos y viewports; matriz de estados cero/éxito/error/labels largos/muchas categorías; layout sin copiar paleta oscura; acordar criterio de densidad sin prometer cero scroll universal. Referencia insuficiente queda bloqueada, no aceptada por inferencia.
- **Verificación:** V-DOC; inspección de referencias y capturas disponibles con harness vigente. No presentar wireframes como UI implementada ni fixtures como datos reales.
- **Revisor / aceptación:** independiente de diseño/visual, por confirmar; responsable aprueba referencia y variantes ambiguas.
- **Commit esperado, no autorizado:** `docs(dashboard): define DA-002 visual references`.

## DA2-01 — Navegación por secciones y contexto validado

- **Objetivo / RF-CA:** navegación nativa por URL y estado de filtros seguro; RF-02/09/13/14, CA-04/05/10.
- **Precondiciones:** 00 cerrada; tarea seleccionada; referencia de selector aprobada.
- **Alcance / exclusiones:** implementar parsers/builders de `vista`, filtros compatibles y enlaces segmentados; contexto mínimo en memoria de sesión. Integrar primero en superficies existentes sin enlaces públicos a módulos aún no funcionales. No renderizar placeholders como destinos terminados ni modificar rutas de cajero.
- **Archivos esperados:** `admin/navigation/`, `admin/AdminPage.tsx`, utilidades/tests de URL y sesión, estilos acotados; router solo si necesario.
- **Criterios:** allowlists por espacio, `aria-current`, recarga y Atrás/Adelante; URL explícita prevalece; filtro inválido no consulta; sección inválida se normaliza sin bucles; solo filtros no sensibles en URL; limpiar memoria al salir/cambiar actor; no destruir formularios bloqueados por mutación/resultado incierto; no forzar foco en cada refresh.
- **Verificación:** V-FE + V-VIS del selector; tests unitarios de URL, componentes de navegación y E2E de deep links, sesión y bloqueo de salida. No se requiere montar todas las secciones futuras en esta tarea.
- **Revisor / referencia:** técnico independiente y visual, por confirmar; referencia 00 del selector, mismo tema/fixtures/viewports. Aceptación humana de la adaptación.
- **Commit esperado:** `feat(dashboard): add section navigation and filter context`.

## DA2-02 — Extraer resumen y filtros del periodo

- **Objetivo / RF-CA:** mantener íntegro el bloque de la imagen 1 y hacerlo reutilizable; RF-01/09/10/15, CA-01/06.
- **Precondiciones:** 01 cerrada; referencia del resumen y tarea aprobadas.
- **Alcance / exclusiones:** separar filtros, resumen y presentación sin retirar aún paneles con destino pendiente; reutilizar `periods.ts`, `summaryApi.ts`, formateadores y cliente HTTP.
- **Archivos esperados:** `admin/dashboard/DashboardSummary.tsx`, componentes/hook acotados de resumen/filtros y tests vecinos.
- **Criterios:** conservar Hoy/7/30/personalizado, método, cuatro indicadores, comparaciones, mezcla, nota bruto y timestamp; cambiar filtros descarta respuestas anteriores; base cero muestra Sin comparación; error no se convierte en cero; resumen no vuelve a consultarse por un cambio de `vista` irrelevante. No recalcular promedio/unidades/variaciones.
- **Verificación:** V-FE + V-VIS del bloque; pruebas de cero, enteros grandes, DST, error parcial, refresh y carrera. Mantener tests de paneles aún presentes.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 y primera imagen, commit/fixture/reloj/tema/viewports fijados; aceptación humana del resumen conservado.
- **Commit esperado:** `refactor(dashboard): extract reusable period summary`.

## DA2-03 — Gráficas SVG/CSS y escalado exacto

- **Objetivo / RF-CA:** primitivas de línea, barras y dona accesibles, sin dependencia nueva; RF-04/11, CA-06/07/08.
- **Precondiciones:** 00 cerrada, tarea y referencia de gráficas aprobadas.
- **Alcance / exclusiones:** presentación pura y escalado geométrico desde strings/BigInt; aprovechar código existente. No fetch, endpoints, series de negocio derivadas ni biblioteca gráfica.
- **Archivos esperados:** `admin/charts/`, tests unitarios/componentes y estilos administrativos/importación acotada si necesaria.
- **Criterios:** coordenadas numéricas acotadas sin convertir importes completos/IDs; labels y tabla exactos; barras desde cero; cero sin dona falsa; una muestra visible; datos muy desiguales y nombres largos legibles; leyendas/alternativa accesibles bajo demanda; tooltip no solo hover; muchas categorías sin truncado silencioso ni reordenamiento; movimiento reducido.
- **Verificación:** V-FE y V-VIS mediante harness de prueba, sin ruta de demo en producción; casos grandes superiores a MAX_SAFE_INTEGER, ratios mínimos, base cero, teclado y axe.
- **Revisor / referencia:** técnico independiente con atención a precisión y visual independiente, por confirmar; referencia 00, estados/tema/commit/viewports explícitos y aceptación humana.
- **Commit esperado:** `feat(dashboard): add exact accessible chart primitives`.

## DA2-04 — Integrar Historial en Ventas administrativas

- **Objetivo / RF-CA:** destino real para últimas ventas, ticket y CSV; RF-05/09/12/13, CA-03/05/10.
- **Precondiciones:** 01/02 cerradas, tarea y referencia de Historial aprobadas.
- **Alcance / exclusiones:** crear `/terminal/administracion/ventas` con Historial funcional y activar enlace lateral; extraer tabla/ticket mínimo del historial si conviene. Analítica se añade en 05; no ofrecer una sección aún inexistente. No cambiar semántica UTC del historial operativo.
- **Archivos esperados:** `admin/sales/`, `AdminPage.tsx`, piezas mínimas en `history/`/`sales/`, integración `admin/downloads/`, pruebas.
- **Criterios:** Historial por defecto, ventas más recientes primero (`order=desc`) y fechas administrativas Tijuana; una tabla paginada, no otra tabla duplicada de cinco filas; cursor opaco, filtros/retorno coherentes; detalle de orden y ticket autorizado, sin cobro/nuevo acceso; CSV completo con filtros actuales y límites; ruta operativa y permisos de cajero intactos.
- **Verificación:** V-FE + V-VIS; E2E de ambas rutas, filtros, paginación, ticket/orden, CSV y roles. La conciliación real final corresponde a 14, no se declara aquí por mocks.
- **Revisor / referencia:** técnico y visual independientes, por confirmar; referencia 00 del módulo/estados, viewports y aceptación humana.
- **Commit esperado:** `feat(dashboard): integrate administrative sales history`.

## DA2-05 — Integrar y actualizar Analítica de Ventas

- **Objetivo / RF-CA:** trasladar series a Ventas con métricas y datos bajo demanda; RF-04/05/09–12/14/15, CA-03/04/06/07.
- **Precondiciones:** 03/04 cerradas; tarea/referencia de Analítica aprobadas.
- **Alcance / exclusiones:** añadir sección Analítica funcional; separar consulta/presentación de series para reutilización ejecutiva. No agregación de múltiples días por hora del reloj ni nueva semántica de demanda.
- **Archivos esperados:** `admin/sales/`, `analytics/SalesSeries.tsx`, pruebas y piezas de presentación extraídas; `seriesApi.ts` solo ajustes internos compatibles necesarios.
- **Criterios:** selector importe/tickets/unidades y Hora/Día según límites vigentes; una fuente por combinación; buckets cero/parciales y DST diferenciados; alternativa exacta plegada; CSV con mismos filtros/granularidad; no consulta de historial oculto; refresh solo sección activa; carga/error independientes y cancelación.
- **Verificación:** V-FE + V-VIS; tests de máximo horario, fallback diario, hora repetida, errores síncronos/DTO inválido, alternancia Historial/Analítica, llamadas y CSV.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; referencia 00 Analítica y composición de 03, fixtures/viewports/tema/commit y aceptación humana.
- **Commit esperado:** `feat(dashboard): integrate sales analytics sections`.

## DA2-06 — Integrar Ranking y Sin movimiento en Productos

- **Objetivo / RF-CA:** espacio de Productos con Catálogo/Ranking/Sin movimiento; RF-06/09–14, CA-03/04/06/07.
- **Precondiciones:** 01/02/03 cerradas; tarea y referencia de Productos aprobadas.
- **Alcance / exclusiones:** envolver CRUD vigente y montar analítica correspondiente; separar representación de ranking para Inicio. Sin reescritura del CRUD de personal/grupos/valores ni inventario nuevo.
- **Archivos esperados:** `AdminPage.tsx`, wrapper de Productos/extracción mínima de `Collection`, `analytics/ProductRanking.tsx`, `NoMovementProducts.tsx`, tests/estilos acotados.
- **Criterios:** Catálogo inicial; Ranking por unidades/importe, dirección y top 5/10/20; bottom excluye ceros; orden/totales/truncamiento del servidor; Sin movimiento conserva universo, conteo, disponibilidad, alta, cursor y CSV; no dona inventada vendidos/no vendidos. Solo sección activa consulta; altas rápidas, imágenes/opciones y bloqueo de escrituras inciertas se conservan.
- **Verificación:** V-FE + V-VIS de las tres secciones; E2E CRUD y transiciones, empates/inactivos, cursor, CSV y conteo de llamadas. No retirar de Inicio antes de 09.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 Productos/estados, cuatro viewports y aceptación humana.
- **Commit esperado:** `feat(dashboard): organize product management and analytics`.

## DA2-07 — Integrar Participación en Categorías

- **Objetivo / RF-CA:** Catálogo/Participación con dona, barras y detalle accesible; RF-07/09–14, CA-03/04/06/07.
- **Precondiciones:** 01/02/03 cerradas; tarea/referencia de Categorías aprobadas.
- **Alcance / exclusiones:** envolver CRUD, separar lectura de presentación de categorías y compartir un DTO por métrica. No top N nuevo, recálculo de porcentajes ni cambio de clasificación histórica.
- **Archivos esperados:** wrapper Categorías/`AdminPage.tsx`, `analytics/CategoryParticipation.tsx`, componentes extraídos, tests/estilos.
- **Criterios:** Catálogo inicial y restricciones de baja intactas; Participación por unidades/importe; mismo dataset para dona y barras; denominador, categorías inactivas con movimiento y advertencia de clasificación vigente visibles; sin base no sugiere participación; todas las categorías accesibles sin N+1/truncado ni forzar porcentajes a 100; CSV consistente.
- **Verificación:** V-FE + V-VIS; catálogo/reglas, llamadas por sección, muchas categorías, nombres largos, cero/sin base, DTO inválido y CSV.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 Categorías y primitivas 03 con fixture/tema/commit/viewports, aceptación humana.
- **Commit esperado:** `feat(dashboard): integrate category participation views`.

## DA2-08 — Aislar Historial y Caja del turno

- **Objetivo / RF-CA:** integrar caja actual sin consultas a vista oculta; RF-08/10/13/14, CA-03/04/10.
- **Precondiciones:** 01 cerrada; tarea y referencia Caja aprobadas.
- **Alcance / exclusiones:** sincronizar `vista` y separar efectos/componentes del historial y turno. Reutilizar `CashSessionPanel`; sin nuevas acciones, gráficas históricas, cambios de permisos ni formularios duplicados.
- **Archivos esperados:** `cash/AdminCashPage.tsx`, componentes extraídos, tests y selector/estilos.
- **Criterios:** Historial sigue siendo entrada; solo la vista activa consulta; Caja del turno muestra responsable, fondo inicial, ventas efectivo y esperado sin confundir saldo; filtros analíticos no afectan caja actual; apertura/cierre y cierre ajeno conservan permisos/motivo; error no se muestra como caja cerrada; bloqueo ante resultado incierto no se elude cambiando sección.
- **Verificación:** V-FE + V-VIS; historial/turno, deep links, caja abierta/cerrada/ajena, error, filtros, llamadas y regresión de mutaciones existentes con mocks, sin operar sobre caja real.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 Caja/estados/viewports y aceptación humana.
- **Commit esperado:** `refactor(dashboard): isolate cash section lifecycles`.

## DA2-09 — Inicio ejecutivo: Resumen y retirada de detalles

- **Objetivo / RF-CA:** sustituir la página larga por Resumen gráfico sin perder destinos; RF-01–04/09–11/13–15, CA-01–08.
- **Precondiciones:** 02/03/05/06/07/08 cerradas y destinos verificados; tarea y composición Inicio aprobadas.
- **Alcance / exclusiones:** conservar bloque resumen y montar cuatro gráficas de Resumen; retirar paneles completos de series, ranking, sin movimiento, categorías, últimas ventas y caja de Inicio. No retirar adaptadores/CSV reutilizados ni activar otras vistas aún no integradas.
- **Archivos esperados:** `dashboard/DashboardSummary.tsx`, vistas/orquestación Inicio, estilos, pruebas `dashboard-*` afectadas.
- **Criterios:** línea ventas, dona pagos, top 5 unidades y barras categorías importe; summary compartido, una consulta por recurso requerido; ninguna consulta a caja/lista de ventas/sin movimiento desde Inicio; errores independientes/timestamps reales; actualizar refresca resumen y gráficas activas; enlaces van a destinos con filtros compatibles; tabla exacta bajo demanda, no detalles extensos permanentes.
- **Verificación:** V-FE + V-VIS de Inicio; llamadas/abort/respuesta tardía, filtros, cero/errores, actualización, detalle y conservación completa del bloque imagen 1. Actualizar en esta misma tarea expectativas antiguas de ubicación, manteniendo cobertura en destino.
- **Revisor / referencia:** técnico y visual independientes, por confirmar; 00 Inicio/Resumen, tema/reloj/fixture/commit y cuatro viewports; aceptación humana del nuevo Inicio.
- **Commit esperado:** `feat(dashboard): replace home details with executive charts`.

## DA2-10 — Inicio: vista gráfica Ventas

- **Objetivo / RF-CA:** ampliar Inicio con evolución, actividad y comparación; RF-02/04/09–11/13–15, CA-02/04–08.
- **Precondiciones:** 09 cerrada; tarea/referencia aprobadas.
- **Alcance / exclusiones:** activar `vista=ventas` y sus tres gráficas; sin copiar módulo Historial ni inventar demanda por cliente.
- **Archivos esperados:** vista Ventas de Inicio, orquestación y adaptadores de presentación, tests.
- **Criterios:** evolución con selector importe/tickets/unidades; actividad de tickets por hora válida o día con explicación; comparación actual/anterior de una métrica usando valores backend; deduplicar series coincidentes; no refetch de summary solo por cambiar vista; no mezclar unidades/ejes; ceros, horas repetidas y parciales correctos; enlace a Analítica con filtros/granularidad compatibles.
- **Verificación:** V-FE + V-VIS; llamadas con series iguales/distintas, límites horarios, carrera al cambiar vista y datos exactos de comparación.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 vista Ventas, cuatro viewports, fixture/tema/reloj/commit y aceptación humana.
- **Commit esperado:** `feat(dashboard): add home sales chart view`.

## DA2-11 — Inicio: vista gráfica Productos

- **Objetivo / RF-CA:** mostrar más/menos vendidos sin tablas operativas; RF-02/04/09–11/13–15, CA-02/04–08.
- **Precondiciones:** 09 cerrada; tarea/referencia aprobadas.
- **Alcance / exclusiones:** activar `vista=productos`, dos gráficas con controles compatibles; sin consultar catálogo completo ni Sin movimiento para fabricar proporciones.
- **Archivos esperados:** vista Productos Inicio, composición de ranking, pruebas/estilos mínimos.
- **Criterios:** barras top/bottom por unidades/importe y top 5/10/20; dos consultas diferenciadas por dirección; conservar orden/totales del backend y excluir ceros de bottom; estados independientes; enlace a Ranking con filtros/métrica/top/dirección; respuesta de vista abandonada no afecta Inicio.
- **Verificación:** V-FE + V-VIS; empates, ceros, dataset truncado, nombres largos, enteros grandes, errores parciales, cambio de métrica/top y conteo de llamadas.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 vista Productos, cuatro viewports, fixture/tema/reloj/commit y aceptación humana.
- **Commit esperado:** `feat(dashboard): add home product ranking view`.

## DA2-12 — Inicio: vista gráfica Categorías

- **Objetivo / RF-CA:** visualizar distribución y comparación desde una respuesta completa; RF-02/04/09–11/13–15, CA-02/04–08.
- **Precondiciones:** 09 cerrada; tarea/referencia aprobadas.
- **Alcance / exclusiones:** activar `vista=categorias` con dona/barras por unidades/importe; sin copiar formulario CRUD ni inventar top/otras categorías.
- **Archivos esperados:** vista Categorías Inicio, composición compartida con Participación, tests/estilos mínimos.
- **Criterios:** una consulta por filtro/métrica para ambas gráficas; porcentajes/denominador exactos y advertencia vigente; todas las categorías accesibles aunque leyenda se pagine localmente; base cero vacía/sin base; enlace a Participación preserva filtros/métrica; estados y timestamp veraces.
- **Verificación:** V-FE + V-VIS; muchas categorías, residuo de redondeo, una categoría, base cero, error, carrera y ausencia de consultas duplicadas.
- **Revisor / referencia:** técnico/visual independientes, por confirmar; 00 vista Categorías, cuatro viewports, fixture/tema/reloj/commit y aceptación humana.
- **Commit esperado:** `feat(dashboard): add home category chart view`.

## DA2-13 — Verificación transversal y visual integrada

- **Objetivo / RF-CA:** acreditar navegación, precisión visual, privacidad y regresión de todas las superficies; RF-01–15, CA-01–08/10/11 en su alcance frontend.
- **Precondiciones:** 10/11/12 cerradas y tareas anteriores revisadas; entorno simulado/fixtures y referencias trazables aprobados; tarea seleccionada.
- **Alcance / exclusiones:** pruebas E2E/componentes integradas, axe y evidencia visual. Correcciones pequeñas de test son parte del alcance; defectos de fuente se devuelven a la tarea responsable y se revisan de nuevo, sin convertir esta tarea en refactorización general.
- **Archivos esperados:** suites `e2e/dashboard-*` existentes/adaptadas y nuevas de secciones/Inicio, tests vecinos, `evidence/`, `validation.md`.
- **Criterios:** matriz RF/CA cubierta con resultados reales; URL/recarga/Atrás/Adelante y limpieza entre actores; solo sección activa consulta; resumen no desaparece al cambiar vista; CRUD, tickets y cinco CSV mantienen cobertura; 401/403/429, DTO inválido, cero, DST/grandes enteros/errores parciales; teclado/axe/foco/zoom/reflow; comparación de capturas sin aceptar automáticamente diferencias.
- **Verificación:** V-DOC + V-FE + V-VIS completa, incluyendo regresión de las rutas de cajero/preparación/cliente y límites de las pruebas simuladas.
- **Revisor / referencia:** revisión técnica y visual independientes, por confirmar; referencias y composiciones aceptadas 00–12, snapshots identificados por commit/fixture/reloj/tema/viewports. Aceptación visual humana de integración, no de API real.
- **Commit esperado:** `test(dashboard): verify DA-002 navigation and visual integration`.

## DA2-14 — Conciliación live, Electron y aceptación final

- **Objetivo / RF-CA:** completar CA-09/10/11 y confirmar todos los criterios sin confundir mocks con operación real.
- **Precondiciones:** 13 cerrada; backend/dataset de ensayo autorizado y estable, cuentas de roles de prueba, origen Electron permitido y tarea seleccionada. Sin estos recursos, marcar bloqueada.
- **Alcance / exclusiones:** adaptar pruebas live al nuevo recorrido, conciliar gráficas/resumen/CSV y verificar wrapper Electron; sin despliegue, proveedores, empaquetado, migraciones ni escrituras en datos de negocio.
- **Archivos esperados:** `e2e-live/dashboard-*` y pruebas nuevas necesarias, `validation.md` y evidencia saneada; no habilitar capturas/traces en live.
- **Criterios:** resumen y datos de gráficas coinciden con DTO/valores agregados del conjunto estable; CSV de ventas incluye varias páginas y las cuatro capacidades analíticas mantienen filtros/valores; permisos negativos reales; tickets no cobran; filtro periodo no cambia caja actual; rutas/navegación/aislamiento Electron funcionan; timestamp no se presenta como snapshot compartido; revisión independiente y aceptación final humana explícitas. Cualquier requisito no comprobado queda pendiente, no aprobado.
- **Verificación:** V-DOC + V-REAL; V-FE si se adaptan suites/código de prueba. `npm.cmd run electron:dev` en entorno autorizado y comprobación manual documentada de arranque/rutas/origen/aislamiento. No inferir HTTPS/distribución a partir de build.
- **Revisor / referencia:** revisor independiente de integración y responsable humano, por confirmar; capturas visuales saneadas de 13 y evidencia live sin secretos. Registrar resultados/limitaciones por criterio y distinguir revisión técnica de aceptación humana.
- **Commit esperado:** `test(dashboard): validate live DA-002 acceptance`.

## Puerta siguiente

Este documento está **propuesto**, no ejecutado. El siguiente paso es revisar/aprobar el backlog y seleccionar **DA2-00** para iniciar, confirmando autor/revisor. No crear referencias, evidencia, validaciones de runtime ni código antes de esa autorización.
