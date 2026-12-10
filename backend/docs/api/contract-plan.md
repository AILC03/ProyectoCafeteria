# Estado del contrato y operaciones por completar

## Apariencia — 2026-12-10

OpenAPI **0.19.0** documenta `GET /theme`, el stream SSE `/theme/events`,
`GET /admin/store/appearance` y `PUT /admin/store/appearance`. Solo ADMINISTRADOR
guarda; la lectura pública solo expone cuatro colores. La validación aplica WCAG AA
por usos reales: marca 4.5:1 sobre blanco, acento decorativo 3:1 y acento derivado
4.5:1 para botones y foco. El guardado publica el cambio por SSE y no altera
fondos, textos ni estados. Ver [spec](../../specs/004-custom-colors/spec.md) y
[plan](../../specs/004-custom-colors/plan.md).

## Horario de pedidos — 2026-12-10

OpenAPI **0.18.0** documenta `GET /store/status`, `GET /admin/store`,
`PUT /admin/store/hours` y `PATCH /admin/store/pause`. El estado público calcula
America/Tijuana, aviso de 30 minutos y próxima apertura; no expone configuración
privada. La configuración y la pausa son exclusivas de ADMINISTRADOR con Origin y
CSRF, y quedan auditadas. La creación de órdenes rechaza fuera de horario con
409 `STORE_CLOSED`; los reintentos idempotentes de órdenes ya aceptadas conservan
su respuesta y las pendientes mantienen su plazo. Regla BR-ORD-013.

## Áreas de preparación — 2026-12-09

OpenAPI **0.17.0** documenta la administración de áreas de preparación y la asignación
única de categoría. `GET/POST /admin/preparation-areas` y
`PATCH/DELETE /admin/preparation-areas/{id}` son exclusivos de ADMINISTRADOR; las
categorías exponen `preparationAreaId` y `preparationAreaName`. Deshabilitar un área
deshabilita sus categorías; habilitar solo reactiva las deshabilitadas automáticamente.
No se puede deshabilitar o eliminar la última área habilitada, ni eliminar un área con
categorías o partes pendientes. [Spec](../../specs/003-preparation-areas/spec.md) y
[plan](../../specs/003-preparation-areas/plan.md). La operación de preparación usa
`GET /preparation/areas`, `GET /preparation/parts?areaId=...` y
`POST /preparation/parts/{id}/ready`; se retiró el cierre por orden completa. El
listado antiguo `/preparation/orders` se conserva temporalmente como compatibilidad y
no permite cerrar la orden.

## Reportes administrativos — 2026-12-09

OpenAPI **0.16.0** documenta el espacio de reportes administrativos implementado en
`backend/src/modules/sales/reports.*`: catálogos de apoyo (`workspace`, `filters`),
reporte ejecutivo (`overview`) y exportaciones PDF/XLSX de resumen, clientes,
pedidos y caja. Todas las operaciones son de solo lectura, exigen sesión vigente y
son exclusivas de ADMINISTRADOR; GERENTE no existe como rol operativo. Los importes
viajan como centavos MXN en cadenas y los IDs no pierden precisión. El reporte de
clientes incluye nombre y número visible para uso administrativo, sin NIP, correo,
favoritos ni historial personal. Las exportaciones se construyen completas antes de
responder; no hay archivo parcial ante error. [Tarea](../tasks/ADM-REPORTS-01-admin-reports.md).

## Contrato vigente — 2026-11-27 (E4-01/E4-03)

OpenAPI **0.14.0** añade `GET /api/v1/admin/customers/{id}`, consulta mínima para
ADMINISTRADOR con número de cliente, nombre, teléfono y última venta pagada (id,
folio y fecha) para corrección auditada y reset presencial. No expone correo, NIP,
favoritos ni historial personal; reutiliza `PATCH /admin/customers/{id}` y
`POST /admin/customers/{id}/pin-reset` existentes.
[Tarea](../tasks/ADM-CUS-01-admin-customers.md).

## Continuidad pedidos — 2026-11-27 (E3-01)

