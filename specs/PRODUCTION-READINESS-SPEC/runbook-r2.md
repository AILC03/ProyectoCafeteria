# Runbook R2 — preparación, operación y recuperación

- Fecha: 2026-12-11.
- Alcance: preparación local/documental. **Ningún recurso remoto fue creado, desplegado ni activado.** Las operaciones externas requieren autorización propia (T31–T46).
- Spec/plan: [spec.md](spec.md), [plan.md](plan.md), [task.md](task.md).
- Inventario de variables: [environment-inventory.md](environment-inventory.md).
- Política GFS: [retention-policy.md](retention-policy.md), [r2-retention-policy.json](r2-retention-policy.json).

## 1. Prerrequisitos

- Node 22 (`.nvmrc` 22.14 en `frontend/unified/`; Railway propone `RAILPACK_NODE_VERSION=22.24.0`).
- PostgreSQL 17 para pruebas locales; nunca apuntar a producción.
- Herramientas de backup: `pg_dump`, `age`, AWS CLI (R2 S3-compatible), `@railway/cli` 5.80.3.
- Secretos fuera del repositorio: Railway API token, clave SSH, R2 writer/read-only/admin separados, `AGE_PUBLIC_RECIPIENT` y clave privada age custodiada fuera de GitHub y del bucket.
- Directorios: API/worker en `backend/`; Worker/assets y config Wrangler en `frontend/unified/`; IaC en `backend/.railway/railway.ts`.

## 2. Variables y gates

| Variable/gate | Servicio | Estado |
|---|---|---|
| `DATABASE_URL`, pools API/worker | API/worker | Configurar en Railway; nunca imprimir |
| `EDGE_PROXY_SECRET` | API | 64 hex, secreto compartido con el Worker |
| `AUTH_JWT_SECRET`, `AUTH_CSRF_SECRET` | API | Secretos distintos |
| `OUTBOX_ENCRYPTION_KEY`, `MAIL_FROM` | API/worker | Correo durable; API encola, worker envía |
| `BREVO_API_KEY` | Worker | Transporte HTTPS; no en API |
| `CLOUDINARY_*` | API/worker | Imágenes y limpieza |
| `FRONTEND_ORIGIN`, `PUBLIC_FRONTEND_ORIGIN` | API/Worker/Electron | Origen exacto; QR/enlaces |
| `VITE_API_BASE_URL` | Frontend dev | Solo desarrollo; producción fuerza `/api/v1` |
| `API_ORIGIN` | Cloudflare Worker | Host HTTPS fijo de Railway QA |
| `AGE_PUBLIC_RECIPIENT` | GitHub Actions | Recipiente público; no es secreto |
| `BACKUP_ENABLED` | GitHub Actions | **false** por defecto |
| `BACKUP_CADENCE_HOURS` | GitHub Actions | 12 aprobado; metadata, no cambia el cron |
| `OPS_MONITORING_ENABLED` | GitHub Actions | **false** por defecto |
| `R2_*` writer/read-only/admin | GitHub/restore | Credenciales separadas; admin fuera de CI |

PostgreSQL: volumen máximo 0,5 GB en el plan de referencia; alertar a 70%/85% de uso y vigilar conexiones frente al pool API 5 + worker 2. `BACKUP_CADENCE_HOURS` solo etiqueta el manifiesto: cambiar la frecuencia real exige editar el cron con aprobación.

## 3. Despliegue reproducible (no ejecutado)

1. Autorizar Railway QA (T31) con proyecto/entorno/budget; revisar `.railway/railway.ts` en modo lectura.
2. API: build `npm ci --include=dev && npm run build`, start `node dist/server.js`, healthcheck `/api/v1/ready`, predeploy `npx prisma migrate deploy`.
3. Worker: mismo build, start `node dist/worker/main.js`, sin migración.
4. PostgreSQL privado; no habilitar TCP Proxy público.
5. Cloudflare Worker: `npm run build`, `npm run worker:types`, `npm run worker:dry-run`; desplegar solo con autorización T33.
6. Configurar secretos por canal sealed; ejecutar smoke QA sintético.

**Migraciones:** solo `prisma migrate deploy` desde predeploy API. Prohibidos `migrate reset`, `migrate dev`, `db:prepare` y restore sobre la base real. La migración correctiva `20261211_align_updated_at_defaults` solo retira defaults de `updated_at`; no altera tipos ni datos y se aplica igual en instalación limpia y upgrade.

