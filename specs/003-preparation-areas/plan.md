# Plan 003 — Áreas de preparación por categoría

**Estado:** APROBADO — Aprobado explícitamente por el responsable el 2026-12-09, incluida la excepción D7 para el cierre automático sin actor.
**Spec de origen:** [`specs/003-preparation-areas/spec.md`](spec.md), aprobada por el responsable el 2026-12-09.
Hash SHA-256 de la revisión aprobada: `AECE5C34F89C024A4DFC3AB28C7A959FFA815E2CFC3E747BE3359D84C7FC9039`.

## 1. Objetivo y alcance técnico

Implementar la configuración de áreas de preparación y la distribución de artículos
pagados por área, con cierre independiente por área, cierre automático de pedidos sin
preparación y conservación de la distribución histórica. El alcance es el de la spec
003: administración de áreas, asignación única de categorías, tablero unificado de
preparación y contrato HTTP correspondiente.

No se incluye inventario, asignación de empleados, cambios de cobro, tickets,
notificaciones, impresión por estación ni multi-cafetería.

## 2. Contexto del sistema actual

Hechos observados en el repositorio:

- Monolito modular Express/TypeScript/Prisma/PostgreSQL. No existe
  `docs/constitution.md`; se respetan AGENTS, ADR y convenciones vigentes.
- `Category` no conoce áreas. `Product` pertenece a una categoría. `OrderItem`
  conserva snapshots de producto, precio y opciones.
- `Order.status` pasa de `PENDIENTE_PAGO` a `EN_PREPARACION` al confirmar pago y a
  `LISTO` con `readyAt`/`readyByEmployeeId`.
- CASH crea pago, venta y transición en `PaymentsService.charge`; Stripe confirma en
  `StripeService` y hace la misma transición. Ambos deben distribuir áreas.
- `GET /api/v1/preparation/orders` devuelve órdenes completas; no hay partes ni áreas.
- `POST /api/v1/orders/{id}/ready` cierra la orden completa.
- El administrador ya usa diálogos y CRUD de catálogo; las categorías aceptan
  `name` e `isActive`.
- La cocina tiene cola paginada, historial de 2 horas y pruebas de contrato estricto.
- `authorize` permite que ADMINISTRADOR herede permisos de CAJERO, no de PREPARACION.

## 3. Diseño propuesto

### 3.1 Dominio y persistencia

Se añaden dos conceptos persistidos:

1. **Área de preparación** (`preparation_areas`): nombre único case-insensitive,
   habilitada/deshabilitada, timestamps. Sin borrado lógico: el histórico se conserva
   mediante snapshots en las partes.
2. **Parte de preparación de una orden** (`order_preparation_parts`): porción de una
   orden que corresponde a un área, con snapshot del nombre del área, estado
   `PENDING`/`READY`, actor y fecha de cierre.
3. **Artículo de una parte** (`order_preparation_part_items`): relación entre una parte
   y las líneas de la orden incluidas. Cada `order_item` pertenece como máximo a una
   parte.

La categoría guarda `preparation_area_id` (nullable) y `auto_disabled_by_area`. El
primero garantiza la asignación única; el segundo distingue la deshabilitación
automática de la manual.

### 3.2 Distribución al pago

Se crea un helper transaccional reutilizado por CASH y Stripe:

1. Bloquear la orden.
2. Leer sus líneas y la categoría/producto actuales.
3. Considerar solo categorías con área habilitada.
4. Agrupar por área y crear una parte por área, con sus líneas.
5. Si no hay partes, dejar la orden `LISTO`, `readyAt = paidAt`, `readyByEmployeeId`
   nulo.
6. Si hay partes, dejar la orden `EN_PREPARACION`.
7. No repetir partes si el pago se reintenta; las restricciones únicas y la
   comprobación dentro de la transacción lo impiden.

La configuración se resuelve **al confirmar el pago**, como se acordó. Un pedido ya
pagado conserva sus partes y no se recalcula.

### 3.3 Cierre por área

`POST /preparation/parts/{id}/ready` bloquea la orden y la parte, valida permisos y
estado, marca la parte `READY` con actor/fecha y cuenta pendientes. Si quedan partes,
la orden sigue `EN_PREPARACION`. Si no quedan, marca la orden `LISTO`, con `readyAt` y
el actor que completó la última parte. Repetir la operación devuelve el estado ya
confirmado sin duplicar cierres. El cierre de una parte es definitivo.

