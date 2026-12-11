# Validación R2 — evidencia local y gates remotos

- Fecha: 2026-12-11.
- Alcance: consolidado de evidencia local T01–T30 y T30-CORR. No abre producción ni sustituye T36/T37/T41–T46.
- Runbook: [runbook-r2.md](runbook-r2.md). Deuda E2E: [e2e-known-failures.md](e2e-known-failures.md).

## 1. Matriz de tareas locales

| Tarea | Evidencia | Estado |
|---|---|---|
| T01 | [tooling-compatibility.md](tooling-compatibility.md) | Completada |
| T02 | [environment-inventory.md](environment-inventory.md) | Completada |
| T03 | [readiness-contract-proposal.md](readiness-contract-proposal.md) | Contrato aprobado |
| T04 | [viability-r2.md](viability-r2.md) | Opción B aprobada |
| T05 | [monitoring-alerts.md](monitoring-alerts.md) | Umbrales propuestos |
| T06–T09 | `backend/tests/edge-auth.test.ts`, `cors-csrf.test.ts`, `readiness.test.ts`, `pool.integration.test.ts` | Verdes |
| T10 | `backend/tests/create-admin.test.ts` | 13 verdes |
| T11 | `backend/tests/worker-backoff.test.ts` | 8 verdes |
| T12 | `backend/tests/integration/worker-leases.integration.test.ts` | 5 verdes |
| T13 | `backend/tests/worker-runtime.test.ts` + integración | 7 + 1 verdes |
| T14 | `worker-image-cleanup` unit + integración | 5 + 1 verdes |
| T15 | `worker-telemetry.test.ts`; caso backlog en `worker-leases.integration.test.ts` | 4 unit + caso integración compartido con T12 |
| T16–T19 | Worker proxy/config + same-origin | 990 FE verdes |
| T20 | `PinChangeRequiredPage.component.test.tsx` | 4 verdes |
| T21 | verificación/recuperación correo | 7 verdes |
| T22 | `worker-mail.test.ts`, `brevo.transport.test.ts`, integración outbox | Verdes |
| T23 | `.railway/railway.ts` typecheck/import; plan remoto pendiente | Local |
| T24 | `frontend-ci.yml`, Smoke E2E 9/9; full 84 fallos preexistentes | Completada con deuda |
| T25 | `backup-script.test.ts` | 10 verdes |
| T26 | `retention-policy.test.ts` | 12 verdes |
| T27 | `backup-workflow.test.ts` | 5 verdes; no ejecutado |
| T28 | `operations-check.test.ts` | 6 verdes; gate off |
| T29 | `runbook-r2.md`, `validation-r2.md` | Documentado |
| T30-CORR | `prisma/schema.prisma`, migración `20261211_align_updated_at_defaults` | `db:verify` 22 OK; upgrade sintético |
| T30 | Matriz BE/FE/Wrangler/restore/VIS | Completada con deuda E2E preexistente |

## 2. Evidencia de ejecución local (T30, ejecución `local-2026-12-11T23:07Z`)

- Backend (`local-2026-12-11T23:07Z`): `db:validate`, `db:verify:docker` (PostgreSQL 17.11, 22 comprobaciones, mutantes C01–C04), `typecheck`, `lint`, `api:validate`, `build` OK. Evidencia: [evidence/t30/corrections-results.json](evidence/t30/corrections-results.json).
- Backend unitarias: **333 passed / 243 skipped** (misma ejecución).
- Integración PostgreSQL 17 aislada: **17 archivos, 243 pruebas**, todas verdes (`local-2026-12-11T23:07Z`).
- Frontend (`local-2026-12-11T23:09Z`): `lint`, `typecheck`, **990 unit/component**, `build`, `worker:types`, `worker:dry-run` OK.
- E2E Smoke: **9/9** (`local-2026-12-11T23:09Z`). E2E completo: **40 passed / 84 failed** (`local-2026-12-11T23:20Z`), misma deuda preexistente en [e2e-known-failures.md](e2e-known-failures.md); no se declara verde.
- Restore local (`local-2026-12-11T23:12Z`): `pg_dump -Fc` + `pg_restore --exit-on-error` sobre PostgreSQL 17 desechable con tabla sintética; restauración completada y consulta ejecutada.
- VIS (`local-2026-12-11T23:19Z`): capturas del cambio obligatorio de NIP en [1280×800](evidence/t30/pin-change-1280x800.png), [768×1024](evidence/t30/pin-change-768x1024.png) y [390×844](evidence/t30/pin-change-390x844.png), axe sin violaciones. Aceptación visual humana final en T47.
- `format:check` mantiene un aviso preexistente ajeno en `docs/tasks/STORE-HOURS-01-order-hours.md`.
- `git diff --check` sin errores. No se usaron secretos reales, R2, Brevo, Cloudinary, Stripe, Railway ni Cloudflare. Ejecución local, sin run ID de GitHub Actions.

## 3. Deuda y límites

- **E2E completo:** 84 fallos preexistentes (dashboard/admin/operativa), documentados y no bloqueantes temporalmente. Debe volver a ser bloqueante antes de aceptación comercial.
- **T23:** `railway config plan` remoto no ejecutado; sin verificación de deletes.
- **T27/T28:** workflows preparados con gates off; no ejecutados con secretos/R2/Railway.
- **T31–T46:** BLOCKED hasta autorización individual de cuenta, entorno, credenciales, gasto y dataset.
- **T36:** una restauración puntual no acredita RPO/RTO.
- **T37:** obligatorio para RPO≤24 h / RTO≤4 h sostenidos; si no se mide, registrar BLOCKED.
- **VIS:** capturas 1280×800, 768×1024 y 390×844 en [evidence/t30/](evidence/t30/), axe sin violaciones; aceptación humana final en T47.

## 4. Criterio de aceptación

No se declara producción lista. La aceptación final requiere:
1. T30 local completo y VIS aplicable.
2. T31–T35 QA autorizados y verificados.
3. T36 restore puntual y T37 ventana sostenida.
4. T38–T46 pruebas externas autorizadas.
5. Deuda E2E corregida y suite completa bloqueante.
6. Revisión independiente de T47 sin hallazgos bloqueantes.