## 4. Administrador inicial

- Usar `backend/scripts/create-admin.ts` con TTY; local o `--remote` por túnel loopback autorizado (T40).
- Contraseña oculta, Argon2id, creación única; si existe no se modifica.
- No usar seed con contraseña, endpoint público ni SQL manual.
- Evidencia remota pendiente de T40.

## 5. Backup cifrado y GFS

1. Workflow `.github/workflows/postgres-backup.yml`, gate `BACKUP_ENABLED`, schedule 00/12 UTC.
2. Túnel `railway connect postgres --tunnel-only`; capturar salida y no imprimir URL.
3. `pg_dump --format=custom`, validar `PGDMP`, cifrar con age, borrar plaintext.
4. Subir a R2 y verificar por `head-object` tamaño/SHA-256 antes de escribir `state/last-success.json`.
5. Retry 3 intentos × 300 s; fallo definitivo alerta y **no** avanza frescura.
6. Rotación 7 diarios/1 intradía/4 semanales/3 mensuales; locks 7/1/28/90 días y lifecycle 8/2/35/120 días. Lock prevalece; puede haber hasta 16 objetos mientras un mensual viejo sigue bloqueado.
7. R2 real, bucket, tokens, locks y schedule están **no ejecutados** (T34/T35).

## 6. Restauración aislada

1. Descifrar con clave privada fuera de GitHub; verificar checksum.
2. `pg_restore --exit-on-error` a PostgreSQL 17 aislado/QA; nunca sobre el origen.
3. Verificar constraints, conteos, ventas/caja/pagos y `/ready`.
4. Registrar duración y fecha. **T36** es evidencia puntual; **T37** debe medir RPO/RTO sostenido. No declarar RPO≤24 h/RTO≤4 h sin T37.

## 7. Monitoreo

- `/health` liveness sin DB; `/ready` readiness con `SELECT 1` y 503 genérico.
- Worker: heartbeat 5 min y backlog PENDING/FAILED/oldestDue saneado.
- `operations-check` horario con `OPS_MONITORING_ENABLED`; umbrales en [monitoring-alerts.md](monitoring-alerts.md). Hoy evalúa un **fixture/estado saneado**, no consulta Railway/R2/Cloudflare reales; la conexión a fuentes reales queda para T35/T45 y no debe presentarse como monitoreo activo.
- Alertas backup: warning 20 h, crítico 24 h; fallo de backup alerta inmediata.
- UptimeRobot solo con plan always-on y autorización T46; no despertar Railway Free.
- E2E completo no es bloqueante temporalmente; deuda en [e2e-known-failures.md](e2e-known-failures.md), debe resolverse antes de aceptación comercial.

## 8. Rollback

- API/worker: volver a la versión anterior de Railway y conservar `/ready`; no revertir migraciones aplicadas sin plan aprobado.
- Worker: SIGTERM, esperar cierre y desconectar; leases permiten recuperación.
- Cloudflare: mantener versión anterior del Worker y secretos; no borrar assets.
- R2: restaurar locks/lifecycle anteriores con credenciales admin; no borrar bucket.
- Si el backup falla, conservar último objeto válido y no actualizar frescura.

## 9. Costos y límites

- Opción B aprobada: ~USD 3,90/mes incremental estimado (12 h, 100 MB, repo privado), sujeto a medición T35.
- R2 Free 10 GB compartidos; 15 objetos estables / hasta 16 transitorios (~1,6 GB con 100 MB).
- GitHub Actions comparte crédito con CI/ops-check; Railway egress del túnel se cobra aparte.
- Cualquier cargo, upgrade, plan always-on o recurso nuevo requiere autorización explícita.

Roles operativos (custodio de clave, ejecutor de restore, aprobador de gasto, responsable y suplente) están **por designar**; ver [monitoring-alerts.md](monitoring-alerts.md) §3. No se inventan nombres.

## 10. Estado

- T01–T28 locales preparados y verificados según `validation-r2.md`.
- T31–T46: **BLOCKED** por autorización/recursos; no se declaran ejecutados.
- T47 no abre producción; T37 debe aportar RPO/RTO sostenido o registrar BLOCKED.
