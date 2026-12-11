# T02 — Inventario de variables de entorno

- Fecha: 2026-12-10.
- Tarea: T02 de [task.md](task.md).
- Alcance: inventario documental de variables existentes y propuestas por servicio. No se abrió `.env`, `.env.local` ni se leyeron valores secretos; no se crearon recursos.
- Fuentes principales: `backend/src/config/*`, `backend/src/server.ts`, `backend/src/worker/*`, `backend/prisma.config.ts`, `backend/.env.example`, `frontend/unified/vite.config.ts`, `frontend/unified/src/shared/api/client.ts`, `frontend/unified/playwright*.ts`, `frontend/unified/e2e-live/*`, scripts de pruebas y [backend/.env.example](../../backend/.env.example).

## 1. Variables actuales de API y worker

| Variable | Servicio | Obligatoria | Formato/valores | Sensible | Notas |
|---|---|---|---|---|---|
| `NODE_ENV` | API, worker, Prisma | No; default `development` | `development`, `test`, `production` | No | En producción el worker actual falla cerrado; no se autoriza runtime real todavía. |
| `PORT` | API | No; default `3000` | Entero 1–65535 | No | El worker no escucha HTTP. |
| `FRONTEND_ORIGIN` | API, worker, Electron | No; default `http://localhost:5173` | URL de origen exacta, sin path/query/credenciales | No | En producción debe ser HTTPS; CORS/CSRF dependen de este valor. Electron la usa como alternativa para construir `/terminal`. |
| `PUBLIC_FRONTEND_ORIGIN` | API, worker | No | URL de origen exacta | No | Si falta, se usa `FRONTEND_ORIGIN`; aparece en QR/enlaces de correo. |
| `CATALOG_RATE_LIMIT` | API | No; default `120` | Entero 1–10000 por IP/minuto | No | Rate limit en memoria; no sustituye el bloqueo de login. |
| `API_DATABASE_POOL_MAX` | API | No; default `5` | Entero 1–20 | No | Pool de API; no reduce el pool worker. |
| `WORKER_DATABASE_POOL_MAX` | Worker | No; default `2` | Entero 1–20 | No | Pool del worker; total inicial API+worker 7. |
| `WORKER_POLL_MIN_MS` | Worker | No; default `1000` | Entero 1000–15000 ms | No | Espera inicial/mínima del backoff; no puede superar `WORKER_POLL_MAX_MS`. |
| `WORKER_POLL_MAX_MS` | Worker | No; default `15000` | Entero 1000–15000 ms | No | Techo del backoff; trabajo nuevo reinicia a `WORKER_POLL_MIN_MS`. |
| `EDGE_PROXY_SECRET` | API | No en dev/test; **sí en producción** | 64 hex | **Sí** | Secreto servidor-a-servidor del Worker; si falta en producción la API no arranca. La API acepta la IP del cliente solo en `x-cafeteria-client-ip` después de validar el secreto; el Worker debe pisar cabeceras del navegador. No va al frontend. |
| `DATABASE_URL` | API, worker, Prisma | **Sí** | URL `postgresql://` o `postgres://` | **Sí** | Contiene credenciales; nunca imprimir, versionar ni pasar a logs/artefactos. |
| `SHADOW_DATABASE_URL` | Prisma/migraciones | No | URL PostgreSQL de base vacía | **Sí** | Solo para migraciones; no usar la base principal. |
| `AUTH_JWT_SECRET` | API | Condicional | 64+ caracteres hex | **Sí** | Si faltan JWT y CSRF, auth queda deshabilitada; si se define solo una, el arranque falla. En producción se exige. |
| `AUTH_CSRF_SECRET` | API | Condicional | 64+ caracteres hex | **Sí** | Debe ser distinta de `AUTH_JWT_SECRET`; definir solo una falla cerrado. |
| `AUTH_ISSUER` | API | No; default `cafeteria-api` | Texto no vacío | No | Emisor JWT. |
| `AUTH_AUDIENCE` | API | No; default `cafeteria-web` | Texto no vacío | No | Audiencia JWT. |
| `AUTH_IP_LIMIT` | API | No; default `20` | Entero 1–100 | No | Límite de intentos por IP. |
| `CLOUDINARY_CLOUD_NAME` | API | No | Alfanumérico, `_` o `-` | No | Si las tres claves Cloudinary faltan, imágenes quedan deshabilitadas. |
| `CLOUDINARY_API_KEY` | API | Condicional | Texto | **Sí** | Configuración parcial falla de forma cerrada. |
| `CLOUDINARY_API_SECRET` | API | Condicional | Texto | **Sí** | Nunca llega al frontend ni al bundle. |
| `TICKET_ENCRYPTION_KEY` | API, worker | Condicional | 64 hex (32 bytes) | **Sí** | Necesaria para cobros de invitado/QR; no compartir con auth. Sin ella, esos flujos devuelven 503. |
| `TICKET_KEY_VERSION` | API, worker | No; default `v1` | 1–32 caracteres `[A-Za-z0-9_-]` | No | Debe conservarse mientras existan tickets cifrados. |
| `OUTBOX_ENCRYPTION_KEY` | API, worker | Condicional | 64 hex (32 bytes) | **Sí** | Necesaria para correo/outbox; falla cerrado si falta. No reutilizar claves de auth/tickets. |
| `OUTBOX_KEY_VERSION` | API, worker | No; default `v1` | 1–32 caracteres `[A-Za-z0-9_-]` | No | Debe coincidir con la versión usada al cifrar. |
| `MAIL_FROM` | API, worker | Condicional | Email válido según transporte | No | Requerido para correo; Brevo exige remitente verificado y formato con dominio; SMTP local valida formato básico. |
| `MAIL_FROM_NAME` | API, worker | No; default `Coffee's POS` | Texto corto | No | Nombre visible. |
| `BREVO_API_KEY` | Worker | Condicional | Texto; mínimo 10 caracteres | **Sí** | Transporte HTTPS de correo; no se versiona ni se registra. |
| `SMTP_LOCAL_PORT` | Worker | Condicional | Entero 1024–65535, por ejemplo `1025` | No | Solo SMTP local `127.0.0.1`; no usar para correo real. |
| `STRIPE_SECRET_KEY` | Ninguno en runtime | No | Vacío en el piloto | **Sí** | Stripe/tarjeta está fuera del alcance; no configurar claves reales. |
| `STRIPE_WEBHOOK_SECRET` | Ninguno en runtime | No | Vacío en el piloto | **Sí** | Igual que la clave Stripe; pruebas usan simulador. |

