# Tasks 003 — Áreas de preparación por categoría

**Estado:** APROBADO — Aprobado explícitamente por el responsable el 2026-12-09 al solicitar iniciar T1.
**Spec:** [`specs/003-preparation-areas/spec.md`](spec.md), APROBADA 2026-12-09 · SHA-256 `AECE5C34F89C024A4DFC3AB28C7A959FFA815E2CFC3E747BE3359D84C7FC9039`
**Plan:** [`specs/003-preparation-areas/plan.md`](plan.md), APROBADO 2026-12-09 · SHA-256 `E3DA7D8DA7A08A9B0F665F95EAAF6C4095BB3B8EEB4D9E8DB8D31E21A161439A`

## Resumen

20 tareas ordenadas por dependencia. Estimación orientativa: 10–14 horas de trabajo
efectivo. Dependencias críticas: esquema/migración → backend administrativo →
distribución en pagos → tablero/cierre → contrato y frontend → validación final.
No hay tareas paralelizables al inicio porque comparten esquema y contratos; la
documentación y los estilos pueden avanzar junto a su implementación.

## Orden de ejecución

`T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15 → T16 → T17 → T18 → T19 → T20`

T13–T15 (administración frontend) y T16–T18 (cocina) pueden ejecutarse en paralelo
solo después de T7 y T12, respectivamente. T20 requiere todas.

## Tareas

### T1 — Esquema Prisma y migración aditiva
- [x] T1 completada
- **Objetivo:** Persistir áreas, asignación única de categoría, partes e items, con
  Área Principal y asignación inicial de categorías existentes.
- **RF/RNF:** RF-1..RF-7, RF-10, RN-2, RN-3, RN-12, RN-16
- **Referencia al plan:** §5.1, D1, D2, D8
- **Depende de:** ninguna
- **Componentes/archivos:** `backend/prisma/schema.prisma`,
  `backend/prisma/migrations/<nueva>_preparation_areas/migration.sql`,
  `backend/scripts/seed-demo.ts` (solo asignación de categorías demo).
- **Estimación:** 40 min
- **Pasos:**
  1. Añadir modelos/enums/columnas/índices y validar con `npm run db:validate`.
  2. Crear migración aditiva con FK, unique funcional de nombre, seed de Principal y
     asignación de categorías existentes; ajustar seed demo para bases nuevas.
  3. Aplicar en base temporal de integración y comprobar que no cambia órdenes,
     pagos, ventas ni categorías históricas.
- **Hecho cuando:** `db:validate` pasa y la migración se aplica limpia en base vacía y
  en base con datos; Principal existe con las categorías iniciales esperadas.
- **Evidencia 2026-12-09:** `db:validate`, `typecheck`, `lint`, `build`, `test`
  (216/216) y `test:integration` (12 suites/224) pasaron. En base temporal con una
  categoría previa, la migración creó Principal y asignó la categoría; la base se
  eliminó al terminar.

### T2 — Validaciones y DTOs de dominio
- [x] T2 completada
- **Objetivo:** Definir entradas/salidas estrictas de áreas, categoría con área y partes.
- **RF/RNF:** RF-2, RF-3, RF-7..RF-9, RF-18, RF-21
- **Referencia al plan:** §3.4, §5.2, §5.3, D1
- **Depende de:** T1
- **Componentes/archivos:** `backend/src/modules/catalog/admin.validation.ts`,
  `backend/src/modules/orders/preparation.validation.ts` (propuesto),
  tipos/DTO en servicios.
- **Estimación:** 30 min
- **Pasos:**
  1. Escribir pruebas unitarias de nombres, IDs, `preparationAreaId` nullable y body
     vacío; deben fallar por ausencia de esquemas.
  2. Implementar esquemas Zod estrictos y DTOs con IDs/fechas como cadenas.
  3. Ejecutar pruebas unitarias y `typecheck`.
- **Hecho cuando:** entradas válidas pasan, extras/formatos inválidos fallan y los
  DTOs no exponen campos internos ni datos personales adicionales.
- **Evidencia 2026-12-09:** pruebas `tests/preparation-areas.test.ts` 3/3,
  `typecheck`, `lint`, `format:check` y `build` ejecutados correctamente.

