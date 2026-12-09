# ADM-REPORTS-01 — Reportes administrativos con exportación PDF/XLSX

- **Estado:** implementado en `dev`; verificación local y revisión humana pendientes.
- **Responsable:** Ángel (backend). **Aprobación de alcance:** 2026-12-09.

## Alcance

- Exponer el espacio de reportes administrativos implementado en
  `backend/src/modules/sales/reports.*`:
  - catálogos de apoyo: `GET /admin/reports/workspace` y `GET /admin/reports/filters`;
  - reporte ejecutivo: `GET /admin/reports/overview` y exportaciones PDF/XLSX;
  - reporte de clientes: consulta y exportaciones PDF/XLSX;
  - reporte de pedidos: consulta y exportaciones PDF/XLSX;
  - reporte de caja: exportaciones PDF/XLSX.
- Documentar las mismas operaciones en OpenAPI 0.16.0.

## Decisiones

- Todas las operaciones son de solo lectura y exclusivas de ADMINISTRADOR.
- GERENTE no existe como rol operativo: no se autoriza en rutas ni en la
  comprobación de actor del repositorio.
- Las exportaciones XLSX/PDF son propuestas nuevas aceptadas con el mismo
  alcance de datos que su consulta JSON correspondiente.
- El reporte de clientes incluye nombre y número visible para uso
  administrativo; no expone NIP, correo, favoritos ni historial personal.
- Importes en centavos MXN como cadenas; IDs sin pérdida de precisión.

## Criterios

1. Las rutas de reportes exigen sesión vigente y rol ADMINISTRADOR.
2. Ninguna ruta de reportes permite escrituras ni body.
3. OpenAPI describe parámetros, respuestas, errores y tipos de archivo.
4. La documentación distingue lo implementado de lo verificado.
5. `format:check`, `typecheck`, `lint`, `api:validate`, `test` y `build` pasan.

## Exclusiones

- No se agregan escrituras, migraciones, dependencias ni secretos.
- No se habilita GERENTE ni acceso de otros roles.
- No se modifican históricos, cobros, cajas ni pedidos.

## Verificación

- `format:check`, `typecheck`, `lint`, `api:validate`, `test` (216/216) y `build`
  ejecutados localmente el 2026-12-09.
- `test:integration` ejecutado con PostgreSQL 17 aislado: 12 suites, 224/224
  pruebas aprobadas.
- `db:verify` no se ejecutó en esta tarea; no se presenta como aprobado.
