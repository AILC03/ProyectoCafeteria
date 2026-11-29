# Decisiones — SPEC-PROD-001

- Fecha: 2026-11-28.
- Tarea: PROD-02 de [task.md](task.md); requisitos INF01–04, CAP03 y P01/P04.
- Estado: decisiones de alcance aceptadas; topología aceptada pendiente de prueba real y de aceptación de P04.
- Fuente técnica: código actual de `backend/src` y `frontend/unified/src`, no supuestos de despliegue.

## 1. Decisiones aceptadas por el responsable

| ID | Decisión | Límites y consecuencias |
| --- | --- | --- |
| DP-01 | Mantener **Vercel Hobby** para el frontend, por tratarse de un proyecto escolar/no comercial. | El responsable acepta el riesgo de suspensión. Hobby no debe usarse para una cafetería comercial. Si Vercel cambia condiciones o suspende, se pierde el piloto hasta resolver hosting. |
| DP-02 | Usar el **dominio gratuito de Vercel** para el frontend y **Brevo con el correo personal del responsable** como remitente. | No se compra dominio. El correo del remitente y la API key se configuran fuera del repositorio. No se garantiza entrega perfecta sin autenticar dominio; se probará con buzón QA. Límite Brevo: 300 correos/día. |
| DP-03 | Ejecutar el **worker dentro del proceso web** del backend, sin worker separado. | Coste cero. Correo, expiraciones y limpieza se detienen cuando Render suspende el servicio por inactividad; se reanudan con la siguiente petición. Requiere implementación y pruebas; no basta con configuración. |
| DP-04 | Mantener **solo efectivo (CASH)** en el piloto. | Tarjeta/Stripe no se habilitan. No se borra código histórico ni se modifican tickets/ventas existentes. |
| DP-05 | Usar un **rewrite de Vercel** de `/api/v1/*` hacia Render; **no modificar** `SameSite=Lax` ni el prefijo `__Host-`. | La API se percibe como mismo origen. Condicionado a probar que el rewrite conserva `Set-Cookie`, `Origin`, `x-csrf-token` y cuerpo. Si falla, se detiene y se elige dominio propio o cambio de cookies con aprobación. |

## 2. Topología aceptada (pendiente de validar)

```text
Navegador / Electron
        │ HTTPS
        ▼
https://<proyecto>.vercel.app        (Vercel Hobby)
        │ rewrite interno /api/v1/*
        ▼
https://<servicio>.onrender.com      (Render Free, API)
        │ TLS + session pooler IPv4 :5432
        ▼
Supabase PostgreSQL Free (Nano)
```

- Frontend y API se perciben **del mismo origen** gracias a un rewrite de Vercel de `/api/v1/*` hacia Render.
- La URL pública de Render no se usa directamente desde el navegador.
- Supabase no se expone al navegador ni se usa Supabase Auth.
- Brevo se consume por **API HTTPS** desde el backend. SMTP no es viable: Render bloquea 25/465/587.

### Por qué el rewrite es necesario

El código actual fija cookies `SameSite=Lax` y, en producción, prefijo `__Host-`:

- `backend/src/modules/auth/auth.http.ts`: `sameSite: 'lax'` en access, refresh y CSRF; `names()` usa `__Host-caf_*` cuando `secure` es true.
- `frontend/unified/src/shared/api/client.ts`: `credentials: 'include'` y base por defecto `/api/v1`.
- `backend/src/app.ts`: CORS y comprobación de `Origin` contra `FRONTEND_ORIGIN` exacto.
- `backend/src/middleware/csrf.ts`: exige `Origin` permitido, cookie CSRF y cabecera `x-csrf-token`.

Con frontend en `vercel.app` y API en `onrender.com`, una petición `fetch` es **cross-site**. El navegador no enviaría cookies `SameSite=Lax`; el login fallaría aunque CORS estuviera bien. Cambiar a `SameSite=None` exigiría modificar seguridad, depender de cookies de terceros y aun así Safari/Chrome pueden bloquearlas. El rewrite evita ese cambio.

### Condiciones de aceptación de la topología

1. El rewrite debe conservar `Set-Cookie`, `Origin`, `x-csrf-token` y el cuerpo de la petición.
2. `FRONTEND_ORIGIN` debe ser exactamente `https://<proyecto>.vercel.app` (sin barra final).
3. `VITE_API_BASE_URL` debe quedar en `/api/v1` o sin definir, para usar el mismo origen.
4. El backend debe seguir validando origen y CSRF; no se relaja CORS ni se añade `*`.
5. Electron carga la URL `/terminal` de Vercel y usa el mismo rewrite; no se cambia su aislamiento.
6. Si el rewrite no conserva cookies o `Origin`, se detiene y se elige una alternativa aprobada: dominio propio `app`/`api` o `SameSite=None` con revisión de seguridad. No se improvisa en producción.

## 3. Cookies y sesión

| Elemento | Estado actual | Implicación |
| --- | --- | --- |
| `SameSite` | `Lax` fijo | Correcto con mismo sitio; falla con API en otro dominio. |
| Prefijo | `__Host-caf_*` en producción | Exige `Secure`, `Path=/` y sin `Domain`. El proxy debe mantenerlo. |
| `Secure` | `true` cuando `NODE_ENV=production` | Render y Vercel sirven HTTPS. |
| CSRF | Cookie + cabecera + `Origin` exacto | El proxy debe reenviar `Origin`; si lo elimina, la mutación falla con 403. |
| CORS | Origen exacto + `localhost:5174` | Mantener; no ampliar a orígenes comodín. |
| Refresh | Cookie persistente + Web Locks en frontend | No cambia por el despliegue; probar en navegador y Electron. |