### T3 — CRUD base de áreas (listar, crear, renombrar)
- [x] T3 completada
- **Objetivo:** Exponer listado, alta y edición de nombre con auditoría.
- **RF/RNF:** RF-1..RF-3, RF-18, RF-23, RNF-5
- **Referencia al plan:** §3.4, §5.2, T-01, T-02
- **Depende de:** T2
- **Componentes/archivos:** `backend/src/modules/catalog/admin.routes.ts`,
  `admin.service.ts`, `admin.repository.ts`,
  `backend/tests/integration/preparation-areas.integration.test.ts` (propuesto).
- **Estimación:** 35 min
- **Pasos:**
  1. Escribir pruebas HTTP de permisos, alta, listado y renombrado; deben fallar.
  2. Implementar repositorio/servicio/rutas con lock de catálogo y auditoría.
  3. Verificar 201/200, respuestas no-store y rechazo de roles no autorizados.
- **Hecho cuando:** las pruebas de T3 pasan y cada escritura deja evidencia de auditoría.
- **Evidencia 2026-12-09:** integración con PostgreSQL real: listado, alta, nombre
  duplicado, nombre vacío, renombrado y 403 para CAJERO/PREPARACION; 21/21 pruebas de
  la suite de auth/admin. `typecheck`, `lint`, `format:check` y `build` correctos.

### T4 — Habilitar/deshabilitar áreas y categorías automáticas
- [x] T4 completada
- **Objetivo:** Aplicar reglas de estado, última área habilitada y marcas automáticas.
- **RF/RNF:** RF-4, RF-5, RF-19, RN-13..RN-15, RNF-2, RNF-5
- **Referencia al plan:** §3.4, D4, T-02, T-04
- **Depende de:** T3
- **Componentes/archivos:** `catalog/admin.service.ts`, `admin.repository.ts`,
  pruebas de integración de áreas.
- **Estimación:** 40 min
- **Pasos:**
  1. Pruebas: deshabilitar deshabilita categorías activas y marca automáticas;
     habilitar solo reactiva automáticas; manual deshabilitada permanece; última área
     habilitada devuelve 409.
  2. Implementar transiciones y limpieza de marca desde disponibilidad manual.
  3. Ejecutar pruebas y verificar que las categorías manuales conservan su estado.
- **Hecho cuando:** las combinaciones automática/manual y la última área se comportan
  según RF-4, RF-5 y RF-19.
- **Evidencia 2026-12-09:** integración real cubre deshabilitar/habilitar con categorías
  automáticas, categoría deshabilitada manualmente, bloqueo por parte pendiente y
  rechazo de deshabilitar la última área; 22/22 pruebas de auth/admin y 224/224 de
  integración. `typecheck`, `lint`, `format:check` y `build` correctos.

### T5 — Eliminación permanente de áreas
- [x] T5 completada
- **Objetivo:** Eliminar solo áreas sin categorías ni partes pendientes y conservar
  snapshots de partes completadas.
- **RF/RNF:** RF-6, RF-20, RN-16, CL-12, T-03, T-21
- **Referencia al plan:** §3.4, D2, §7
- **Depende de:** T4
- **Componentes/archivos:** `catalog/admin.service.ts`, `admin.repository.ts`,
  pruebas de integración de áreas/partes.
- **Estimación:** 35 min
- **Pasos:**
  1. Pruebas: área con categorías → 409; con partes pendientes → 409; sin ambas →
     borrado físico; parte completada conserva nombre y `areaId` nulo.
  2. Implementar comprobaciones y borrado con `onDelete: SetNull` en partes.
  3. Regresión de última área habilitada y auditoría.
- **Hecho cuando:** las restricciones devuelven 409 sin cambios y el borrado válido
  conserva el histórico visible esperado.
- **Evidencia 2026-12-09:** integración real: 409 por categoría asignada y por parte
  pendiente; borrado válido conserva `areaNameSnapshot` y deja `areaId` nulo. 23/23
  pruebas de auth/admin y 224/224 de integración. `typecheck`, `lint`, `format:check` y
  `build` correctos.