OpenAPI **0.13.0** añade `GET /api/v1/admin/orders`, listado de solo lectura para
Administración → Pedidos con filtros por creación UTC, estado, origen y método,
cursor y resumen mínimo sin datos personales ni líneas. El detalle reutiliza
`GET /api/v1/orders/{id}`. No cobra, cancela ni modifica estados. Contrato aprobado
por el responsable el 2026-11-27. [Tarea](../tasks/ADM-ORD-01-admin-order-list.md).

## Continuidad caja — 2026-11-27

OpenAPI **0.12.0** añade `GET /api/v1/admin/cash-sessions`, historial de cajas de
solo lectura para ADMINISTRADOR con filtros por apertura UTC, estado, diferencia y
responsable, cursor y resumen separado de faltantes/sobrantes. También documenta
que `POST /api/v1/cashier/orders` exige una caja abierta del propio empleado
(409 `ORDER_CONFLICT` sin ella). No cambia rutas existentes ni permisos de cobro,
cierre o ticket. [Guía de caja](../cash-implementation.md) y
[guía frontend](../frontend-integration.md).

## Continuidad FIN-01 — 2026-11-10

OpenAPI **0.11.0** completa ventas/resumen, edición de perfil, empleados/correcciones,
verificación/recuperación/reset de NIP, Checkout/webhook Stripe y ticket propio.
El worker implementa expiración/reconciliación/refund con outbox cifrada y leases.
Se añade opt-in `includeCheckoutToken` exclusivo del invitado STRIPE: permiso solo
de Checkout, no consulta de órdenes. Tickets CASH/STRIPE conservan permisos previos;
cliente tiene lectura exclusiva del ticket de su propia orden pagada.
Contrato y pruebas simuladas no habilitan proveedores reales: server/worker no
instancian Stripe SDK. Correo exige clave externa/worker/transporte local configurado.
[Diseño y límites](../backend-completion.md), [guía frontend](../frontend-integration.md).
Las continuidades y tablas inferiores describen cortes históricos del contrato.

## Continuidad FAV-01 — 2026-11-09

OpenAPI **0.10.0** añade favoritos personales de producto (GET/PUT/DELETE) y POST
`/customers/me/orders/{id}/repeat-preview`, solo CLIENTE/propietario. Mutaciones
y preview exigen Origin/CSRF. Repetición devuelve selección actual revisable y
avisos, sin crear orden ni alterar históricos; confirmación reutiliza POST `/orders`
con Idempotency-Key. [Diseño y límites](../favorites-implementation.md).
Referencias inferiores a favoritos/repetición pendientes corresponden a cortes anteriores.

## Continuidad CUS-01 — 2026-11-09

OpenAPI **0.9.0** añade GET `/api/v1/customers/me` y
`/api/v1/customers/me/orders`, solo CLIENTE/propietario con sesión vigente.
Perfil mínimo e historial de órdenes paginado en todos sus estados; detalle
reutiliza GET `/orders/{id}` con propiedad/snapshots ya existentes. Solo lectura,
sin edición, favoritos, recuperación, filtros de identidad ni nuevos permisos
administrativos. [Diseño y límites](../customers-implementation.md).
Referencias inferiores a perfil/historial pendiente describen cortes anteriores.

## Continuidad CASH-03 — 2026-11-09

OpenAPI **0.8.0** añade QR CASH opt-in en creación, emisión/reimpresión protegida
y escaneo exclusivo de caja, sin confirmar pago. Mantiene POST `/payments/cash`
como único cobro CASH. [Diseño, migración y límites](../cash-qr-implementation.md).
Las referencias de QR pendiente inferiores describen cortes anteriores.

## Continuidad TKT-02 — 2026-11-09

OpenAPI **0.7.0** añade POST `/api/v1/sales/{id}/ticket-access` para caja y GET
`/api/v1/guest-ticket` con permiso exclusivo en `X-Ticket-Token`. Emisión/reemisión
revoca anteriores sin ampliar las 24h desde pago. Solo comprobante CASH pagado,
nunca estado/historial ni registro. Tabla física `guest_ticket_tokens` existente,
sin migración. [Contrato funcional aprobado, implementación y evidencia](../tasks/TKT-02-guest-digital-ticket.md).
Pendientes QR de cobro/escaneo, frontend e integración humana. Las notas 0.6.0
inferiores conservan el corte previo, no el estado de esta operación nueva.