### 3.4 Administración de áreas y categorías

- CRUD administrativo en el módulo `catalog`, junto a categorías.
- Toda escritura de áreas y asignaciones usa el lock de catálogo y auditoría existentes.
- Deshabilitar un área exige otra habilitada y cero partes pendientes; deshabilita
  categorías activas y marca `auto_disabled_by_area = true`.
- Habilitar un área reactiva solo las categorías con esa marca y la limpia.
- Cambiar disponibilidad de una categoría manualmente limpia la marca.
- Asignar una categoría a un área deshabilitada se rechaza.
- Eliminar exige cero categorías y cero partes pendientes; las partes completadas
  conservan el nombre del área y `area_id` pasa a nulo.
- La última área habilitada no se puede deshabilitar ni eliminar.

### 3.5 Contrato HTTP y frontend

Se agregan operaciones administrativas de áreas, campos de área en categorías y un
tablero de preparación por área. La cola antigua y el cierre por orden se retiran del
router y del contrato para impedir que se salten el modelo por área.

El frontend administrativo añade **Configuración → Áreas de Preparación** y el
selector de área en el formulario de categoría. Cocina reemplaza la cola única por
columnas por área con paginación independiente y botón de cierre por parte; conserva
el historial de pedidos terminados.

## 4. Componentes y archivos afectados

| Componente/ruta | Existente/nuevo/modificado | Responsabilidad | RF/RNF |
|---|---|---|---|
| `backend/prisma/schema.prisma` | Modificado | Áreas, asignación de categoría, partes e items; enums e índices | RF-1..RF-25 |
| `backend/prisma/migrations/<nueva>_preparation_areas/migration.sql` | Nuevo | Tablas, columnas, constraints, área Principal y asignación inicial de categorías existentes | RF-1..RF-7, RN-3 |
| `backend/src/modules/catalog/admin.validation.ts` | Modificado | Validación de área y `preparationAreaId` en categoría | RF-2..RF-9, RF-18..RF-21 |
| `backend/src/modules/catalog/admin.routes.ts` | Modificado | Rutas `/admin/preparation-areas` | RF-1..RF-6 |
| `backend/src/modules/catalog/admin.service.ts` | Modificado | Reglas de estado, borrado, deshabilitación y asignación | RF-3..RF-8, RF-17..RF-21 |
| `backend/src/modules/catalog/admin.repository.ts` | Modificado | DTO/listado de áreas y campos de categoría | RF-1, RF-7..RF-9 |
| `backend/src/modules/orders/preparation.repository.ts` | Nuevo | Distribución transaccional, consulta de tablero, cierre de partes | RF-10..RF-16, RF-22, RNF-1, RNF-2 |
| `backend/src/modules/orders/orders.service.ts` | Modificado | Orquestación de tablero y cierre por parte; retiro del cierre por orden | RF-11..RF-15, RF-22, RF-23 |
| `backend/src/modules/orders/orders.routes.ts` | Modificado | Rutas de áreas de tablero y partes; retiro de `/preparation/orders` y `/orders/{id}/ready` | RF-10..RF-15, RF-20, RF-23 |
| `backend/src/modules/orders/orders.controller.ts` | Modificado | Adaptadores HTTP de tablero y cierre de parte | RF-11..RF-15 |
| `backend/src/modules/payments/payments.service.ts` | Modificado | Invocar distribución en el mismo transaction de CASH | RF-10, RF-14 |
| `backend/src/modules/payments/stripe.service.ts` | Modificado | Invocar distribución en la confirmación Stripe | RF-10, RF-14 |
| `backend/src/modules/payments/payments.repository.ts` | Modificado | La transición deja de cerrar la orden por sí sola; delega el estado final | RF-10, RF-14 |
| `backend/src/modules/orders/orders.repository.ts` | Modificado | Retirar `ready` por orden; conservar lectura/historial | RF-13, RF-15 |
| `backend/docs/api/openapi.yaml` | Modificado | Contrato 0.17.0 de áreas, categorías y tablero | RF-1..RF-25 |
| `backend/docs/business-rules.md`, `permissions.md`, `README.md`, `contract-plan.md` | Modificado | Reconciliar BR-ORD-007/011 y permisos con el modelo por área | RN-1, RN-2, RF-23 |
| `backend/tests/preparation-areas.test.ts` | Nuevo | Unidades de validación y reglas de dominio | RF-1..RF-9, RF-18..RF-21 |
| `backend/tests/integration/preparation-areas.integration.test.ts` | Nuevo | CRUD, permisos, distribución, cierre, concurrencia y migración lógica | RF-1..RF-25, RNF-1..RNF-3 |
| `backend/tests/integration/orders.integration.test.ts` | Modificado | Ajustar escenarios de preparación y retirar cierre por orden | RF-10..RF-15 |
| `frontend/unified/src/features/terminal/admin/preparation-areas/` | Nuevo | Página administrativa y API de áreas | RF-1..RF-6 |
| `frontend/unified/src/features/terminal/admin/AdminPage.tsx` | Modificado | Enlace/sección y campo de área en categoría | RF-1, RF-7..RF-9 |
| `frontend/unified/src/features/terminal/admin/AdminPage.component.test.tsx` | Modificado | Pruebas de área y asignación desde categoría | RF-1..RF-9 |
| `frontend/unified/src/features/terminal/admin/navigation/adminSections.ts` | Modificado | Ruta/sección de Áreas de Preparación | RF-1 |
| `frontend/unified/src/features/terminal/kitchen/kitchenApi.ts` | Modificado | Tipos y parseo estricto del tablero por área | RF-11..RF-15 |
| `frontend/unified/src/features/terminal/kitchen/KitchenPage.tsx` | Modificado | Vista unificada por columnas, paginación y cierre por parte | RF-11..RF-15, RNF-4 |
| `frontend/unified/src/features/terminal/kitchen/kitchenApi.unit.test.ts`, `KitchenPage.component.test.tsx` | Modificado | Contrato, errores, accesibilidad y cierre | RF-11..RF-15, RNF-1, RNF-4 |
| `frontend/unified/src/styles/terminal/*.css` | Modificado | Presentación de áreas, columnas y formularios | RF-1..RF-15, RNF-4 |