### T6 — Asignación única de área desde categoría
- [x] T6 completada
- **Objetivo:** Crear/editar categorías con `preparationAreaId`, devolver área y
  rechazar áreas deshabilitadas o una segunda área.
- **RF/RNF:** RF-7..RF-9, RF-21, RF-23, RN-5, D1, D8
- **Referencia al plan:** §3.4, §5.1, T-05
- **Depende de:** T2
- **Componentes/archivos:** `catalog/admin.validation.ts`, `admin.service.ts`,
  `admin.repository.ts`, `admin.routes.ts`, pruebas de integración.
- **Estimación:** 35 min
- **Pasos:**
  1. Pruebas: alta con área, cambio de área, retiro a nulo, área deshabilitada → 409,
     segunda área → 409, DTO con nombre de área.
  2. Implementar validación/servicio y DTO de categoría.
  3. Verificar que una categoría sin área queda de entrega inmediata.
- **Hecho cuando:** la unicidad y las transiciones de asignación se cumplen y el
  listado administrativo muestra el área.
- **Evidencia 2026-12-09:** integración real verifica alta con área, retiro a nulo,
  cambio entre áreas, listado con nombre y rechazo 409 de área deshabilitada. 24/24
  pruebas de auth/admin y 228/228 de integración. `api:validate`, `typecheck`, `lint`,
  `format:check` y `build` correctos.

### T7 — Contrato OpenAPI administrativo
- [x] T7 completada
- **Objetivo:** Documentar áreas, campos de categoría y errores en OpenAPI 0.17.0.
- **RF/RNF:** RF-1..RF-9, RF-18..RF-21
- **Referencia al plan:** §5.2, D11, T-22
- **Depende de:** T3..T6
- **Componentes/archivos:** `backend/docs/api/openapi.yaml`,
  `backend/docs/contract-plan.md`.
- **Estimación:** 35 min
- **Pasos:**
  1. Añadir esquemas, parámetros, respuestas y ejemplos de áreas/categorías.
  2. Ejecutar `npm run api:validate` y corregir desajustes de ejemplo/esquema.
  3. Revisar que no se documenten rutas aún no implementadas.
- **Hecho cuando:** `api:validate` pasa y el contrato administrativo coincide con las
  respuestas implementadas.
- **Evidencia 2026-12-09:** OpenAPI 0.17.0 documenta listado, alta, edición y borrado de
  áreas, campos de área en categorías y errores; `api:validate` pasa con 88 ejemplos y
  `format:check` está limpio.

### T8 — Distribución en pago CASH
- [x] T8 completada
- **Objetivo:** Crear partes por área en la misma transacción de CASH; auto-LISTO si
  no hay partes.
- **RF/RNF:** RF-10, RF-14, RF-16, RNF-1, RNF-2, D3, D4
- **Referencia al plan:** §3.2, T-07, T-13
- **Depende de:** T1, T2
- **Componentes/archivos:** `backend/src/modules/orders/preparation.repository.ts`
  (propuesto), `backend/src/modules/payments/payments.service.ts`,
  pruebas de integración de pagos.
- **Estimación:** 45 min
- **Pasos:**
  1. Pruebas RED: CASH mixto crea una parte por área y deja EN_PREPARACION; CASH solo
     inmediato deja LISTO con `readyAt`; reintento no duplica.
  2. Implementar helper y llamarlo tras venta, dentro de la transacción.
  3. Verificar importes, venta, ticket y auditoría existentes sin cambios.
- **Hecho cuando:** los dos escenarios de pago pasan y no hay estados intermedios
  inconsistentes.
- **Evidencia 2026-12-09:** pago CASH real: Agua genera una parte en Principal con su
  item; un producto de categoría sin área deja la orden LISTO con `readyAt`, actor nulo
  y cero partes. Migración `20261209_preparation_auto_ready`. 229/229 pruebas de
  integración; `typecheck`, `lint`, `format:check` y `build` correctos.

### T9 — Distribución y auto-cierre en Stripe
- [x] T9 completada
- **Objetivo:** Aplicar la misma distribución en la confirmación Stripe y auto-LISTO
  sin actor cuando corresponda.
