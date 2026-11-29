# Órdenes — primera entrega ORD-01

Continuidad CASH-01/02 — 2026-10-27: [cobro efectivo y ticket](cash-implementation.md)
implementados localmente. CASH ahora exige pago SUCCEEDED y venta coherente al
marcar LISTO, además de estado/paidAt. Las exclusiones inferiores corresponden
a la entrega histórica ORD-01. AUTH-02 añadió registro final por QR de ticket el
2026-10-31; OpenAPI vigente 0.13.0. Stripe/worker siguen pendientes. No se cambió
cálculo ni snapshots de órdenes. Desde el 2026-11-27, `POST /cashier/orders` exige
caja propia abierta (BR-CASH-006); la orden móvil conserva su contrato.
Ver [estado reconciliado](README.md).

Continuidad E3-01 — 2026-11-27: `GET /api/v1/admin/orders` añade un listado de solo
lectura para ADMINISTRADOR, filtrado por creación UTC, estado, origen y método, con
cursor. Devuelve un resumen mínimo sin cliente, invitado ni líneas; el detalle usa
`GET /orders/{id}`. No cobra, cancela ni modifica estados. Contrato OpenAPI 0.13.0.
[Contrato, criterios y evidencia](tasks/ADM-ORD-01-admin-order-list.md).

2026-10-26. Implementado y verificado en `dev`; pendiente de revisión humana y
fusión hacia `main`.
Fuentes y criterios: [tarea ORD-01](tasks/ORD-01-pending-orders.md).
Contrato aditivo: [OpenAPI 0.4.0](api/openapi.yaml).

## Operaciones

Todas llevan prefijo `/api/v1`; respuestas privadas y de creación con `Cache-Control: no-store`.

| Método/ruta                         | Acceso y función                                                           |
| ----------------------------------- | -------------------------------------------------------------------------- |
| POST /orders                        | Invitado o CLIENTE; crea móvil, CASH o STRIPE fijo                         |
| POST /cashier/orders                | CAJERO/ADMINISTRADOR; crea caja, CASH fijo                                 |
| GET /orders/{id}                    | Cliente: propia; cajero/admin: operación; preparación: solo EN_PREPARACION |
| GET /preparation/orders             | Preparación/cajero/admin; solo EN_PREPARACION, paginado                    |
| POST /orders/{id}/ready             | Preparación/cajero/admin; EN_PREPARACION pagada → LISTO                    |
| POST /cashier/customers/search      | Cajero/admin; búsqueda exacta mínima de cliente activo                     |
| PATCH /cashier/orders/{id}/customer | Cajero/admin; asocia cliente antes de pago/vencimiento                     |

No hay consulta pública por folio ni historial de invitado. Los clientes no consultan
órdenes ajenas (404). PREPARACION deja de ver detalle cuando sale de EN_PREPARACION;
cajero/admin conservan consulta operativa, y el cliente asociado conserva consulta propia.
La lista de preparación devuelve resumen con folio/nombre de invitado opcional;
su detalle se obtiene por ID con los permisos anteriores. No se implementó listado
general ni historial paginado de cliente en esta entrega.

## Crear y reintentar

Obtener bootstrap CSRF con `GET /auth/csrf`; enviar Origin configurado,
credenciales del navegador, `X-CSRF-Token` y `Idempotency-Key` UUID v4 aleatorio.
También el invitado exige CSRF. Una cookie de acceso inválida o una sesión que
requiere renovación no se degrada a invitado. No imprimir valores de cabeceras.

```json
{
  "paymentMethod": "CASH",
  "items": [{ "productId": "1", "quantity": 2, "optionValueIds": [] }]
}
```

IDs ilustrativos: obtener IDs y opciones del catálogo real de pruebas; los mínimos
obligatorios deben cumplirse. `optionValueIds` omitido equivale a `[]`. Opcional
`guestName` solo para invitado, no cliente autenticado. Caja admite además
`customer: {identifier, confirmedName}`; es excluyente con guestName. Nunca aceptar
precio, total, source, estado, customerId ni snapshots aportados por cliente.
El cliente móvil se asocia desde su sesión, no desde entrada manipulable.

Se permiten 1–50 líneas, 1–99 unidades por línea; suma máxima 9999900 centavos.
La selección de opciones es un conjunto de IDs únicos por línea. Se valida
pertenencia, grupo/valor vigente, disponibilidad, mínimos/máximos y alcance:
GLOBAL usa precio global y override NULL; PER_PRODUCT usa override y global NULL.
El backend calcula `(base + recargos) * cantidad` con BIGINT; IDs/dinero son strings
en HTTP. Guarda nombres/precios de producto, grupo y opción como snapshots.
Catálogo posterior no cambia la orden ni el resultado original idempotente.

