# DOC-03 — Reconciliación de documentación (2026-11-27)

- Fecha: 2026-11-27.
- Responsable: asistente, por encargo de revisar y reconciliar la documentación.
- Revisor humano: Ángel; coordinación de contrato con Enrique si corresponde.
- Rama base y árbol revisado: `dev` tras `3c70247`.
- Estado: implementada y verificada localmente; pendiente de revisión humana.
- Alcance: documentación backend y frontend, contrato OpenAPI y una corrección
  mínima de frontend aprobada por el responsable (D-37).

## Objetivo y fuentes

Alinear los documentos vigentes con el código de `dev` después de la entrega de
caja en POS, supervisión administrativa, carrito lateral, favoritos, repetición y
QR CASH. Fuentes: código de `backend/src`, `frontend/unified/src`, pruebas,
Prisma/migraciones, `business-rules.md`, `permissions.md` y OpenAPI 0.12.0.

## Alcance y exclusiones

- Incluye índices, guías de caja/órdenes/integración, reglas y permisos, contrato,
  historial, cobertura de endpoints, estado de unificación, referencias visuales y
  notas de legado.
- Excluye reescribir evidencias históricas, migraciones aplicadas, secretos,
  resultados de proveedores reales, decisiones ADR y cambios de negocio no
  aprobados.
- La corrección de código se limita a permitir que el `CAJERO` abra su caja desde
  POS; se registra en `frontend/docs/tasks/FE-CASH-OPEN-pos-cashier-open.md`.

## Criterios de aceptación y trazabilidad

| ID  | Requisito y fuente                                                      | Implementación documental                                          | Verificación esperada                                                   |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| D01 | Separar estado vigente de historia (flujo §1/5)                         | Índices backend/frontend y notas de legado                         | Sin presentar pendientes históricos como actuales.                      |
| D02 | Reflejar caja, POS, QR, favoritos y repetición (código y pruebas)       | `README`, `cash-implementation`, `orders-implementation`, guías FE | Rutas, gates y límites coinciden con el código.                         |
| D03 | Contrato actual OpenAPI 0.12.0 y estado aprobado del historial de cajas | `openapi.yaml` y `contract-plan.md`                                | `npm run api:validate` correcto; 76 ejemplos conformes.                 |
| D04 | No inferir migración, despliegue ni proveedor real                      | Índices y guías operativas                                         | Pendientes operativos explícitos; sin aprobar Cloudinary/Stripe/correo. |
| D05 | Enlaces, formato y diff                                                 | Documentos afectados                                               | `format:check`, enlaces locales y `git diff --check`.                   |

## Decisiones aplicadas

- OpenAPI pasa de 0.11.0 a 0.12.0; `GET /api/v1/admin/cash-sessions` queda
  `approved-2026-11-27`.
- El cajero puede abrir su caja desde POS; Administración conserva el panel completo
  y el historial de solo lectura. La toma de órdenes exige caja propia abierta.
- Se conservan las versiones y evidencias anteriores como cortes históricos.

## Evidencia de entrega

| Comprobación ejecutada                 | Resultado                                      |
| -------------------------------------- | ---------------------------------------------- |
| `npm run api:validate` (backend)       | OpenAPI válido; 76 ejemplos conformes.         |
| `npm run format:check` (backend)       | Correcto en todo el backend.                   |
| Verificador local de enlaces           | Backend 293/0; frontend 395/0 inexistentes.    |
| `npm run lint` (frontend/unified)      | Correcto.                                      |
| `npm run typecheck` (frontend/unified) | Correcto.                                      |
| `npm run test` (frontend/unified)      | 807/807 en 51 archivos.                        |
| `npm run test:e2e` (frontend/unified)  | 95/95.                                         |
| `npm run build` (frontend/unified)     | Correcto; aviso existente de tamaño de bundle. |

No se ejecutaron migraciones, pruebas de integración backend, proveedores reales ni
operaciones sobre bases del proyecto. La revisión humana, la cámara física/HTTPS y
la aceptación funcional siguen pendientes.