## 2. Variables actuales del frontend

| Variable | Servicio | Obligatoria | Formato/valores | Sensible | Notas |
|---|---|---|---|---|---|
| `VITE_API_BASE_URL` | Navegador/Electron | No; default `/api/v1` | Ruta relativa o URL HTTPS | No | En producción debe quedarse relativa para same-origin; no incluir secretos. |
| `CAFETERIA_TERMINAL_URL` | Electron | Condicional | URL absoluta HTTP(S), ruta `/terminal` | No | En build empaquetado exige HTTPS; si falta, Electron usa `FRONTEND_ORIGIN`. No es una variable Vite ni se bundlea en el navegador. |
| `VITE_API_PROXY_TARGET` | Vite dev | No; default `http://localhost:3000` | URL local | No | Solo desarrollo; no se usa en build de producción. |
| `VITE_API_PROXY_ORIGIN` | Vite dev | No; default `http://localhost:5173` | Origen exacto | No | Solo desarrollo. |
| `VITE_API_PROXY_REFERER` | Vite dev | No; default `http://localhost:5173/` | URL local | No | Solo desarrollo. |
| `VITE_ALLOWED_HOSTS` | Vite dev | No | Lista separada por comas | No | Solo desarrollo; no sustituye CORS/CSRF del backend. |
| `VITE_NGROK_HOST` | Vite dev | No | Host de ngrok | No | Solo pruebas de cámara/iPad; no usar como configuración de producción. |
| `VITE_HMR_CLIENT_PORT` | Vite dev | No | Puerto numérico | No | Solo HMR local/túnel. |