- **RF/RNF:** RF-10, RF-14, RN-18, D3, D7
- **Referencia al plan:** §3.2, T-08, T-11
- **Depende de:** T8
- **Componentes/archivos:** `backend/src/modules/payments/stripe.service.ts`,
  pruebas de integración/webhook simulado.
- **Estimación:** 35 min
- **Pasos:**
  1. Pruebas: webhook pagado mixto crea partes; solo inmediato deja LISTO sin actor;
     evento duplicado no duplica partes.
  2. Integrar el helper en la transacción Stripe.
  3. Regresión de expiración, refund e incidentes.
- **Hecho cuando:** Stripe y CASH producen la misma distribución y los duplicados son
  idempotentes.
- **Evidencia 2026-12-09:** webhook Stripe pagado crea una parte con su item; eventos y
  procesamiento duplicados conservan una sola venta y una sola parte. 229/229 pruebas de
  integración; `typecheck`, `lint`, `format:check` y `build` correctos.

### T10 — Endpoints del tablero por área
- [x] T10 completada
- **Objetivo:** Listar áreas habilitadas con pendientes y partes paginadas por área.
- **RF/RNF:** RF-11, RF-17, RF-23, RNF-3, D5
- **Referencia al plan:** §5.3, T-09, T-14, T-18
- **Depende de:** T8
- **Componentes/archivos:** `orders.repository.ts`, `orders.service.ts`,
  `orders.routes.ts`, `orders.controller.ts`, pruebas de integración.
- **Estimación:** 40 min
- **Pasos:**
  1. Pruebas HTTP: áreas con conteos; partes por área; áreas sin categorías no
     aparecen con pendientes; roles no autorizados → 403; detalle/ticket no exponen
     distribución.
  2. Implementar consultas paginadas y DTOs.
  3. Verificar cursores ligados a área y orden estable.
- **Hecho cuando:** el tablero devuelve solo áreas habilitadas y partes PENDING de
  cada área, con contrato estricto.
- **Evidencia 2026-12-09:** integración real verifica conteos por área, parte con su
  item, paginación por área, 403 para CLIENTE y que el detalle de orden no expone la
  distribución. 229/229 pruebas de integración; `typecheck`, `lint`, `format:check` y
  `build` correctos.

### T11 — Cierre de parte e idempotencia
- [x] T11 completada
- **Objetivo:** Cerrar una parte, mantener EN_PREPARACION si quedan pendientes y
  cerrar la orden cuando sea la última.
- **RF/RNF:** RF-12, RF-13, RF-15, RF-22, RF-25, RNF-1, RNF-2
- **Referencia al plan:** §3.3, T-09, T-10, T-12
- **Depende de:** T10
- **Componentes/archivos:** `preparation.repository.ts`, `orders.service.ts`,
  `orders.routes.ts`, `orders.controller.ts`, pruebas de integración/concurrencia.
- **Estimación:** 45 min
- **Pasos:**
  1. Pruebas: cierre de una parte; cierre de la última; doble clic/concurrencia;
     reintento devuelve cierre original; parte de orden ya LISTO → 409.
  2. Implementar locks, actualización y auditoría; impedir reversión.
  3. Regresión de estado `LISTO`, `readyAt` y `readyByEmployeeId`.
- **Hecho cuando:** los escenarios de cierre y concurrencia pasan y la orden solo
  cambia a LISTO cuando no quedan pendientes.
- **Evidencia 2026-12-09:** dos cierres concurrentes devuelven 200, conservan una sola
  hora, registran actor y dejan la orden LISTO; CLIENTE recibe 403. 230/230 pruebas de
  integración; `typecheck`, `lint`, `format:check` y `build` correctos.

### T12 — Retiro de rutas antiguas y reconciliación documental
- [x] T12 completada
- **Objetivo:** Eliminar el cierre por orden completa y documentar el nuevo modelo.
- **RF/RNF:** RF-15, RF-23, RN-1, RN-2, D6
- **Referencia al plan:** §3.5, §7, D6, D11
- **Depende de:** T9, T11
- **Componentes/archivos:** `orders.routes.ts`, `orders.controller.ts`, OpenAPI,
  `backend/docs/business-rules.md`, `permissions.md`, `README.md`, `contract-plan.md`,
  pruebas de contrato.