`FRONTEND_ORIGIN` solo admite un origen. Si se necesita un segundo origen (por ejemplo, preview de Vercel), debe decidirse y probarse; no añadir comodines.

## 4. Base de datos Supabase

| Elemento | Decisión propuesta | Motivo |
| --- | --- | --- |
| Conexión | **Session pooler IPv4, puerto 5432** | La conexión directa usa IPv6 salvo add-on; Render puede no tener IPv6. La guía de Prisma para servidor usa session pooler. |
| `DATABASE_URL` | Cadena del session pooler con usuario `prisma.<ref>` | `prisma.config.ts` solo lee `DATABASE_URL`; no hay `DIRECT_URL`. |
| Migraciones | Misma conexión de sesión, con `prisma migrate deploy` | Evita cambiar el código para un segundo pooler. Probar DDL, locks y transacciones en PROD-10. |
| Pool de aplicación | `max: 10` actual | Supabase Nano permite 60 conexiones directas y 15 de pool por defecto; 10 deja margen, pero debe revisarse con migraciones y worker in-process. |
| Datos | Solo sintéticos | 500 MB, Nano compartido, 5 GB egress. |
| Respaldos | Volcado manual externo | Free no tiene respaldos automáticos; REC01–04 pendientes. |
| Pausa | Aceptar pausa tras 7 días de inactividad | El piloto escolar debe tener actividad o reanudarse manualmente. |

No usar el transaction pooler 6543 sin añadir `DIRECT_URL` y revisar Prisma. No usar Supabase Auth ni PostgREST como sustituto de la API.

## 5. Worker in-process

La decisión DP-03 requiere cambios concretos antes de desplegar:

- `backend/src/worker/main.ts` **falla en producción** explícitamente: “Worker FIN-01 requiere revisión operativa antes de producción”.
- El transporte actual `LocalSmtpTransport` solo habla con `127.0.0.1`; no sirve para Brevo.
- `backend/src/server.ts` no inicia el worker.
- El bucle actual usa `setTimeout` de 1 segundo y `while (!closing)`.

Diseño mínimo a implementar en PROD-08, sujeto a contrato/aprobación:

1. Extraer el arranque del worker a una función reutilizable, sin el guard de producción.
2. Iniciarla desde `server.ts` tras conectar la base, solo si la configuración de correo/outbox está presente.
3. Detenerla en el apagado ordenado, junto con HTTP y Prisma.
4. Añadir transporte Brevo por HTTPS con API key, sin SMTP y sin secretos por defecto.
5. Mantener leases, reintentos, cifrado y deduplicación; probar reinicio y suspensión.
6. Evitar que el worker bloquee el event loop o compita con requests; usar intervalos y límites medidos.

Consecuencia aceptada: si Render duerme, no se envían correos ni expiran órdenes hasta la siguiente visita. Para un proyecto escolar es aceptable; para una cafetería real, no.

## 6. Entornos y aislamiento (P04 pendiente)

La combinación gratuita no permite mantener ensayo y piloto siempre activos:

- Render comparte **750 horas/mes** entre servicios web Free.
- Supabase Free permite **2 proyectos**.
- Un solo backend piloto encendido ya consume cerca de 730 horas/mes; dos servicios superan la cuota.
- Los datos de prueba y la restauración deben seguir aislados de cualquier dato real.

Propuesta para el piloto escolar, **pendiente de aceptación**:

- **Desarrollo local** con PostgreSQL local/Docker y pruebas de integración destructivas.
- **Un único entorno remoto**: el piloto, con datos sintéticos.
- Pruebas remotas solo de humo y aceptación; nada de resets ni runners que creen/eliminen bases.
- Si se necesita ensayo separado, se levanta temporalmente y se apaga, aceptando que no hay alta disponibilidad.

No se declara INF01 cumplido hasta que el responsable acepte esta limitación o autorice un plan distinto.

## 7. Configuración que no debe versionarse

- `DATABASE_URL`, `SHADOW_DATABASE_URL`, `AUTH_JWT_SECRET`, `AUTH_CSRF_SECRET`, `TICKET_ENCRYPTION_KEY`, `OUTBOX_ENCRYPTION_KEY`.
- API key de Brevo y correo remitente real.
- Cualquier token de Supabase, Render o Vercel.
- Respaldos, volcados, capturas con sesión o correos de recuperación.

Sí pueden documentarse nombres de variables y valores no secretos (región, proyecto, URL pública, versión).

## 8. Pendientes que bloquean el cierre de PROD-02

| ID | Pendiente | Efecto |
| --- | --- | --- |
| P01 | Validar que el rewrite de Vercel conserva cookies, `Origin` y CSRF. | Sin esto, no hay login en el piloto. |
| P03 | Verificar remitente Brevo y entrega en buzón QA. | Sin esto, no hay recuperación de NIP. |
| P04 | Aceptar un solo entorno remoto o autorizar otro esquema. | Sin esto, INF01 queda condicionado. |
| P05 | Definir respaldo externo y restauración. | Sin esto, REC01–04 siguen bloqueados. |
| P06 | Designar responsables y canal de incidentes. | Sin esto, OPS02 no se cumple. |

## 9. Evidencia de esta tarea

- Revisados: `backend/src/app.ts`, `server.ts`, `config/env.ts`, `config/auth.ts`, `config/database.ts`, `config/completion.ts`, `middleware/csrf.ts`, `modules/auth/auth.http.ts`, `worker/main.ts`, `worker/mail.transport.ts`, `prisma.config.ts`, `frontend/unified/src/shared/api/client.ts`, `frontend/unified/vite.config.ts` y `frontend/unified/electron/main.cjs`.
- No se modificó código, no se crearon recursos y no se ejecutaron pruebas de red.
- La topología es una propuesta técnicamente fundada, no una integración verificada.
