# T32 — Preparación de despliegue QA

- Fecha: 2026-12-12.
- Tarea: T32 de [task.md](task.md).
- Estado: **BLOQUEADA — preparación local completada; pendiente provisión de secretos y autorización por fases.**
- T31 no está cerrada: los servicios API/worker aún no existen.
- Alcance: cambios locales de IaC, documentación, validaciones locales y creación de la rama local `release/qa`. El push de la rama y la comparación del SHA remoto quedan pendientes por una restricción de permisos del entorno. No se provisionaron secretos remotos, no se ejecutó `apply`, no se crearon servicios ni volúmenes, no se desplegó y no se migró ninguna base remota.

## 1. Rama de despliegue

- Rama exclusiva de QA: `release/qa`.
- La IaC apunta a `release/qa`, no a `dev` ni a `main`.
- `dev` y `main` no se modifican.
- La rama se crea desde el commit definitivo validado y se congela.
- Antes de cada fase se verifica que el SHA remoto coincide con el SHA local aprobado.

## 2. Fases de IaC

La variable `QA_PHASE` es obligatoria y selecciona recursos acumulativos:

| `QA_PHASE` | Recursos declarados |
|---|---|
| `postgres` | PostgreSQL |
| `api` | PostgreSQL + API |
| `worker` | PostgreSQL + API + worker |

No existe fase que omita PostgreSQL. Cada fase posterior incluye todos los recursos anteriores, por lo que no propone eliminarlos. Cualquier plan con `destroy > 0` debe detenerse.

La API es el único recurso con `preDeploy: npx prisma migrate deploy`. El worker no migra.

## 3. Inventario de secretos y variables

| Variable | Servicio que la recibe | Obligatoria | Sensible | Fuente/provisión | Railway automática | Compartida |
|---|---|---:|---:|---|---:|---:|
| `FRONTEND_ORIGIN` | API, worker | Sí | No | Variable compartida con origen HTTPS exacto de Cloudflare | No | Sí |
| `PUBLIC_FRONTEND_ORIGIN` | API, worker | Sí | No | Variable compartida con la misma URL pública | No | Sí |
| `EDGE_PROXY_SECRET` | API | Sí en producción | **Sí** | Generado una vez; compartido con Cloudflare en T33 | No | API ↔ Cloudflare |
| `AUTH_JWT_SECRET` | API | Sí en producción | **Sí** | Generador sealed de IaC; se conserva entre applies | No | No |
| `AUTH_CSRF_SECRET` | API | Sí en producción | **Sí** | Generador sealed de IaC, distinto del JWT | No | No |
| `TICKET_ENCRYPTION_KEY` | API, worker | Condicional | **Sí** | Variable compartida, 32 bytes hex | No | Sí |
| `TICKET_KEY_VERSION` | API, worker | No | No | Literal `v1` | No | Sí |
| `OUTBOX_ENCRYPTION_KEY` | API, worker | Sí para correo en producción | **Sí** | Variable compartida, 32 bytes hex | No | Sí |
| `OUTBOX_KEY_VERSION` | API, worker | No | No | Literal `v1` | No | Sí |
| `MAIL_FROM` | API, worker | Sí para worker en producción | No | Remitente verificado en Brevo, variable compartida | No | Sí |
| `MAIL_FROM_NAME` | API, worker | No | No | Literal `Coffee's POS` | No | Sí |
| `BREVO_API_KEY` | Worker | Sí en producción | **Sí** | Panel de Brevo; variable compartida referenciada solo por worker | No | No |
| `CLOUDINARY_CLOUD_NAME` | API, worker | Condicional | No | Panel de Cloudinary; variable compartida | No | Sí |
| `CLOUDINARY_API_KEY` | API, worker | Condicional | **Sí** | Panel de Cloudinary; variable compartida | No | Sí |
| `CLOUDINARY_API_SECRET` | API, worker | Condicional | **Sí** | Panel de Cloudinary; variable compartida | No | Sí |
| `DATABASE_URL` | API, worker | Sí | **Sí** | Referencia a PostgreSQL de Railway | **Sí** | Sí |
| `STRIPE_SECRET_KEY` | Ninguno | No debe definirse | **Sí** | No aplica | No | No |
| `STRIPE_WEBHOOK_SECRET` | Ninguno | No debe definirse | **Sí** | No aplica | No | No |

Variables no secretas con literales en IaC: `NODE_ENV`, `RAILPACK_NODE_VERSION`, pools, polling y versiones de claves. `PORT` lo inyecta Railway.