Cada orden nace PENDIENTE_PAGO con plazo de 30 minutos y folio `A` + ID identity
rellenado a mínimo seis dígitos, conforme ADR 0011. Es único bajo concurrencia,
puede tener huecos y **no es un secreto ni un permiso**.

Idempotencia: ámbito por canal y actor (usuario; invitado sin cuenta usa ámbito
guest), hash SHA-256 de clave y entrada canónica validada. Orden de propiedades
JSON no cambia el hash; el orden de arrays sí. Por 48 horas la misma entrada devuelve
201 y exactamente la respuesta original persistida, no el estado actualizado.
Otra entrada válida con la misma clave devuelve 409 IDEMPOTENCY_CONFLICT.
Después del plazo, reutilizarla representa una operación nueva. La clave nunca
concede consulta por GET. Fallo de validación/negocio hace rollback sin orden ni
registro de éxito; no hay reservas parciales visibles entre transacciones.

## Asociación y preparación

Búsqueda por POST con `{identifier}`: número C o teléfono MX (+52/diez dígitos),
normalizado y exacto, sin listado/prefijo. Solo devuelve `id`, `name`,
`customerNumber`; nunca correo, NIP, teléfono o historial. Confirmar el nombre
vigente con `{identifier, confirmedName}` al crear caja o asociar. Nombre distinto
produce 409; cliente inexistente/inactivo produce 404. No se crea cuenta.

Asociación bloquea la orden y revalida PENDIENTE_PAGO, paidAt NULL y plazo no vencido;
al asociar borra guestName y registra auditoría sin el cuerpo personal de entrada.
No reasocia después del pago ni simula el futuro registro por QR.

Preparación solo lista EN_PREPARACION. POST ready exige `{}` y CSRF, bloquea orden
y revalida EN_PREPARACION con paidAt no nulo; guarda LISTO, actor y fecha, más
auditoría. Una carrera tiene un ganador; repetición/otro estado devuelve 409 sin
sobrescribir fecha/actor. LISTO sale de preparación y permanece en BD.

## Persistencia y límites de alcance al cierre ORD-01 (2026-10-26)

No se necesita migración: esquema actual incluye órdenes, snapshots, idempotencia,
readyAt y readyByEmployeeId. No se editaron migraciones aplicadas.
Creación/snapshots usa el lock de catálogo (2026,1) compartido con administración;
la idempotencia se serializa con lock por canal/actor/hash de clave. Se revalidan
sesión, usuario y rol vigente dentro de la transacción. Reintentos limitados para
errores de deadlock/serialización reconocidos. Sin llamadas externas bajo locks.

El CHECK existente exige hash para CASH: se reserva un hash aleatorio interno,
descartando el valor original. No se devuelve token ni QR y no sirve para cobrar.
Su futura emisión/reemisión deberá implementarse con su propio flujo autorizado.

**No hay caja ni cobro efectivo, Checkout/Stripe, pagos, webhooks, ventas, tickets,
QR, correo, worker, reembolsos o expiración automática en esta entrega.** Desde el
2026-11-27, la orden móvil (`POST /orders`) sigue sin exigir caja, pero la orden de
caja (`POST /cashier/orders`) exige una sesión abierta del propio empleado y
responde 409 `ORDER_CONFLICT` sin ella. La restricción de responsable del cobro se
mantiene. STRIPE solo se guarda como método elegido, no se contacta al proveedor.
Vencer paymentExpiresAt no cambia por sí solo el estado; no afirmar que el módulo
completa el flujo de compra. No hay endpoint para forzar EN_PREPARACION o paidAt.
Los tests de LISTO usan fixtures SQL de una orden pagada explícitamente aislados.
Cloudinary continúa simulado; auth/admin no se han rediseñado.

## Verificación

Unitarias/HTTP de validación/precios y una suite HTTP+PostgreSQL aislada para
creación, permisos, CSRF, límites, snapshots, idempotencia, 50 folios concurrentes,
locks, búsqueda mínima, asociación y LISTO. Se valida respuesta real contra OpenAPI.
El runner `npm run test:integration` descubre el nuevo archivo automáticamente y
crea/elimina solo bases propias `cafeteria_catalog_*` sobre PostgreSQL 17.
`npm test` omite esas integraciones si no se usa el runner dedicado.

El generador `node scripts/update-orders-contract.mjs` añade/reemplaza operaciones
y esquemas ORD-01. Para reconstruir el contrato completo actual, ejecutar en orden
`npm run api:features`, `node scripts/update-orders-contract.mjs`,
`node scripts/update-cash-contract.mjs` y `node scripts/update-registration-contract.mjs`;
después, formatear el YAML, revisar el diff y ejecutar `npm run api:validate`.
No detener la regeneración en metadatos 0.3.0/0.4.0/0.5.0 ni asumir que regenerar
equivale a verificar compatibilidad de operaciones posteriores.
Los resultados reales de cierre y cualquier bloqueo están en la tarea ORD-01.