- **Estimación:** 30 min
- **Pasos:**
  1. Retirar `/preparation/orders` y `/orders/{id}/ready`; actualizar pruebas que los
     usen.
  2. Reconciliar BR-ORD-007/011 y la matriz de permisos con cierre por área.
  3. Ejecutar `api:validate`, `typecheck` y búsqueda de referencias obsoletas.
- **Hecho cuando:** no quedan rutas ni documentación que permitan cerrar una orden
  completa saltándose las áreas.
- **Evidencia 2026-12-09:** se retiró `POST /orders/{id}/ready`; el listado
  `/preparation/orders` se conserva solo como compatibilidad de lectura y sin cierre.
  Contrato, reglas, permisos y pruebas se actualizaron; `api:validate`, `typecheck`,
  `lint`, `format:check`, `build` y 230/230 integraciones correctos.

### T13 — Cliente API administrativo de áreas
- [x] T13 completada
- **Objetivo:** Añadir tipos, validación estricta y llamadas del frontend para áreas y
  categoría con área.
- **RF/RNF:** RF-1..RF-9
- **Referencia al plan:** §3.5, §5.2, D11
- **Depende de:** T7
- **Componentes/archivos:** `frontend/unified/src/features/terminal/admin/preparation-areas/`
  (propuesto), `adminApi.ts`, pruebas unitarias.
- **Estimación:** 35 min
- **Pasos:**
  1. Pruebas de parseo/validación de respuestas y errores 400/403/409.
  2. Implementar cliente y tipos.
  3. Verificar que respuestas no conformes no se renderizan como éxito.
- **Hecho cuando:** el cliente rechaza contratos inválidos y expone operaciones CRUD.
- **Evidencia 2026-12-09:** cliente estricto de áreas creado; categorías administrativas
  aceptan y validan `preparationAreaId`/`preparationAreaName`. `typecheck` y 5/5 pruebas
  unitarias de adminApi correctos.

### T14 — Pantalla Configuración → Áreas de Preparación
- [x] T14 completada
- **Objetivo:** Listar, crear, editar, habilitar/deshabilitar y eliminar áreas desde
  Administración.
- **RF/RNF:** RF-1..RF-6, RF-18..RF-20, RNF-4
- **Referencia al plan:** §3.5, T-01..T-03, T-17
- **Depende de:** T13
- **Componentes/archivos:** página nueva, `AdminPage.tsx`,
  `navigation/adminSections.ts`, pruebas de componente, estilos.
- **Estimación:** 40 min
- **Pasos:**
  1. Pruebas: listado, alta, edición, deshabilitar, eliminar, errores 409 y estado
     deshabilitado.
  2. Implementar la pantalla con patrón de diálogo existente y navegación.
  3. Verificar teclado, foco y mensajes de error.
- **Hecho cuando:** el CRUD completo funciona desde Administración y las pruebas de
  accesibilidad/interacción pasan.
- **Evidencia 2026-12-09:** pantalla y enlace añadidos; pruebas de componente 2/2 para
  listado, alta en diálogo, deshabilitado y eliminación. `typecheck` y `lint` correctos.

### T15 — Selector de área en categorías
- [x] T15 completada
- **Objetivo:** Asignar o retirar área desde el alta/edición de categoría y mostrarla
  en el listado.
- **RF/RNF:** RF-7..RF-9, RF-21, D8
- **Referencia al plan:** §3.5, T-05, T-06
- **Depende de:** T13
- **Componentes/archivos:** `AdminPage.tsx` (campos/validación de categoría),
  pruebas de componente, estilos.
- **Estimación:** 30 min
- **Pasos:**
  1. Pruebas: crear con área, editar, dejar “sin área”, área deshabilitada no
     seleccionable y listado con nombre de área.
  2. Implementar el campo y el manejo de errores.
  3. Verificar que categorías nuevas nacen sin área.
- **Hecho cuando:** la categoría se puede asignar desde el formulario y el listado
  refleja el área o “Entrega inmediata”.
- **Evidencia 2026-12-09:** selector añadido al alta/edición, opción “Sin área” y
  listado con nombre de área; prueba de componente del envío de `preparationAreaId`.
  `typecheck` y `lint` correctos.