## 5. Modelo de datos y contratos

### 5.1 Cambios de esquema

`PreparationArea`:

- `id BigInt @id`, `name VarChar(120)`, `isActive Boolean @default(true)`,
  `createdAt`, `updatedAt`.
- Índice único funcional sobre `lower(name)`; sin `deletedAt` porque el borrado es
  físico y las partes conservan snapshot.

`Category`:

- `preparationAreaId BigInt? @map("preparation_area_id")` FK a área con
  `onDelete: Restrict`.
- `autoDisabledByArea Boolean @default(false) @map("auto_disabled_by_area")`.
- Índice por `preparation_area_id`.

`OrderPreparationPart`:

- `id`, `orderId` FK restrict, `areaId BigInt?` FK `onDelete: SetNull`,
  `areaNameSnapshot VarChar(120)`, `status PreparationPartStatus`,
  `readyAt?`, `readyByEmployeeId?`, `createdAt`.
- Único `(order_id, area_name_snapshot)`; índices `(order_id)`, `(area_id, status)`,
  `(status, created_at)`.

`OrderPreparationPartItem`:

- `id`, `partId`, `orderItemId` único, `createdAt`; FKs restrict.
- Garantiza que cada línea pertenezca a una sola parte.

`PreparationPartStatus`: `PENDING`, `READY`.

Migración de datos:

- Crear el área **Principal** con `isActive = true`.
- Asignar a Principal todas las categorías existentes sin área al momento de migrar.
- En instalaciones nuevas, el seed asigna las categorías demo a Principal.
- No tocar órdenes, pagos, ventas ni históricos existentes.

### 5.2 Contratos administrativos

- `GET /api/v1/admin/preparation-areas`: lista áreas con estado, número de categorías
  y categorías asignadas.
- `POST /api/v1/admin/preparation-areas`: body `{name}`; 201.
- `PATCH /api/v1/admin/preparation-areas/{id}`: body `{name?, isActive?}`; aplica
  reglas de habilitación/deshabilitación.
- `DELETE /api/v1/admin/preparation-areas/{id}`: body `{}`; 200 o 409.
- `GET/POST/PATCH/DELETE /api/v1/admin/categories` añaden
  `preparationAreaId` (string nullable) y devuelven `preparationAreaName`.

Errores: `VALIDATION_ERROR` 400, no autenticado 401, no autorizado 403,
`NOT_FOUND` 404, `CONFLICT` 409 para última área, categorías/partes pendientes,
nombre duplicado, área deshabilitada o segunda área en una categoría. Escrituras con
CSRF/Origin y respuestas privadas no-store.

