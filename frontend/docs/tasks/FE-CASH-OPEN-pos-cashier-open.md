# FE-CASH-OPEN — Apertura de caja por el cajero desde POS

- Fecha: 2026-11-27.
- Responsable: asistente, por encargo de reconciliar documentación y corregir el
  bloqueo detectado.
- Revisor humano: Ángel; aprobación explícita de D-37.
- Rama base: `dev`, árbol limpio salvo este encargo.
- Estado: implementada y verificada localmente; pendiente de revisión humana.

## Objetivo y fuentes

Permitir que un `CAJERO` abra su propia caja desde el POS sin perder el bloqueo de
toma de órdenes hasta que `GET /api/v1/cash-sessions/current` confirme una sesión
propia abierta.

Fuentes: `backend/docs/business-rules.md` (BR-CASH-006/007),
`backend/docs/permissions.md`, OpenAPI 0.12.0, `FRONTEND-UNIFICATION-SPEC.md` y la
decisión D-37.

## Alcance y exclusiones

- Incluye reutilizar `CashSessionPanel` con una opción explícita de apertura en POS,
  conservar el cierre y el resumen en Administración, y ajustar las pruebas que
  asumían que el POS no permitía abrir caja.
- Excluye cobrar o cerrar cajas ajenas, roles nuevos, cambios de backend, Stripe,
  cámara física, migraciones y almacenamiento de tokens.

## Criterios de aceptación

| ID | Requisito | Implementación | Verificación |
| --- | --- | --- | --- |
| CA-01 | El cajero abre su caja desde POS | `CashSessionPanel` con `allowOpen` y `PosPage` | Componente y E2E de apertura |
| CA-02 | Sin caja propia, no se toman órdenes | `cashReady` y bloqueo de borrador existentes | Producto deshabilitado y 409 real |
| CA-03 | Caja ajena no se cobra ni cierra | Reglas de propietario existentes | E2E de caja ajena |
| CA-04 | Administración conserva panel e historial | `AdminCashPage` y `GET /admin/cash-sessions` | Componente y E2E administrativo |
| CA-05 | Sin regresiones de cobro/ticket | Flujo CASH existente | Suite E2E de pago y ticket |

## Evidencia ejecutada

En `frontend/unified` con Node v22.14.0:

- `npm run lint`: correcto.
- `npm run typecheck`: correcto.
- `npm run test`: 807/807 en 51 archivos.
- `npm run test:e2e`: 95/95.
- `npm run build`: correcto, con el aviso existente de tamaño de bundle.

No se ejecutaron migraciones, proveedores reales, cámara física ni pruebas contra
bases del proyecto. La revisión humana y la aceptación funcional siguen pendientes.