Entrega local CASH-01/02 — 2026-10-27: caja, cobro CASH por ID, venta y ticket
protegido. [Alcance](../cash-implementation.md). AUTH-02 local — 2026-10-31 añade el
registro de cliente exclusivamente con QR de ese ticket pagado, sin sesión automática.
El contrato vigente es OpenAPI 0.6.0; QR de cobro, ticket digital público, Stripe y
worker siguen pendientes. Rutas anteriores conservadas; LISTO CASH comprueba
pago/venta coherentes.

## Estado de entregas locales — 2026-10-31

OpenAPI 0.6.0 contiene auth/admin, catálogo, órdenes, caja/efectivo, ticket protegido y
registro QR de invitado. Las entregas CASH y AUTH-02 están implementadas y verificadas
localmente, pendientes de revisión humana/integración; Stripe, worker, QR de cobro,
ticket digital público, recuperación y perfil/historial continúan pendientes.
Las notas inferiores describen etapas históricas, no pendientes vigentes.

### Historial — 2026-10-21 y entrega inicial

Actualización 2026-10-21: health y las cuatro operaciones de catálogo de lectura
ya estaban implementadas/probadas. OpenAPI 0.2.0 era el contrato de esa entrega. Las
operaciones de escritura, auth y demás módulos siguen pendientes. La descripción
inferior de la entrega de Leonel se conserva como historial de revisión.

En la entrega inicial solo GET /api/v1/health estaba implementado. openapi.yaml
incorporaba además cuatro
lecturas del catálogo recibidas de Leonel, todavía sin implementación. Contrato
y ejemplos validados en revisión; ajustes pendientes en
[lista de correcciones](../database/correcciones-pendientes.md).

### Trabajo restante (reconciliado 2026-11-09)

La tabla distingue operaciones restantes de las ya presentes en OpenAPI 0.6.0;
no anuncia nuevas rutas disponibles. Convenciones aceptadas en ADR 0006;
validar esquemas y casos de error antes de implementar cada operación pendiente.

| Módulo    | Operaciones a especificar                                                                         | Criterios                                                                           |
| --------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| auth      | Recuperación por correo y reset administrativo; login/sesión/cambio ya disponibles                | AC-16/17                                                                            |
| catalog   | Cloudinary real; lecturas y CRUD administrativo ya disponibles                                    | ADR 0010: JPEG/PNG/WebP, una por producto, 5 MiB                                    |
| orders    | Expiración automática e historial; crear/consultar/asociar/LISTO ya disponibles                   | AC-01/02/10                                                                         |
| payments  | Crear/reutilizar Checkout y webhook con cuerpo raw; efectivo ya disponible                        | AC-03/05/07/08/09                                                                   |
| cash      | Caja, cierre e historial administrativo disponibles; revisar/integrar entrega local               | AC-04; responsable, cierre excepcional e historial de solo lectura                  |
| customers | Perfil/historial; búsqueda y consumo de token ticket ya disponibles                               | AC-11/12/13/14                                                                      |
| customers | Favoritos y repetir selección con catálogo actual                                                 | AC-19/21                                                                            |
| tickets   | Revisar/integrar TKT-02; acceso digital limitado y ticket CASH protegido implementados localmente | QR de cobro/escaneo y renderizado integrados en frontend; revisión humana pendiente |

Para cada operación: rol y propiedad, body/query/path, campos obligatorios y límites,
respuesta/códigos/ejemplos, idempotencia, regla y prueba. El ticket digital de invitado
usa en TKT-02 un permiso opaco de alcance limitado: no utilizar folio público ni QR de cobro
como autorización. El token de acceso usa el diseño físico existente `guest_ticket_tokens`.

Secuencia vigente: preparar perfil/historial y ticket digital; preparación/LISTO ya
están disponibles en ORD-01 con comprobaciones CASH posteriores. Construir
worker y correo antes de recuperación, y Stripe según sus dependencias.

Las reglas ya aceptadas deben figurar en cada operación: JWT cookie/CSRF,
roles y propiedad, LISTO por preparación/cajero/admin, responsable de caja,
recibido/cambio, límites de pedidos e Idempotency-Key para crear/cobrar efectivo.
Coordinar esquema con Leonel y entradas/respuestas con Enrique.
