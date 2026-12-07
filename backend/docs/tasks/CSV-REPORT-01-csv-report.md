# CSV-REPORT-01 — Cabecera legible y CSV de reporte

- **Estado:** implementado y verificado localmente; pendiente de revisión, commit y aceptación.

## Alcance

- Mejorar la cabecera/metadatos de los cinco CSV técnicos existentes sin cambiar sus columnas ni tipos.
- Añadir cinco exportaciones CSV de reporte legible, una por capacidad:
  - ventas
  - serie de ventas
  - ranking de productos
  - productos sin movimiento
  - participación por categorías
- El reporte incluye título, metadatos legibles, resumen y detalle localizado; conserva el CSV técnico para integraciones.

## Fuentes

- `frontend/docs/specs/dashboard-admin/contracts/E2-csv-contract.md`
- `backend/src/modules/sales/sales.export.ts`
- `backend/src/shared/http/csv.ts`
- `backend/src/modules/sales/sales.routes.ts`
- `backend/src/modules/sales/sales.service.ts`
- `backend/docs/api/openapi.yaml`
- Reporte Excel de referencia: `buildSeriesXlsx` en `sales.export.ts`

## Criterios

1. Los CSV técnicos actuales conservan rutas, columnas, orden y tipos.
2. Sus metadatos añaden `title`, `periodLabel`, `methodLabel` y `generatedAtLocal`; ranking usa el mismo pie común.
3. Cada nuevo endpoint `*-report.csv` acepta los mismos parámetros estrictos que su exportación técnica.
4. El CSV de reporte usa UTF-8 con BOM, coma, CRLF, RFC 4180 y antifórmulas; incluye `#report`, `#meta`, `#summary`, `#data`, encabezado en español y filas localizadas.
5. Importes de reporte en MXN decimal legible; el CSV técnico mantiene centavos exactos.
6. Sin cambios de permisos: solo ADMINISTRADOR.
7. OpenAPI, pruebas unitarias, frontend y descarga quedan actualizados.

## Exclusiones

- No se elimina ni se redefine el contrato CSV técnico aceptado.
- No se añaden XLSX nuevos, gráficas en CSV, endpoints de mutación ni dependencias.
- No se exportan datos personales nuevos.

## Verificación ejecutada

- Backend: `format:check`, `lint`, `typecheck`, `build`, `api:validate`, `test` (211/211) y `test:integration` (todas las suites, incluida dashboard-csv 16/16).
- Frontend: `typecheck`, `lint`, `build` y `test` (955/955).
- OpenAPI: 87 ejemplos conformes.
- Se detectó y corrigió una regresión en `truncated` del ranking al reutilizar `footerMetadata`.
- No se hizo commit ni push; queda pendiente de autorización.