No se encontraron variables `VITE_*` con secretos ni acceso a claves de servidor desde el bundle. El ejemplo [frontend/unified/.env.example](../../frontend/unified/.env.example) solo contiene la ruta pública y variables locales de desarrollo/pruebas.

## 3. Variables actuales de pruebas, benchmarks y CI

| Variable | Servicio | Obligatoria | Formato/valores | Sensible | Notas |
|---|---|---|---|---|---|
| `TEST_DATABASE_URL` | Integración/DB verify | Condicional | URL PostgreSQL aislada con permiso CREATEDB | **Sí** | Base local `cafeteria_test`; el runner crea/elimina bases temporales. |
| `CATALOG_TEST_DATABASE_URL` | Suites de integración | Condicional | URL PostgreSQL aislada | **Sí** | Usada por varias suites de catálogo/negocio. |
| `DB_REVIEW_OUTPUT_DIR` | `db:verify`/revisión | No | Ruta temporal | No | Evidencia local; no versionar resultados ni snapshots históricos. |
| `ALLOW_PG18_REVIEW` | `db:verify` | No; default `0` | `0`/`1` | No | Solo revisión explícita de PostgreSQL 18; no cambiar el requisito de PG17. |
| `BENCH_RUNS`, `BENCH_WARMUP` | Benchmarks | No | Enteros | No | Repeticiones/calentamiento. |
| `BENCH_SALES`, `BENCH_PRODUCTS`, `BENCH_CATEGORIES`, `BENCH_SOLD_PRODUCTS`, `BENCH_PAGES` | Benchmarks | No | Enteros | No | Tamaño del dataset sintético. |
| `CI` | GitHub Actions/Playwright | No | `true`/`false` | No | Lo define el runner; no es secreto. |
| `E2E_LIVE` | Playwright live | No; default omitido | `1` para habilitar | No | Si falta, la suite se omite y no cuenta como evidencia. |
| `E2E_LIVE_MANIFEST` | Playwright live | Condicional | Ruta absoluta a JSON temporal | No | Vive fuera del repositorio; no versionar ni imprimir. |
| `VISUAL_INCLUDE_LEGACY` | Playwright visual | No | `1` para incluir suite histórica | No | Solo ejecución explícita. |
| `VISUAL_EVIDENCE_OVERWRITE` | Playwright visual | No; default `0` | `1` con autorización | No | No sobrescribir evidencia aprobada sin permiso. |

## 4. Variables propuestas, aún no implementadas

Estas variables pertenecen al plan de producción remota y **no** deben añadirse como si ya existieran en runtime. Se implementarán y validarán en sus tareas.

| Variable propuesta | Servicio previsto | Sensible | Propósito | Tarea/gate |
|---|---|---|---|---|
| `API_ORIGIN` | Cloudflare Worker | No | Host Railway fijo al que se reenvía `/api/v1` | T16/T23 |
| `RAILPACK_NODE_VERSION` | Railway/Railpack | No | Fijar Node 22.24.0 en build; no es variable de runtime de la app | T23 |
| `BACKUP_ENABLED` | GitHub Actions | No | Gate fail-closed del backup | T27/T35 |
| `BACKUP_CADENCE` | GitHub Actions | No | Cadencia aprobada tras análisis RPO/costo | T04/T27 |
| `RAILWAY_TOKEN` | GitHub Actions | **Sí** | Túnel/lectura del proyecto QA | T35/T36 |
| `R2_ACCOUNT_ID` | GitHub Actions | No | Cuenta R2 | T34 |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | GitHub Actions | **Sí** | Token writer acotado al bucket | T34/T35 |
| `R2_READONLY_ACCESS_KEY_ID`, `R2_READONLY_SECRET_ACCESS_KEY` | Restore | **Sí** | Token read-only separado | T36 |
| `R2_BUCKET` | GitHub Actions/restore | No | Bucket QA | T34 |
| `AGE_PUBLIC_RECIPIENT` | GitHub Actions | No | Recipiente público de cifrado | T25/T35 |
| `OPS_MONITORING_ENABLED` | GitHub Actions | No | Gate de monitorización | T28 |