### 5.3 Contratos de preparación

- `GET /api/v1/preparation/areas`: áreas habilitadas con `pendingParts` y
  `pendingOrders`; roles PREPARACION/CAJERO (ADMIN hereda CAJERO).
- `GET /api/v1/preparation/parts?areaId=<id>&limit=&cursor=`: partes PENDING del área,
  con `id`, `orderId`, `folio`, `customerName`, `guestName`, `paidAt`, `createdAt`,
  `items[]` (nombre, cantidad, opciones) y `page`.
- `POST /api/v1/preparation/parts/{id}/ready`: body `{}`; devuelve la parte y el estado
  resultante de la orden. Idempotente.
- Se retiran `GET /preparation/orders` y `POST /orders/{id}/ready` del router y del
  contrato; el historial `GET /preparation/orders/history` se conserva.
- Respuestas con IDs e importes como cadenas; fechas UTC ISO; sin datos personales
  adicionales.

## 6. Decisiones técnicas

| ID | Decisión propuesta | Justificación | Alternativa descartada | Impacto/RF |
|---|---|---|---|---|
| D1 | Una FK nullable `Category.preparationAreaId` en lugar de tabla puente | La spec prohíbe dos áreas por categoría; la unicidad queda garantizada por el modelo | Tabla puente con unique por categoría | RF-7, RF-21 |
| D2 | Snapshot de nombre de área en cada parte y `areaId` con `SET NULL` | Permite borrar áreas sin perder historia y evita joins frágiles | FK restrict que impediría borrar áreas usadas | RF-6, RF-15 |
| D3 | Distribución en la misma transacción de pago | Evita pagos sin partes o partes sin pago | Job posterior/outbox | RF-10, RF-14, RNF-2 |
| D4 | Helper transaccional compartido CASH/Stripe | Una sola regla de distribución y menos divergencia | Duplicar lógica en ambos servicios | RF-10, RNF-2 |
| D5 | Tablero por áreas con consulta paginada por `areaId` | Mantiene paginación y columnas independientes | Endpoint único con todas las partes sin paginar | RF-11, RNF-4 |
| D6 | Retirar cierre por orden completa | Evita saltarse el modelo de partes | Mantener endpoint como alias de “cerrar todo” | RF-12, RF-13, RF-15 |
| D7 | Cierre automático con `readyAt = paidAt` y `readyByEmployeeId = null`; sin evento de auditoría con actor | No existe usuario en Stripe; el estado y la fecha quedan registrados | Crear usuario “sistema” o atribuirlo a un cajero | RF-14, RN-18 |
| D8 | Rechazar asignación a área deshabilitada | Evita categorías activas en áreas que no reciben pedidos | Deshabilitar la categoría silenciosamente | RF-7, RF-21 |
| D9 | Lock de catálogo compartido para configuración y distribución | Evita carreras entre cambio de áreas y pago | Confiar solo en MVCC | RNF-2 |
| D10 | Mantener áreas y partes dentro de `catalog` y `orders` | Respeta ADR 0003 sin crear un módulo nuevo | Nuevo módulo `preparation` | Todos |
| D11 | OpenAPI 0.17.0 con retiro explícito de rutas antiguas | Contrato y frontend deben reflejar el nuevo modelo | Dejar rutas ambiguas sin documentar | RF-1..RF-23 |

## 7. Seguridad, integridad y casos límite

- Configuración: solo ADMINISTRADOR; preparación: PREPARACION/CAJERO y ADMIN por
  herencia.
- Escrituras administrativas y de partes exigen sesión, Origin/CSRF y respuesta
  no-store.
- Se validan IDs, nombres, body vacío y query estricta; no se aceptan campos extra.
- La distribución y el cierre usan transacciones, locks de orden/parte y constraints
  únicos; un reintento no duplica partes ni cierres.
- Deshabilitar un área con partes pendientes devuelve 409. Un área eliminada no
  aparece en el tablero; sus partes terminadas conservan el snapshot.
- Cambios de configuración no recalculan pedidos pagados. Un pedido pendiente usa la
  configuración vigente al pagar.
- El cierre de una parte no se puede revertir; repetir la petición devuelve el cierre
  original.
- No se registran secretos ni datos personales nuevos en logs/auditoría.

## 8. Migraciones, despliegue y reversión