### T16 — Cliente y parseo del tablero de cocina
- [x] T16 completada
- **Objetivo:** Consumir áreas y partes con validación estricta y errores seguros.
- **RF/RNF:** RF-11..RF-15, RNF-1
- **Referencia al plan:** §5.3, T-09, T-16
- **Depende de:** T12
- **Componentes/archivos:** `frontend/unified/src/features/terminal/kitchen/kitchenApi.ts`,
  `kitchenApi.unit.test.ts`.
- **Estimación:** 35 min
- **Pasos:**
  1. Pruebas de parseo de áreas/partes/página y rechazo de campos extra o estados
     inválidos.
  2. Implementar tipos, consultas y `markPartReady`.
  3. Verificar errores 403/404/409/red.
- **Hecho cuando:** respuestas válidas se muestran y cualquier desviación se trata como
  no verificable sin cambiar la UI.
- **Evidencia 2026-12-09:** parseo estricto de áreas, partes y cierre; consulta ligada a
  `areaId`; campos extra rechazados. 6/6 pruebas de kitchenApi y `typecheck` correctos.

### T17 — Tablero unificado de preparación
- [x] T17 completada
- **Objetivo:** Mostrar columnas por área, paginar cada una y cerrar partes.
- **RF/RNF:** RF-11..RF-15, RNF-1, RNF-4
- **Referencia al plan:** §3.5, T-09..T-12, T-16, T-17
- **Depende de:** T16
- **Componentes/archivos:** `KitchenPage.tsx`, `KitchenPage.component.test.tsx`,
  estilos.
- **Estimación:** 45 min
- **Pasos:**
  1. Pruebas: render de áreas, artículos, cierre de parte, error de red, doble clic,
     actualización y vista de historial.
  2. Implementar columnas, estados de carga/error y confirmación por parte.
  3. Verificar foco, anuncios aria y responsive.
- **Hecho cuando:** la cocina opera todas las áreas sin selector y las pruebas de
  interacción/accesibilidad pasan.
- **Evidencia 2026-12-09:** tablero por columnas con paginación y cierre por parte;
  pruebas 3/3 de listado, nombres y cierre; `typecheck` correcto. Ajuste posterior:
  se sustituyó la vista simultánea por un selector de área con una cola visible.

### T18 — Estilos y responsive de áreas/cocina
- [x] T18 completada
- **Objetivo:** Completar la presentación visual coherente con el terminal.
- **RF/RNF:** RF-1..RF-15, RNF-4
- **Referencia al plan:** §3.4, §3.5, T-17
- **Depende de:** T14, T15, T17
- **Componentes/archivos:** `frontend/unified/src/styles/terminal/*.css`.
- **Estimación:** 30 min
- **Pasos:**
  1. Revisar estados habilitado/deshabilitado, columnas vacías y errores.
  2. Ajustar responsive, contraste y foco visible.
  3. Verificar con pruebas de componente y revisión visual local.
- **Hecho cuando:** no hay desbordes ni controles inaccesibles en escritorio y móvil.
- **Evidencia 2026-12-09:** columnas responsive, tarjetas de parte, foco y botones de
  cierre; 23/23 pruebas de cocina/áreas; `typecheck` y `lint` correctos.

### T19 — Integración extremo a extremo y regresión
- [x] T19 completada
- **Objetivo:** Validar pago → partes → tablero → cierre en backend y frontend.
- **RF/RNF:** RF-1..RF-25, RNF-1..RNF-5
- **Referencia al plan:** §9, T-01..T-22
- **Depende de:** T8..T18
- **Componentes/archivos:** pruebas de integración, pruebas de componente/E2E,
  documentación de evidencia.
- **Estimación:** 45 min
- **Pasos:**
  1. Ejecutar escenarios CASH y Stripe, mixto e inmediato, cierre por área y
     concurrencia.
  2. Ejecutar suites backend/frontend y revisar regresiones de tickets, ventas,
     historial y reportes.
  3. Registrar evidencia real y fallos/omisiones.
