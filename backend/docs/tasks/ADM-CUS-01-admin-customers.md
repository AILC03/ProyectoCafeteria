# ADM-CUS-01 — Consulta, corrección y reset de NIP de clientes

- Fecha: 2026-11-27.
- Responsable: asistente, por encargo del responsable.
- Rama base: `dev`.
- Estado: implementada y verificada localmente; pendiente de revisión humana y
  aceptación funcional.

## Objetivo y alcance

Completar Administración → Clientes con consulta mínima, corrección auditada y reset
presencial de NIP, reutilizando la búsqueda exacta de caja, el `PATCH` administrativo
y el reset existentes.

- Incluye: `GET /api/v1/admin/customers/{id}` con identidad, nombre, teléfono y última
  venta pagada; pantalla de búsqueda/corrección/reset; pruebas HTTP/PostgreSQL,
  componente, E2E y axe.
- Excluye: listado general de clientes, correo, NIP en claro, favoritos, historial
  personal, cancelaciones, nuevas migraciones y cambios de cobro/órdenes.

## Criterios de aceptación

| ID    | Requisito                                                       | Verificación                       |
| ----- | --------------------------------------------------------------- | ---------------------------------- |
| CA-01 | Solo `ADMINISTRADOR`; 401/403 en consulta                       | Integración HTTP                   |
| CA-02 | Búsqueda exacta sin PII en URL y datos mínimos                  | Componente/E2E                     |
| CA-03 | Consulta con teléfono y última venta pagada o `null`            | Integración/unitarias              |
| CA-04 | Corrección con motivo, unicidad y auditoría sin alterar compras | Contratos existentes e integración |
| CA-05 | Reset con NIP temporal, motivo, verificación y última venta     | Integración/componente             |
| CA-06 | NIP no se devuelve, no se registra y se limpia de la vista      | Componente/E2E/backend             |
| CA-07 | Sin correo, favoritos ni historial personal                     | Contrato y pruebas                 |

## Evidencia ejecutada

| Comprobación                                    | Resultado                                                      |
| ----------------------------------------------- | -------------------------------------------------------------- |
| `npm run api:validate` (backend)                | OpenAPI válido; 77 ejemplos conformes.                         |
| `npm test` (backend)                            | 204/204 unitarias/HTTP; 212 integraciones omitidas por diseño. |
| `npm run test:integration` (backend)            | 212/212 en PostgreSQL aislado.                                 |
| `npm run lint` / `typecheck` (frontend/unified) | Correctos.                                                     |
| `npm test` (frontend/unified)                   | 833/833 en 55 archivos.                                        |
| `npm run test:e2e` (frontend/unified)           | 99/99.                                                         |
| `npm run build` (frontend/unified)              | Correcto; aviso preexistente de chunk >500 kB.                 |

No se ejecutaron migraciones, proveedores reales ni operaciones sobre bases del
proyecto. No hay commit ni aceptación humana. El reset exige que la venta mostrada
sea la última venta pagada asociada; si no existe, la interfaz bloquea la operación.

Revisión independiente: se detectaron y corrigieron un riesgo alto de respuestas
asíncronas aplicadas al cliente equivocado, el solapamiento corrección/reset y la
limpieza del NIP ante error. Riesgos residuales documentados: el reset no es
idempotente (ante red incierta debe reconsultarse el cliente), falta V-REAL y no se
registra el `recentSaleId` en la auditoría histórica del reset.