1. Crear la migración aditiva con tablas, enums, columnas, FKs e índices.
2. Insertar Principal y asignar categorías existentes en la misma migración.
3. Aplicar con `prisma migrate deploy` en base aislada; no editar migraciones previas
   ni resetear bases.
4. Desplegar backend y frontend en el mismo cambio para evitar que la cola antigua
   llame rutas retiradas.
5. Rollback: revertir aplicación; luego, si se autoriza, eliminar tablas/columnas
   nuevas. La migración de datos no borra información histórica. Conservar respaldo
   antes de cualquier reversión.

No se ejecuta migrate, seed ni despliegue durante el plan.

## 9. Estrategia de pruebas

| Escenario ID | RF/RNF | Nivel | Condición y resultado esperado | Verificación prevista |
|---|---|---|---|---|
| T-01 | RF-1..RF-6 | Integración | CRUD de áreas solo ADMIN; listar, crear, renombrar, habilitar/deshabilitar | HTTP + BD |
| T-02 | RF-18, RF-19 | Integración | Nombre vacío/duplicado y última área habilitada se rechazan | 400/409 sin cambios |
| T-03 | RF-6, RF-20 | Integración | Eliminar área con categorías o partes pendientes falla; sin ellas elimina | 409/200 + snapshot |
| T-04 | RF-4, RF-5, RN-13 | Integración | Deshabilitar deshabilita categorías; habilitar solo reactiva automáticas | Estados de categoría |
| T-05 | RF-7, RF-8, RF-21 | Integración | Asignar una sola área a categoría; segunda área se rechaza; quitar la deja inmediata | HTTP + BD |
| T-06 | RF-9 | Componente | Formulario de categoría crea/edita con área y “sin área” | Testing Library |
| T-07 | RF-10, RF-14 | Integración | Pago CASH mixto crea partes por área; pago solo inmediato deja LISTO | Pago + partes |
| T-08 | RF-10, RF-14 | Integración | Pago Stripe mixto y solo inmediato se comportan igual | Webhook simulado |
| T-09 | RF-11, RF-12 | Integración | Tablero lista áreas y partes; cierre de una parte la quita y mantiene orden EN_PREPARACION | HTTP + BD |
| T-10 | RF-13, RF-15 | Integración | Cierre de la última parte marca LISTO con actor/fecha | HTTP + BD |
| T-11 | RF-14, RN-18 | Integración | Cierre automático deja `readyAt` y sin actor | HTTP + BD |
| T-12 | RF-19, RF-22, RNF-2 | Integración | Doble cierre/reintento concurrente no duplica ni cambia la hora | Carrera controlada |
| T-13 | RF-16, RN-10 | Integración | Cambiar configuración no altera partes de orden pagada; orden pendiente usa config al pagar | Comparación de snapshots |
| T-14 | RF-17 | Integración | Área sin categorías no aparece con pendientes | Consulta de tablero |
| T-15 | RF-23 | Integración | Roles no autorizados reciben 403 sin escrituras | Matriz de roles |
| T-16 | RF-12, RNF-1 | Componente | Error de red al cerrar parte no muestra cierre exitoso; permite reintentar | Mock de fallo |
| T-17 | RF-11..RF-15, RNF-4 | Componente/E2E | Columnas operables por teclado, estados anunciados y responsive | Testing Library + axe/Playwright |
| T-18 | RF-15, RN-19 | Integración | Detalle de orden/ticket no exponen la distribución por área | Contrato y respuesta |
| T-19 | RNF-3 | Revisión/API | Respuestas administrativas no exponen datos personales innecesarios | Inspección de DTO |
| T-20 | RNF-5 | Integración | Crear/editar/deshabilitar/eliminar y cerrar parte generan auditoría | Consulta de auditoría |
| T-21 | RF-6, RN-16 | Integración | Área eliminada con partes completadas conserva nombre histórico | Consulta de datos |
| T-22 | RF-1..RF-25 | Contrato | `api:validate` acepta el contrato 0.17.0 | `npm run api:validate` |

Comandos previstos: `npm run db:validate`, `npm run typecheck`, `npm run lint`,
`npm run format:check`, `npm test`, `npm run test:integration`, `npm run build` en
backend; `typecheck`, `lint`, `test` y `build` en frontend. No se declaran ejecutados.

## 10. Matriz de trazabilidad