- **Hecho cuando:** los escenarios críticos pasan o sus bloqueos quedan documentados sin
  presentarlos como aprobados.
- **Evidencia 2026-12-09:** backend 230/230 integraciones; frontend 949/949 pruebas,
  `typecheck`, `lint` y `build` correctos. Se actualizaron pruebas obsoletas del rediseño
  de Reportes/Cocina y se corrigió la codificación UTF-8 del CSS de cocina.

### T20 — Validación final RF/RNF y cierre documental
- [x] T20 completada
- **Objetivo:** Comprobar la matriz completa, criterios de aceptación y estado de la
  entrega.
- **RF/RNF:** todos
- **Referencia al plan:** §10, §13
- **Depende de:** todas
- **Componentes/archivos:** `spec.md`, `plan.md`, `tasks.md`, evidencia de pruebas.
- **Estimación:** 30 min
- **Pasos:**
  1. Recorrer RF-1..RF-25 y RNF-1..RNF-5 con su evidencia.
  2. Ejecutar comandos finales acordados y revisar diff/seguridad/migración.
  3. Actualizar estado solo con evidencia; registrar pendientes reales.
- **Hecho cuando:** cada requisito tiene evidencia o un bloqueo explícito y no quedan
  fallos bloqueantes sin resolver.
- **Evidencia final 2026-12-09:** backend: `format:check`, `db:validate`, `typecheck`,
  `lint`, `api:validate`, `test` 219/219, `build` e integración 230/230. Frontend:
  `typecheck`, `lint`, 947/947 pruebas y `build`. Sin fallos bloqueantes. La migración
  queda pendiente de aplicar a la base de desarrollo; se aplicará al levantar servicios.

## Matriz de cobertura

| RF/RNF | Tareas | Escenario/verificación prevista |
|---|---|---|
| RF-1, RF-2, RF-3 | T1, T3, T7, T13, T14, T18 | CRUD/listado de áreas |
| RF-4, RF-5 | T4, T7, T14 | Habilitar/deshabilitar y categorías automáticas |
| RF-6 | T5, T7, T14, T19 | Eliminación y snapshot |
| RF-7, RF-8, RF-9 | T1, T2, T6, T7, T13, T15 | Asignación única desde categoría |
| RF-10 | T8, T9, T19 | Distribución CASH/Stripe |
| RF-11 | T10, T16, T17, T19 | Tablero por áreas |
| RF-12 | T10, T11, T16, T17 | Cierre de parte |
| RF-13 | T11, T17, T19 | Cierre total |
| RF-14 | T8, T9, T19 | Auto-LISTO sin partes |
| RF-15 | T10..T12, T17 | Permanencia hasta cierre |
| RF-16 | T8, T9, T19 | Inmutabilidad histórica |
| RF-17 | T10, T17 | Área sin categorías |
| RF-18 | T2, T3, T7 | Nombre inválido/duplicado |
| RF-19 | T4, T7, T14 | Última área habilitada |
| RF-20 | T5, T7, T14 | Borrado restringido |
| RF-21 | T2, T6, T7, T15 | Segunda área rechazada |
| RF-22 | T11, T16 | Idempotencia |
| RF-23 | T3, T10, T11 | Permisos |
| RF-24 | T4, T5 | Área con pendientes |
| RF-25 | T11 | Cierre irreversible |
| RNF-1 | T8, T9, T11, T16 | Reintentos y estado confirmado |
| RNF-2 | T4, T8, T9, T11 | Locks/constraints |
| RNF-3 | T2, T10, T19 | Privacidad de DTO |
| RNF-4 | T14, T17, T18 | Accesibilidad/responsive |
| RNF-5 | T3, T4, T5, T11 | Auditoría |

## Bloqueos y pendientes

- No hay bloqueos de negocio: spec y plan están aprobados y D7 fue confirmado.
- Dependencia operativa: PostgreSQL 17 aislado para integración. Si falta, se reportará
  como no ejecutado.

## Criterios de aprobación

- [x] Tareas atómicas y dependencias válidas.
- [x] Cobertura completa de la spec y del plan.
- [x] Criterios de finalización verificables.
- [x] Sin bloqueos pendientes.
- [x] Aprobación explícita del usuario.