## 4. Provisión segura de secretos

1. Crear las variables compartidas en **Project Settings → Shared Variables** del proyecto `coffees-pos-qa`, nunca en el repositorio ni en el chat.
2. Generar cada clave de 32 bytes localmente con `openssl rand -hex 32` o `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y guardarla en el gestor de secretos del operador.
3. Introducir los valores directamente en el panel de Railway. No usar argumentos de CLI que queden en historial ni activar `--show-values`.
4. `AUTH_JWT_SECRET` y `AUTH_CSRF_SECRET` se generan con `generator` sealed; Railway los conserva en applies posteriores.
5. Las claves `TICKET_ENCRYPTION_KEY` y `OUTBOX_ENCRYPTION_KEY` son compartidas y estables. No se regeneran por servicio ni por apply.
6. `EDGE_PROXY_SECRET` se copia al secreto del Worker de Cloudflare en T33; no se registra en logs.
7. `BREVO_API_KEY` y `CLOUDINARY_*` se obtienen de sus paneles y se introducen directamente en Railway.
8. Antes de aplicar, ejecutar un plan y comprobar que las variables aparecen como referencias o generadores, nunca como valores en claro.

## 5. Orden de ejecución autorizado por fases

### Fase PostgreSQL

- `QA_PHASE=postgres`.
- Plan esperado: crear solo PostgreSQL, volumen 500 MB, sin TCP Proxy.
- Verificar imagen `postgres-ssl:17`, privacidad y `0 to destroy`.
- No crear API ni worker.

### Fase API

- Requiere origen HTTPS del frontend Cloudflare y secretos de API ya provisionados.
- `QA_PHASE=api`.
- Plan esperado: sin cambios en PostgreSQL; crear solo API.
- Aplicar y verificar migración única, `/api/v1/health` y `/api/v1/ready`.
- No crear worker si la migración o readiness fallan.

### Fase worker

- Requiere Brevo, outbox y claves de cifrado disponibles.
- `QA_PHASE=worker`.
- Plan esperado: sin cambios en PostgreSQL/API; crear solo worker.
- Verificar heartbeat, backlog, ausencia de migración y errores de esquema.

## 6. Exposición de la API

- Solo la API recibe un dominio público de Railway; PostgreSQL permanece privado.
- Cloudflare Worker usa `API_ORIGIN` fijo con ese host HTTPS.
- El Worker envía `x-edge-proxy-secret` y `x-cafeteria-client-ip`.
- La API acepta peticiones funcionales solo tras validar el secreto y la IP; `/api/v1/health` y `/api/v1/ready` son las únicas excepciones.
- No se habilita `trust proxy` global ni TCP Proxy de PostgreSQL.

El origen previsto del frontend es `https://cafeteria-unified.<subdominio-workers-dev>.workers.dev`. El subdominio exacto de la cuenta Cloudflare aún no está confirmado; la API no debe desplegarse hasta fijarlo en `FRONTEND_ORIGIN` y `PUBLIC_FRONTEND_ORIGIN`.

## 7. Stripe

- No se declaran `STRIPE_SECRET_KEY` ni `STRIPE_WEBHOOK_SECRET` en IaC.
- `server.ts` y `worker/main.ts` crean `StripeService` sin provider real.
- El plan no debe contener variables Stripe.
- La validación posterior comprobará que la UI no inicia checkout con tarjeta y que el backend no crea pagos Stripe.

## 8. Límites y recuperación

- Trial actual, crédito USD 5, presupuesto adicional 0.
- Umbrales manuales: USD 2.50, 3.75 y 4.50; parada antes de USD 5.
- Datos exclusivamente sintéticos.
- Sin respaldos nativos; respaldos externos quedan para T34–T37.
- Si un plan muestra `destroy > 0`, cambios inesperados o un SHA distinto: detenerse.
- Si falla la migración: no crear worker; corregir hacia adelante; nunca `migrate reset`.
- Si falla la API: no crear worker; revisar logs y readiness.
- Si falla el worker: la API permanece; reintentar sin migración.

## 9. Dependencias pendientes

1. Confirmar el subdominio exacto de Cloudflare.
2. Provisionar secretos compartidos.
3. Autorizar la fase PostgreSQL.
4. Verificar el plan remoto de cada fase antes de apply.

T32 permanece **BLOQUEADA** hasta completar estas dependencias y recibir autorización por fase. T33 conserva autorización independiente.