| RF/RNF | Componente o decisión | Escenario de prueba | Cobertura prevista |
|---|---|---|---|
| RF-1 | Admin areas route/UI, D5 | T-01, T-22 | Listado y sección administrativa |
| RF-2 | Admin area create, D1 | T-01 | Alta habilitada |
| RF-3 | Admin area patch/repository | T-01, T-13 | Edición sin recalcular |
| RF-4 | Admin service, D4 | T-02, T-03, T-04 | Deshabilitar con validaciones |
| RF-5 | Admin service, D4 | T-04 | Rehabilitación selectiva |
| RF-6 | Admin service, D2 | T-03, T-21 | Borrado y snapshot |
| RF-7 | Category FK, admin validation | T-05 | Asignación única |
| RF-8 | Category patch | T-05 | Retiro = inmediato |
| RF-9 | Category UI/API | T-06 | Formulario con área |
| RF-10 | Payment helper, D3/D4 | T-07, T-08 | Distribución transaccional |
| RF-11 | Board areas/parts | T-09, T-17 | Columnas y paginación |
| RF-12 | Part close service | T-09, T-16 | Cierre por área |
| RF-13 | Part close service | T-10 | Cierre total |
| RF-14 | Payment helper | T-07, T-08, T-11 | Cierre automático |
| RF-15 | Order status queries | T-09, T-10 | Permanencia hasta cierre |
| RF-16 | Snapshot/immutability | T-13 | No recalcular |
| RF-17 | Board query | T-14 | Área sin categorías |
| RF-18 | Validation | T-02 | Nombre inválido |
| RF-19 | Admin service | T-02 | Última habilitada |
| RF-20 | Admin service/D2 | T-03 | Restricciones de borrado |
| RF-21 | Category validation/DB | T-05 | Segunda área rechazada |
| RF-22 | Part close idempotente | T-12 | Sin duplicados |
| RF-23 | Auth/CSRF middleware | T-15 | 403/401 |
| RF-24 | Admin service | T-03 | Área con pendientes |
| RF-25 | Part close service | T-12 | Cierre irreversible |
| RNF-1 | Frontend parser/API | T-16 | Sin estado falsamente exitoso |
| RNF-2 | Locks/unique constraints | T-12 | Concurrencia |
| RNF-3 | DTO/middleware | T-19 | Privacidad |
| RNF-4 | Kitchen components | T-17 | Teclado/aria |
| RNF-5 | Audit writes | T-20 | Trazabilidad |

## 11. Riesgos y dependencias

- **Doble camino de pago:** CASH y Stripe deben usar el mismo helper; una divergencia
  produciría pedidos sin partes. Mitigación: helper único y pruebas de ambos.
- **Cierre automático sin actor humano:** la spec pide actor/fecha, pero Stripe no
  tiene usuario. Se propone registrar fecha y dejar actor nulo; requiere aceptación
  explícita al aprobar el plan.
- **Migración inicial:** en bases nuevas el seed debe asignar categorías demo a
  Principal; en bases existentes lo hace la migración. Probar ambos caminos.
- **Retiro de rutas:** `/preparation/orders` y `/orders/{id}/ready` dejan de existir;
  frontend y pruebas deben actualizarse en el mismo cambio.
- **Borrado de áreas y snapshots:** las partes completadas deben conservar nombre
  aunque el área se elimine; probar integridad referencial.
- **Categorías deshabilitadas manualmente:** la marca `auto_disabled_by_area` debe
  limpiarse al cambio manual para no reactivarlas al habilitar el área.
- **Configuración concurrente:** el lock de catálogo debe compartirse con la
  distribución del pago para evitar carreras.
- Dependencia de PostgreSQL para pruebas de integración; si no hay entorno, se
  reportará como no ejecutado.

## 12. Dudas y decisiones pendientes

- No hay dudas de negocio abiertas.
- Confirmado el 2026-12-09: el cierre automático registra `readyAt` y deja
  `readyByEmployeeId` nulo, sin evento de auditoría con actor, porque no existe un
  usuario que lo ejecute. (D7, RF-14, RN-18)

## 13. Criterios de aprobación del plan

- [ ] Todos los RF/RNF tienen cobertura técnica y verificación prevista.
- [ ] No se amplía el alcance ni se contradice la constitución (no existe
      `docs/constitution.md`; se respetan AGENTS y ADR).
- [ ] Riesgos y dependencias relevantes identificados.
- [ ] Decisiones bloqueantes resueltas.
- [ ] Aprobación explícita del usuario.
