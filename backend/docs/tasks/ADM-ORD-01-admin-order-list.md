# ADM-ORD-01 — Listado administrativo de pedidos

- Fecha: 2026-11-27.
- Responsable: asistente, por encargo y contrato aprobado por Ángel.
- Rama base: `dev`.
- Estado: implementada y verificada localmente; pendiente de revisión humana y
  aceptación funcional.

## Objetivo y alcance

Añadir `GET /api/v1/admin/orders` como listado de solo lectura para Administración →
Pedidos, con filtros por creación UTC, estado, origen y método de pago, paginación
por cursor y detalle autorizado mediante `GET /api/v1/orders/{id}`.

- Incluye: contrato OpenAPI 0.13.0, validación estricta, permisos de
  `ADMINISTRADOR`, consulta keyset, respuesta mínima sin datos personales ni líneas,
  pruebas HTTP/PostgreSQL y pantalla de administración con filtros y detalle.
- Excluye: cobro, cancelación, cambio de estado, marcado LISTO, exportación CSV,
  datos personales en el listado, nuevas migraciones, dependencias o proveedores.

## Criterios de aceptación

| ID    | Requisito                                                           | Verificación             |
| ----- | ------------------------------------------------------------------- | ------------------------ |
| CA-01 | Solo `ADMINISTRADOR`; 401 invitado y 403 otros roles                | Integración HTTP         |
| CA-02 | `from`/`to` UTC obligatorios, `[from,to)` y máximo 366 días         | Validación e integración |
| CA-03 | Filtros `status`, `source`, `method`; `limit` 1–100 y cursor propio | Integración y unitarias  |
| CA-04 | Orden descendente estable por `createdAt`/`id` con microsegundos    | Integración              |
| CA-05 | DTO mínimo sin cliente, invitado, líneas ni secretos                | Contrato y pruebas       |
| CA-06 | Sin escrituras: conteos de órdenes, pagos y ventas intactos         | Integración              |
| CA-07 | Frontend con filtros, paginación, detalle y estados vacío/error     | Componente y E2E         |

## Evidencia ejecutada

| Comprobación                                    | Resultado                                                      |
| ----------------------------------------------- | -------------------------------------------------------------- |
| `npm run api:validate` (backend)                | OpenAPI válido; 77 ejemplos conformes.                         |
| `npm run lint` / `typecheck` (backend)          | Correctos.                                                     |
| `npm test` (backend)                            | 204/204 unitarias/HTTP; 210 integraciones omitidas por diseño. |
| `npm run test:integration` (backend)            | 210/210 en PostgreSQL aislado.                                 |
| `npm run lint` / `typecheck` (frontend/unified) | Correctos.                                                     |
| `npm test` (frontend/unified)                   | 817/817 en 53 archivos.                                        |
| `npm run test:e2e` (frontend/unified)           | 97/97.                                                         |
| `npm run build` (frontend/unified)              | Correcto; aviso preexistente de chunk >500 kB.                 |

No se ejecutaron migraciones, proveedores reales ni operaciones sobre bases del
proyecto. No hay commit ni aceptación humana. Revisión independiente: dos
bloqueantes detectados y corregidos (tipo real de `quantity` y pérdida de
microsegundos en cursor/rango); re-revisión sin bloqueantes restantes. Riesgo residual: el listado ordena por
`(created_at,id)` sin índice compuesto; antes de producción debe medirse el coste con
volumen representativo y, si corresponde, aprobar una migración específica.