La clave privada de edad (`AGE`/identity) no debe estar en GitHub, en el repositorio ni junto al backup; su recuperación se documenta en T26/T29/T36.

## 5. Reglas de manejo y separación

- `.env`, `.env.local` y `.env.docker` no se versionan ni se imprimen; los ejemplos usan placeholders o valores vacíos.
- Ningún secreto de servidor puede empezar por `VITE_`: todo `VITE_*` acaba en el bundle público.
- `AUTH_JWT_SECRET` y `AUTH_CSRF_SECRET`: 64+ hex, distintos entre sí.
- `TICKET_ENCRYPTION_KEY` y `OUTBOX_ENCRYPTION_KEY`: 64 hex, distintos de auth y entre sí.
- `CLOUDINARY_API_SECRET`, `BREVO_API_KEY`, `RAILWAY_TOKEN`, claves R2, `EDGE_PROXY_SECRET` y claves privadas de backup solo en el gestor de secretos o entorno protegido correspondiente.
- `DATABASE_URL`, `TEST_DATABASE_URL` y `CATALOG_TEST_DATABASE_URL` contienen credenciales; no se pasan como argumentos visibles ni se escriben en logs/artefactos.
- Las variables de pruebas no son configuración de producción; `E2E_LIVE_MANIFEST` y `DB_REVIEW_OUTPUT_DIR` viven fuera del repositorio.
- Stripe permanece deshabilitado: no configurar claves reales para el piloto; las pruebas usan el simulador.

## 6. Hallazgos y seguimiento

1. El frontend no tenía `.env.example`; se añadió con solo variables públicas y de desarrollo/pruebas.
2. El backend ya documentaba la mayoría de variables runtime, pero no `CATALOG_TEST_DATABASE_URL`, benchmarks ni `DB_REVIEW_OUTPUT_DIR`; se añadieron como comentarios de prueba.
3. `AUTH_*` es opcional en local pero obligatorio en producción; `FRONTEND_ORIGIN` debe ser HTTPS en producción.
4. Cloudinary, tickets y outbox fallan cerrados si faltan sus claves; no son requisitos para levantar toda la API, pero sí para sus flujos.
5. No se encontraron secretos `VITE_*`; las variables de proxy/ngrok son solo de desarrollo. Electron usa `CAFETERIA_TERMINAL_URL` o `FRONTEND_ORIGIN`, fuera del bundle Vite.
6. `EDGE_PROXY_SECRET` y los pools API/worker ya están implementados por T06/T09; el lado Worker, con `API_ORIGIN` y la cabecera `x-cafeteria-client-ip`, queda para T16. Las demás variables de Cloudflare y backup siguen propuestas y deben implementarse/documentarse en su tarea antes de usarlas. No se crean alias de runtime.

## 7. Verificación de T02

- Búsqueda de `process.env`/`import.meta.env` en `backend/src`, `backend/scripts`, `backend/tests`, `frontend/unified` y `.github` sin abrir `.env`.
- Revisión de `.env.example` de backend y creación del ejemplo de frontend.
- `git diff --check` y revisión de que los ejemplos no contienen credenciales reales.
- No se ejecutaron pruebas de proveedor, migraciones, despliegues ni cambios de runtime.
