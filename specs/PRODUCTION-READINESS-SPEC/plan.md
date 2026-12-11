# PLAN-PROD-001 — Preparación para operación remota, revisión 2

- Fecha: 2026-12-10.
- Estado: **APROBADO** (aprobación explícita condicionada del responsable; ajustes incorporados el 2026-12-10).
- Spec normativa: [SPEC-PROD-001 revisión 2](spec.md), aprobada explícitamente el 2026-12-10.
- SHA-256 de la spec al planificar: `1F199C106505CBF43FF5DD13C25BA4689CC55053A14B7E1D9642B32A6F7312B0`.
- Revisión anterior: [plan v1](plan-v1-2026-11-28.md), conservado como historial; no describe ni autoriza la topología nueva.
- Autorización: este plan propone código/configuración y pruebas. No autoriza crear o cambiar recursos, activar workflows con secretos, efectuar migraciones remotas, enviar correo real ni publicar.

La spec registra que, al aprobarse su revisión 2, `plan.md` y `task.md` todavía correspondían a v1. El plan v1 se archivó ahora en la ruta indicada; `task.md` continúa siendo el backlog histórico y no aplica a este plan.

## 1. Objetivo y alcance técnico

Preparar la aplicación vigente `frontend/unified` y el backend existente para un despliegue same-origin con Cloudflare Workers Static Assets/proxy y servicios independientes de API, worker y PostgreSQL en Railway. Conservar Cloudinary y Brevo, mantener los controles actuales y cumplir los requisitos RF01–RF25 y RNF01–RNF11 de la spec.

La propuesta incluye: fallback SPA; proxy restringido y sin caché de API; autenticación del tráfico entre edge y origen; worker con polling/backoff configurable; limpieza Cloudinary mediante el worker existente; migraciones controladas; respaldo diario cifrado fuera de Railway mediante GitHub Actions + túnel Railway + R2; restauración aislada; ejemplos de variables y guía.

Cinco usuarios concurrentes son el mínimo de validación, no un límite funcional. Los cold starts se aceptan durante pruebas gratuitas, pero no se proponen como condición de operación comercial definitiva. La alternativa de continuidad y su costo requieren aceptación antes de contratarla.

## 2. Contexto del sistema actual

### Hechos observados

- `frontend/unified/` es la aplicación vigente React/Vite/TypeScript. Node está restringido a `>=22.13 <23`; su `.nvmrc` actual indica 22.14.0. El cliente API ya usa `/api/v1` por defecto y `credentials: include`.
- `vite.config.ts` configura un proxy solo para desarrollo. No hay Worker Cloudflare, Wrangler, configuración Railway ni `.env.example` del frontend.
- `backend/src/app.ts` compara `Origin` con el origen configurado y dos orígenes localhost; `csrf.ts` también permite localhost estáticamente. Es necesario limitar localhost a desarrollo/prueba.
- `backend` no configura explícitamente un proxy confiable. Los límites global/registro usan almacén en memoria; los límites de login también guardan intentos por IP en PostgreSQL y consumen `request.ip`.
- Las cookies actuales son host-only, `SameSite=Lax`, `Secure` en producción, `HttpOnly` y con prefijo `__Host-`. Las mutaciones requieren CSRF. No se debe cambiar ese contrato para resolver dominios.
- `backend/src/config/database.ts` crea pools `max: 10` por proceso. API y worker separados podrían abrir hasta 20 conexiones con los valores actuales.
- `backend/src/worker/main.ts` rechaza `NODE_ENV=production`; el worker ya es un proceso independiente, sondea cada segundo y procesa jobs/outbox con persistencia, leases, fencing y reintentos. `server.ts` no lo inicia.
- `BrevoTransport` ya usa HTTPS y la API de Brevo. Su integración está probada con mocks, no con entrega real.
- `cleanupImages` es un dispatcher de una sola ejecución; el worker no registra `CLOUDINARY_DELETE` como handler. La limpieza tiene gracia de dos horas, usa `SKIP LOCKED` y reintentos, pero no el lease UUID/fencing común del worker.
- `backend/scripts/create-admin.ts` solo permite desarrollo local y no es utilizable con un túnel Railway en `NODE_ENV=production`.
- Prisma está configurado con migraciones y PostgreSQL 17 en los ensayos locales. El esquema actual contiene las tablas jobs/outbox necesarias; no se observa necesidad de cambiarlo para esta propuesta.
- `/api/v1/health` comprueba HTTP, no la conexión de base de datos. Railway consulta healthcheck durante el despliegue, no como monitor continuo.
- Hay CI backend en `.github/workflows/backend-ci.yml`; no se encontró CI frontend. Las suites de integración backend requieren PostgreSQL aislado. No se ejecutó ninguna prueba durante esta planificación.
- No se encontró `docs/constitution.md`. Se respetan ADR 0001–0013 y el flujo de `backend/docs/workflow/README.md`.

### Límites externos verificados documentalmente

- Cloudflare Free: assets estáticos sin costo por request; hasta 100.000 invocaciones Worker/día. Solo `/api/v1` invocaría el Worker.
- Railway Free: hasta tres servicios, un volumen de 0,5 GB, crédito de uso de USD 5/mes, sin cron y suspensión de servicios cuando no existe tráfico saliente. El polling de hasta 15 s mantiene activo el worker; el consumo total debe medirse. No usarlo como disponibilidad comercial definitiva.
- Railway ofrece volumen snapshots con programa diario/retención de seis días; no se activan por defecto en Free, tienen costo de almacenamiento, restauran en el mismo proyecto/entorno y se eliminan al borrar el volumen.
- Railway Buckets son S3-compatible, cuestan USD 0,015/GB-mes, carecen de backup automático/versionado y son del mismo proveedor/proyecto; no se consideran la única copia offsite.
- Cloudflare R2 incluye 10 GB-mes, 1 M Class A, 10 M Class B y egress gratuito. Para suscripciones nuevas desde 2027-01-01 se publica USD 0,0185/GB-mes sobre cuota. R2 se propone solo para respaldos PostgreSQL, no para imágenes.
- GitHub Free incluye USD 12/mes de cómputo Actions; runner Linux estándar privado se tasa a USD 0,006/min y su cómputo se comparte con otros workflows. Como referencia, 10 min/día serían aproximadamente USD 1,80/mes antes de considerar uso existente. Confirmar visibilidad del repositorio y consumo real.

## 3. Diseño técnico propuesto

### 3.1 Cloudflare Workers Static Assets y proxy

Crear un Worker TypeScript dentro de `frontend/unified/` y asociar la salida Vite `dist/` como Static Assets. Wrangler configurará fallback SPA y ejecución del script únicamente para `/api/v1` y sus subrutas; `/api/**` no atendido por el proxy devolverá un error API, nunca `index.html`.

El Worker usará una URL de origen Railway fijada en configuración de despliegue, con validación de hostname/esquema y sin construir destino desde path, query o headers de usuario. Para solicitudes API:

1. Rechazar métodos/rutas no pertenecientes al contrato sin encaminarlos a assets.
2. Construir la solicitud upstream conservando método, path, query, streaming del body y headers funcionales; eliminar solo headers hop-by-hop y establecer el `Host` de Railway.
3. Preservar `Origin`, `Cookie`, CSRF, idempotencia, `Content-Type`, cabeceras de descarga/range y headers de respuesta.
4. Copiar cada `Set-Cookie` separadamente mediante la API específica de Workers; nunca combinarlos con comas.
5. Añadir `Cache-Control: no-store` a respuestas API; no habilitar Cache API ni cache de subrequest para `/api/v1`.

Se mantendrá `/api/v1` relativo en el cliente Vite. La ruta worker exacta y el fallback serán probados en `wrangler dev` y en un test de Worker con upstream simulado.

### 3.2 Autenticación del proxy y seguridad de origen

El API Railway debe tener un dominio público `*.up.railway.app` para que Cloudflare Worker lo alcance; PostgreSQL permanece privado. Propuesta: secreto de alta entropía de servidor a servidor, enviado por el Worker en una cabecera dedicada, almacenado como secret de Wrangler y variable sealed Railway, validado en middleware antes de los routers. Comparaciones constantes, rotación documentada y redacción de logs. El healthcheck HTTP mínimo será la excepción; no dará acceso a operaciones.

El Worker eliminará cualquier cabecera de IP enviada por el navegador y escribirá una propia a partir de la IP cliente que Cloudflare entrega al Worker. El backend solo usará esa cabecera después de autenticar el secreto edge y validar el formato; no activará `trust proxy=true` ni confiará en `X-Forwarded-For` externo. Los límites por IP se conectarán a este valor autenticado. CORS y CSRF aceptarán el origen `workers.dev` exacto en producción; localhost solo en desarrollo/prueba.

Esta protección reduce el bypass directo, pero el Railway origin sigue siendo públicamente direccionable. No se presenta la cabecera secreta como filtrado de red ni como sustituto de auth, CSRF, rate limiting, autorización o validación.

### 3.3 Railway: API, worker y PostgreSQL

- Railway Infrastructure as Code (`.railway/railway.ts`) es la propuesta para describir el proyecto completo; Config as Code está deprecado y no se usará para servicios nuevos. Añadir el paquete IaC como dependencia de desarrollo solo si se confirma necesario para `config plan/apply`.
- Railpack es la propuesta inicial para backend: respeta `engines.node`, lockfile npm, `postinstall` Prisma y puede construir módulos nativos. Se fijará un parche vigente de Node 22 que cumpla `>=22.13 <23`; Railpack admite `RAILPACK_NODE_VERSION`, `engines.node` y `.nvmrc`. La versión local actual 22.14.0 es anterior a 22.24.0, última 22.x security release observada el 2026-12-10; la tarea de configuración propondrá actualizar el pin, sin ampliar el major.
- No proponer Dockerfile inicialmente: `pg_dump` se ejecutará en el runner GitHub, no dentro de Railway. Dockerfile queda como alternativa si Railpack no compila o no arranca de forma reproducible `argon2`/Prisma.
- API: `npm ci`, generación Prisma, build TypeScript; start directo `node dist/server.js`; healthcheck `/api/v1/health`; pre-deploy `prisma migrate deploy` exclusivamente aquí.
- Worker: mismo código/base, build controlado y start directo `node dist/worker/main.js`; sin endpoint ni dominio público; una réplica inicial; pool separado y conexión privada a PostgreSQL.
- PostgreSQL: servicio Railway privado con volumen persistente. Confirmar el major efectivo y probar migraciones localmente contra PG17; no habilitar TCP Proxy público.
- Railway healthcheck solo valida readiness al desplegar. La salud HTTP no equivale a salud continuada de PostgreSQL/worker; se documentará esa limitación sin añadir un servicio de monitoring no aprobado.

Pools iniciales propuestos para ensayo, no definitivos: API `max=5`, worker `max=2` (máximo conjunto 7), configurables independientemente. Medir waits, conexiones y memoria; ajustar antes de operación real. Mantener una sola migración simultánea y no ejecutar `migrate dev`, `db:prepare` ni resets remotos.

### 3.4 Worker, backoff y limpieza Cloudinary

Modificar el ciclo actual para que el resultado de cada tick indique trabajo/progreso. Variables propuestas: `WORKER_POLL_MIN_MS=1000` y `WORKER_POLL_MAX_MS=15000`, con validación de rangos. En reposo, backoff progresivo (1, 2, 4, 8, 15 s, con jitter acotado); trabajo encontrado reinicia al mínimo. En error de infraestructura, no hacer bucle rápido: retraso acotado y logs saneados. SIGTERM finaliza el tick en curso dentro del lease/timeout y desconecta Prisma; Railway ejecuta Node directamente para que reciba señales.

El límite de detección de trabajo nuevo en reposo será 15 s para la propuesta inicial; medir además retraso total de jobs, expiraciones, correo y backlog. Una espera de 15 s reduce las consultas/iteraciones idle aproximadamente 15x frente a un sondeo fijo de 1 s cuando se alcanza el máximo, pero no evita mantener activo el servicio Railway Free.

Integración Cloudinary propuesta, sin servicio cron adicional:

1. Separar el escaneo/enqueue de imágenes expiradas del procesamiento de borrados.
2. Encolar con `dedupeKey` existente; `CLOUDINARY_DELETE` será handler del WorkerService y usará el mismo lease UUID/fencing de `WorkerRepository`.
3. Mantener la gracia de dos horas, revalidación de que el asset no esté referenciado, idempotencia ante `not found` y limpieza limitada por tick.
4. Ejecutar el scan con intervalo configurable propuesto de 15 minutos; el tiempo real de limpieza será ≤ gracia + intervalo + backlog aprobado.

No se cambia esquema: se reutilizan `jobs`, `dedupeKey`, `leaseToken`, estados y claves Cloudinary existentes. Si la refactorización no puede conservar estas propiedades, se detiene la tarea afectada y se revisa el contrato antes de implementar.

### 3.5 Respaldos diarios RPO/RTO

Diseño primario propuesto según la preferencia del responsable: GitHub Actions programado una vez al día (UTC) mediante `railway connect postgres --tunnel-only` (SSH, sin habilitar TCP Proxy), `pg_dump --format=custom`, cifrado cliente y carga a un bucket privado Cloudflare R2 por API S3. Añadir `workflow_dispatch` manual protegido para ejecuciones autorizadas. El workflow no imprimirá los datos de conexión que Railway CLI presenta ni la cadena URL.

- Retención propuesta conforme a la condición aprobada: siete copias diarias, cuatro semanales y tres mensuales (aproximadamente 14 objetos retenidos). El dump diario se toma una vez; las copias semanal/mensual se producen desde el dump diario correspondiente dentro de R2 para no volver a consultar/transferir PostgreSQL.
- R2 guardará objetos con prefijos `daily/`, `weekly/` y `monthly/`. Propuesta de lock mínimo: 7, 28 y 90 días por prefijo, respectivamente; lifecycle podrá eliminar el objeto solo después del periodo de lock. R2 documenta que bucket lock impide borrar/sobrescribir objetos durante la retención y prevalece sobre lifecycle, cuyo borrado puede tardar hasta 24 h. Verificar esta configuración y el límite aproximado de 14 copias en bucket QA antes de aceptarla.
- Credenciales: token R2 de lectura/escritura acotado al bucket para el workflow; token de solo lectura distinto para restauración; administración de bucket-lock/lifecycle fuera de GitHub Actions y credenciales administrativas separadas. El token writer no podrá editar políticas; aunque pueda pedir DeleteObject, R2 debe rechazar borrado/overwrite de objetos protegidos. La clave privada de recuperación no se almacena en GitHub ni junto a los respaldos.
- Compatibilidad previa obligatoria: validar versiones del Railway CLI y que `connect --tunnel-only` funcione con token de proyecto/entorno, sin prompt interactivo, sin habilitar TCP Proxy y sin imprimir user/password/URL. Si no puede ejecutarse de forma segura/no interactiva, backup queda bloqueado; comparar alternativas antes de cambiar arquitectura.
- Key/object: identificador UTC, versión de esquema/migración, checksum y metadata saneada; nunca nombres, direcciones o tokens de clientes en nombre/metadata.
- Acciones: comprobar upload/manifest y última fecha; lifecycle no se cambia desde el workflow; fallo no reemplaza el último respaldo válido. Notificar fallo y antigüedad >20 h; bloquear cumplimiento del RPO al llegar a 24 h.
- Capa adicional: habilitar snapshots Railway diarios solo si el plan Free de la cuenta lo permite y su costo cabe en lo aceptado. No contarlos como offsite: restauran en el mismo proyecto/entorno y dependen del mismo proveedor.
- Restauración: descarga R2, verificar checksum, descifrar en entorno de operador controlado, restaurar a PostgreSQL 17 aislado, aplicar/validar esquema y ejecutar verificaciones de coherencia. Medir RTO completo incluyendo disponibilidad del destino, migraciones/aplicación y prueba de salud.

Riesgo: GitHub `schedule` se ejecuta en el default branch y usa cuotas compartidas (GitHub Free incluye USD 12/mes de compute; 10 min × 30 × USD 0,006/min ≈ USD 1,80, antes del uso de otros workflows). Railway cobra egress de servicios a USD 0,05/GB; tamaño/uso real no se conoce. Si un job no termina, falla, no se puede alertar dentro del RPO o un runner no tiene acceso seguro, no se declarará cumplido RPO24; alternativa propuesta es mover dump al worker o aceptar servicio/costo distinto mediante aprobación.

**Estimación de factibilidad:** el plan Railway Free limita el volumen PostgreSQL a 0,5 GB. Si cada dump lógico comprimido no excediera 0,5 GB, 14 copias ocuparían como máximo aproximado 7 GB de la cuota R2 Free de 10 GB, antes de uso ajeno de la misma cuenta y retrasos de lifecycle; dejaría alrededor de 3 GB de margen. No se asume que el dump real tenga ese tamaño: medirlo antes de aprobar retención. Una extracción diaria de 0,5 GB equivale a unos 15 GB/mes de egress Railway (≈USD 0,75 a USD 0,05/GB); la cifra se suma al consumo de API, worker y PostgreSQL del crédito Railway Free. La referencia de GHA para backup y ops-check es ≈USD 6,12/mes de los USD 12 incluidos, compartidos con CI existente. Nominalmente las cuotas pueden alcanzar para una base pequeña, pero no queda demostrado que el total sea gratuito.

RPO 24 h es técnicamente alcanzable con una copia diaria verificada si se detecta el último éxito y se bloquea aceptación cuando la edad llegue a 24 h. RTO 4 h parece plausible para el volumen máximo publicado de 0,5 GB, pero no se garantiza: el ejercicio debe incluir recuperar backup/clave, restaurar DB, volver a conectar servicios, aplicar la versión compatible y comprobar `/ready`. Las snapshots Railway (retención diaria seis días) pueden reducir RTO, pero dependen del mismo proyecto/entorno y no reemplazan R2. La creación del bucket/token R2 requiere habilitar R2 en la cuenta; confirmar cualquier requisito de billing/medio de pago antes de pedir autorización.

### 3.6 Proveedores y variables

- Cloudinary permanece como proveedor de imágenes; conservar upload firmado, validación de metadata, replace/CAS y límite existente. Pruebas reales de carga/consulta/borrado usan cloud QA y requieren autorización expresa.
- Brevo continúa por API HTTPS desde el worker; `MAIL_FROM` debe ser remitente registrado/verificado. Confirmar cuota actual (histórico 300/día no se toma como cifra vigente) y recepción en mailbox QA antes de aceptar.
- `frontend/unified/.env.example` documentará solo variables públicas/no secretas: base API relativa y parámetros locales de Vite. No añadir secretos `VITE_*`.
- `backend/.env.example` agrupará API, worker, PostgreSQL, Cloudinary y Brevo; incluir nuevos límites de pool/polling, secret del proxy y etiquetas de versión, con valores vacíos/no secretos donde corresponda.
- Wrangler variables: `API_ORIGIN` fijo/configuración por ambiente; `EDGE_PROXY_SECRET` secret, nunca en Vite. R2 access keys y Railway token solo como secrets en GitHub; clave de descifrado se mantiene fuera de workflow.
- Documentar variables locales/test (`TEST_DATABASE_URL`, `CATALOG_TEST_DATABASE_URL`, `SHADOW_DATABASE_URL`, `BENCH_*`, `SMTP_LOCAL_PORT`) separadas de las remotas; Stripe keys permanecen deshabilitadas.

### 3.7 Liveness/readiness y monitoreo

- Mantener `GET /api/v1/health` como **liveness** del proceso HTTP: responde solo estado genérico del proceso, sin prometer conexión DB.
- Proponer `GET /api/v1/ready` como **readiness**: ejecutar una verificación DB acotada (`SELECT 1`); responder 200 genérico si está listo y 503 genérico si no, sin filtrar detalles ni secretos.
- Documentar la propuesta en `backend/docs/api/openapi.yaml` y presentar el contrato para aprobación explícita antes de implementar el endpoint o cambiar healthcheck. Railway usaría `/api/v1/ready` para readiness de despliegue; `/health` sigue separado. Ambos endpoints exponen solo estado mínimo y son la única excepción propuesta al edge gate.
- Railway hace healthcheck solo durante el despliegue. Complementarlo con dashboards/RailQL Railway y Workers Analytics: estado/reinicios, CPU, memoria, volumen, HTTP status/latencia, errores Worker y cuotas; no añadir health endpoint con detalles ni exporter sin contrato aprobado.
- Worker emitirá logs JSON estructurados de inicio/parada, errores y heartbeat cada cinco minutos. En el mismo intervalo registrará solo contadores agregados (jobs/outbox pendientes/fallidos y antigüedad del más antiguo); nunca referencias, destinatarios, tokens o payloads.
- **API externa:** UptimeRobot Free (50 monitores, intervalo 5 min, sin tarjeta, uso comercial permitido según ficha consultada) es candidato para `GET /api/v1/ready` y email de disponibilidad. No se crea cuenta/monitor ahora. Deshabilitar durante pruebas Railway Free porque sus requests podrían evitar el sleep y consumir crédito; activarlo solo al seleccionar una plataforma always-on para operación comercial.
- **Worker/cola/backups:** `operations-check.yml` propuesto cada hora consulta `railway status`, worker logs/heartbeat, logs estructurados de cola y edad del manifest R2 mediante credenciales de solo lectura. Falla para notificar por GitHub si worker/deployment no está activo, heartbeat supera 15 min, backlog supera umbral aprobado o backup tiene >20 h; >24 h sin respaldo exitoso bloquea el RPO.
- **Alertas de acumulación:** el worker emite cada 5 min solo cantidades agregadas de jobs/outbox `PENDING/FAILED` y la edad del más antiguo elegible; umbrales iniciales propuestos para revisión: warning >60 s y crítico >5 min. Ops-check los evalúa; logs no contienen IDs, referencias, receptores o payloads.
- **Almacenamiento/consumo:** Railway Metrics/RailQL revisa volumen, CPU, memoria y requests; `pg_database_size` se adjunta al reporte de backup; Cloudflare muestra invocaciones/errores; Railway/GitHub/R2 dashboards muestran consumo. Alertas propuestas al 70% (warning) y 85% (critical) de PG 0,5 GB, R2 10 GB, Worker 100.000 requests/día y crédito Railway USD 5/mes; ajustar tras baseline y validar disponibilidad por plan.
- El monitor externo no estará activo para mantener despierto un servicio Free. El healthcheck Railway no es monitor continuo. Cualquier alerta no disponible gratis queda como revisión manual/bloqueo antes de operación comercial; no se resuelve con pings artificiales.

## 4. Componentes y archivos afectados

Rutas candidatas; cada tarea verificará `git status` y ajustará la lista antes de editar.

| Componente/ruta | Estado | Responsabilidad | RF/RNF |
|---|---|---|---|
| `frontend/unified/cloudflare/worker.ts` | Nuevo propuesto | Proxy fijo, streaming, seguridad, cache y manejo API | RF10–RF16, RNF07–RNF09 |
| `frontend/unified/wrangler.jsonc` | Nuevo propuesto | Static Assets, SPA fallback, ruta Worker y bindings | RF10–RF14 |
| `frontend/unified/package.json`, lock | Modificado propuesto | Scripts Wrangler y dependencia de desarrollo fijada | RF10–RF14, RNF01 |
| `frontend/unified/.env.example` | Nuevo propuesto | Variables públicas/locales frontend, sin secretos | RF24 |
| `frontend/unified/vite.config.ts`, `src/shared/api/client.ts` | Existente; modificar solo si se prueba brecha | Mantener proxy solo dev y API relativa | RF10–RF14 |
| `backend/src/app.ts`, `server.ts`, `config/env.ts`, `config/database.ts` | Existente; modificar | Origen por entorno, edge auth, health, pools y variables | RF15–RF16, RF20, RF24 |
| `backend/src/middleware/*`, auth/accounts controllers | Existente; modificar si procede | IP cliente autenticada y rate-limiting | RF15–RF16, RNF06 |
| `backend/src/worker/main.ts`, `worker.service.ts`, `worker.repository.ts` | Existente; modificar | Backoff, configuración, handlers, leases y apagado | RF17–RF19, RNF03 |
| `backend/src/modules/catalog/image.service.ts`, image provider | Existente; modificar | Separar discovery y handler de borrado | RF19 |
| `backend/src/config/cloudinary.ts`, `completion.ts`, Brevo transport | Existente; modificar solo si hay brecha demostrada | Config opcional/obligatoria por servicio | RF02, RF19, RNF06 |
| `backend/src/config/database.ts` | Existente; modificar | Pool configurable por proceso | RF20, RNF02 |
| `backend/docs/api/openapi.yaml`, `backend/tests/health*.test.ts` | Existente; cambio propuesto | Contrato `/ready` aprobado previo al endpoint y healthcheck Railway | RF25, RNF06 |
| `backend/scripts/create-admin.ts` | Existente; modificar con guardas | Creación única por operador con TTY/túnel | RF21 |
| `backend/.env.example` | Existente; actualizar | Inventario backend/worker y formatos seguros | RF24 |
| `backend/.railway/railway.ts` | Nuevo propuesto | IaC para API, worker y PostgreSQL; no se ejecuta `apply` | RF20, RF25 |
| `backend/package.json`, `package-lock.json` | Modificado propuesto | `railway` como dependencia de desarrollo para evaluar IaC; scripts de despliegue controlados | RF20, RF25, RNF01 |
| `.github/workflows/frontend-ci.yml` | Nuevo propuesto | CI frontend y build Wrangler local | RF09–RF14, RNF01/RNF07 |
| `.github/workflows/postgres-backup.yml` | Nuevo propuesto | Dump diario cifrado vía SSH tunnel Railway → R2 | RF22–RF23, RNF05–RNF06 |
| `.github/workflows/operations-check.yml` | Nuevo propuesto | Chequeo horario API/worker/cola/backup/cuotas y notificaciones | RF18, RF22–RF25, RNF05–RNF06 |
| `specs/PRODUCTION-READINESS-SPEC/r2-retention-policy.json` | Nuevo propuesto | Reglas de lock/lifecycle 7/28/90 días, sin aplicarlas automáticamente | RF22–RF23, RNF05 |
| `backend/tests/*`, `frontend/unified` tests | Modificados/nuevos según tareas | Pruebas unitarias, integración y proxy | Todos los RF/RNF aplicables |
| `specs/PRODUCTION-READINESS-SPEC/viability-r2.md`, `runbook-r2.md`, `validation-r2.md` | Nuevos propuestos | Viabilidad, despliegue/recuperación y evidencia | RF25, RNF05–RNF06/RNF10 |

No se propone modificar `backend/prisma/schema.prisma` ni crear migraciones. Los nombres de archivos nuevos son propuestas, no archivos existentes.

## 5. Modelo de datos y contratos

- No se añade tenant, backup table, API de backup ni migración de esquema.
- Se propone añadir `GET /api/v1/ready` en OpenAPI, distinto del `/health` existente: `/health` refleja liveness HTTP sin depender de PostgreSQL; `/ready` ejecuta chequeo DB acotado y responde 200/503 sin información interna. El contrato y su excepción mínima al edge gate deben recibir aprobación explícita antes de implementarlo o configurar Railway healthcheck.
- Cloudinary discovery/deletion reutilizará `jobs`, `dedupeKey`, `leaseToken`, `lockedUntil`, `SKIP LOCKED` y los estados existentes; finalizar solo con lease vigente.
- El backup lógico se identifica por objeto/manifest UTC en R2, no por una nueva tabla PostgreSQL. El workflow no escribe en el esquema de negocio.
- API mantiene OpenAPI actual; health es HTTP y no reporta salud continua de PostgreSQL. Cualquier cambio de contrato queda fuera hasta revisión explícita.
- No almacenar dumps, contraseñas, tokens, contenido outbox ni información personal en GitHub artifacts/logs.
- `PROXY_SHARED_SECRET`, nombres de polling/pool y variables R2 son contratos de configuración nuevos; la tarea debe validar formatos, obligatoriedad por ambiente y errores sin imprimir valores.

## 6. Decisiones técnicas propuestas

| ID | Decisión propuesta | Justificación | Alternativa descartada | Impacto/RF |
|---|---|---|---|---|
| D1 | Cloudflare Worker es el único proxy same-origin; ruta API ejecuta Worker, el resto sirve assets/fallback SPA. | Mantiene rutas relativas y `SameSite=Lax`/`__Host-`, cumple cuota para el volumen inicial a verificar. | URL API cross-site o `SameSite=None`. | RF10–RF14 |
| D2 | Secreto edge-to-origin en header dedicado y validación backend antes de funcionalidad; IP confiable derivada solo tras validar ese secreto. | Railway proporciona dominio público; Cloudflare IP/header por sí solos no autentican el paso por la zona. | Confiar solo en `CF-Worker`, CORS, `Origin`, XFF o bloqueo por IP compartida; no proveen autenticación suficiente. | RF15–RF16 |
| D3 | Polling configurable min=1 s y max=15 s, backoff progresivo con jitter acotado; reset al procesar trabajo. | Reduce hasta ~15x los ciclos idle frente a 1 s fijo, con detección nueva ≤15 s cuando no hay backlog. | Sondeo fijo cada 1 s (más consultas) o backoff >15 s (excede latencia seleccionada). | RF17–RF18, RNF03 |
| D4 | Cloudinary deletion se convierte en handler del worker con lease/fencing existente; scan periódico en el mismo worker. | Elimina el dispatcher manual/cron y mantiene una sola ejecución durable. | Cron service (no disponible en Free) o limpieza manual sin garantía operacional. | RF19 |
| D5 | Proponer GitHub Actions + Railway SSH tunnel + `pg_dump` cifrado + Cloudflare R2; Railway daily volume snapshot como capa secundaria si cuenta/costo lo permite. | Dump externo al proyecto Railway, sin abrir TCP Proxy ni añadir servicio activo; R2 Free tiene cuota utilizable. | Solo snapshots Railway (mismo proyecto); dump en GitHub artifacts (cuota/retención insuficiente); public DB TCP. | RF22–RF23 |
| D6 | Railway IaC TypeScript para el proyecto, `railway` en devDependencies y Railpack para API/worker; proponer Node 22.24.0, última 22.x security release observada el 2026-12-10; no Dockerfile inicialmente. | Railpack soporta engines, native modules y `RAILPACK_NODE_VERSION`; IaC es GA y reemplaza Config as Code. Backup CLI corre en GitHub runner, así no requiere pg_dump en Railway. | `railway.json/toml` deprecado; Dockerfile añade complejidad OS sin requerirse para runtime propuesto. | RF20, RF24–RF25, RNF01 |
| D7 | Pre-deploy migration solo desde API; worker nunca migra. | Evita ejecuciones simultáneas; Railway pre-deploy tiene variables y private networking. | Migración en build, en cada servicio o desde API y worker a la vez. | RF20 |
| D8 | Pool configurable: valores iniciales de ensayo API=5 y worker=2; medir antes de fijar producción. | Reduce el máximo actual potencial de 20 conexiones y deja capacidad para cinco usuarios. | Max=10 por proceso sin evaluación. | RF20, RNF02 |
| D9 | Restaurar NIP inicial mediante herramienta administrativa de operador sobre túnel SSH, TTY, Argon2id y operación de creación única. | No expone password en API, bundle, shell history o archivo `.env`; aprovecha script aprobado con guardas explícitas. | Seed con password, endpoint público o SQL con hash improvisado. | RF21, SEG01–SEG02 |
| D10 | No añadir proveedor de imágenes ni modificar origen de imagen; R2 se limita a backup. | Respeta ADR 0010 y exclusión específica de migrar Cloudinary a R2. | Usar R2 para imágenes. | RF09, RF19, RNF09 |
| D11 | Liveness `/api/v1/health` independiente de readiness `/api/v1/ready`; la segunda verifica DB y Railway la consulta durante deploy. | Permite diferenciar proceso HTTP de capacidad DB sin ocultar errores de salud. La forma/semántica OpenAPI se aprueba antes de código. | Cambiar `/health` para que su significado sea ambiguo o publicar detalles de conexión. | RF25, RNF06 |
| D12 | Railway observability + Worker heartbeat/cola saneados + workflow GHA horario; UptimeRobot Free para API solo en operación always-on. | Combina logs/métricas existentes, alerta de frescura y monitor HTTP gratuito; no mantiene despierta la fase Railway Free. | Un cron Railway adicional, monitor activo durante pruebas con sleep, o prometido de healthcheck continuo que Railway no brinda. | RF18, RF22–RF25, RNF04–RNF06 |
| D13 | R2 usa GFS (7 diarios, 4 semanales, 3 mensuales) con Bucket Lock por prefijo y lifecycle posterior; credenciales de writer/reader/admin separadas. | Protege de borrado/overwrite dentro de la retención y limita el daño de una credencial CI; cuota se valida con tamaño real. | Script de retención con DeleteObject libre, misma credencial para subir/restaurar/configurar o snapshots Railway como única copia. | RF22–RF23, RNF05–RNF06 |
| D14 | Proxy realiza fetch al upstream con `redirect: manual`; los redirects upstream se prueban sin seguir a host externo ni reenviar `EDGE_PROXY_SECRET`. | Evita que una respuesta upstream manipule el destino de un subrequest secreto; se conserva contrato 3xx de forma controlada. | Follow automático de redirects o reenviar secret a `Location` arbitrario. | RF11–RF13, RF15–RF16 |
| D15 | Verificar y fijar versión de Railway CLI/SDK, Wrangler y helpers IaC usados por comandos/config antes de implementar. | Evita aplicar DSL/flags no compatibles; los dry-runs no hacen apply ni deploy. | Usar `railway.json/toml` deprecado o asumir sintaxis de CLI sin check. | RF20, RF24–RF25 |
Las decisiones son **propuestas de plan**, no aprobaciones de contrato, recurso o costo. Si una verificación contradice una decisión aceptada, parar la parte afectada y regresar a spec/plan en vez de sortear el control.

## 7. Seguridad, integridad y casos límite

- Proxy: origen upstream fijo; validate hostname HTTPS al iniciar/desplegar; nunca concatenar host desde input. Preservar métodos/cuerpos, filtrar hop-by-hop, no cachear API y no exponer secrets Vite.
- Redirects del origen: la subrequest se hará con modo `manual`; no seguir `Location` ni reutilizar `EDGE_PROXY_SECRET` en una URL distinta al hostname configurado. Preservar/validar el status/Location conforme al contrato API y testear 301/302/307/308 internos y externos, incluyendo que no ocurra segunda subrequest externa.
- Autenticación de origen: rotar secreto edge por canal; comparar constant-time; rechazar requests directas a rutas funcionales. Excluir de gate solamente el health mínimo, sin datos privados. No registrar token ni valor de cliente IP.
- IP/rate limiting: Worker pisa el header de IP; backend usa el custom header autenticado solo tras validar el edge secret. No habilitar proxy trust global. Las limitaciones del rate-limit en memoria se conservan para una réplica inicial; escalar API a varias réplicas requiere aceptación de cómo compartir límites.
- Cookies: pruebas de navegador confirman 3 `Set-Cookie`, Secure/Lax/Host-only y rotación. Fallo de proxy no debe hacer fallback a API cross-origin ni a un origen arbitrario.
- Worker: dos procesos no ejecutan el mismo lease; timeout externo menor que lease o renovación segura; apagado permite terminar o dejar expirar lease; crashes/reintentos no duplican venta/refund. No prometer exactly-once de correo externo.
- Backoff: config inválida falla al arrancar con nombre de campo sin revelar contenido; queue work resetea al mínimo; DB no disponible no provoca busy loop; expiración no supera límite aprobado por backoff/backlog.
- Cloudinary: sólo admins autorizan reemplazo; doble scan usa dedupe; `not found` es idempotente; imagen referenciada nunca se destruye; API secret solo worker/backend.
- Backup: workflow solo `schedule`/manual controlado en rama por defecto; GitHub secrets no se pasan a acciones de PR de forks. Railway tunnel usa SSH sin TCP Proxy; salida de CLI que contiene conexión se captura/mask sin log; `pg_dump` read-only. Cifrado cliente antes de R2; key privada fuera de GitHub y del bucket; checksum y restore validado.
- Retención R2: Object Read/Write token bucket-scoped para escritura, Read-only distinto para restore, admin token fuera de CI para lock/lifecycle. Bucket Lock debe bloquear DeleteObject/overwrite antes de edad de retención; lifecycle debe borrar solo tras lock; verificar intento de borrado (409) y comportamiento de expiry en bucket QA. El admin de cuenta todavía podría cambiar las reglas, riesgo residual no eliminable con un token CI limitado.
- Readiness: `/health` mantiene liveness; `/ready` solo informa ready/unavailable según `SELECT 1`, con Cache-Control no-store y mensaje sin detalles. Requiere aceptación humana de OpenAPI antes de su implementación; Railway healthcheck permite el host `healthcheck.railway.app` y no se confía en ese origen para otros endpoints.
- Alertas: UptimeRobot Free 5-min solo se habilita con API always-on y autorización; GitHub notifica fallos de workflows, ops-check verifica edad de backup y worker heartbeat; Railway/Cloudflare dashboards muestran métricas. Mantener revisión de secretos y permisos por scope; no exponer health de datos privados.
- No restaurar ni hacer migraciones de prueba sobre la base real. La operación real requiere destino QA, custodio de claves y aprobación de ejecución.
- R2 no es la fuente de imágenes. Railway snapshots no son sustituto de copia externa del proyecto; si el proyecto o sus credenciales se pierden, el dump R2 debe ser recuperable.

## 8. Migraciones, despliegue y reversión

1. **Local/CI:** build y tests, Postgres aislado de versión compatible, probar migrate deploy desde base limpia y upgrade de estado previo; inspeccionar todas las migraciones versionadas. No modificar una migración aplicada.
2. **Config:** generar IaC, Wrangler, env examples, Docker/Runner commands, no valores secretos. `railway config plan` y `wrangler deploy --dry-run` son verificaciones de configuración sin apply/deploy.
3. **Ensayo:** requiere autorización separada, base/dataset sintético aislado. Railway IaC apply crea solo servicios autorizados; configurar variable privada, backup, healthcheck, secret edge y prueba de humo.
4. **Deploy API:** pre-deploy único `npx prisma migrate deploy`; una vez aprobado e implementado el contrato readiness, Railway healthcheck `/api/v1/ready`; `/api/v1/health` queda como liveness. Worker se despliega aparte con Node directo, sin migraciones.
5. **Proxy:** desplegar Worker y confirmar same-origin, deep routes, cookies, CSRF y no-cache. No probar al cliente directo del Railway API sin credencial edge.
6. **Backup:** workflow diario permanece inactivo hasta autorizar, revisar secrets/destino y habilitarlo en default branch. Restauración solo a local/QA aislado.
7. **Rollback de código:** redeploy versión anterior, conservar la nueva configuración de origen válida. No ejecutar down migration ni reset. Si un cambio de esquema compatible no permite rollback de código, pausar escrituras y conciliar operaciones siguiendo runbook. Recuperación desde dump solo con aprobación explícita.
8. **Operación comercial:** no usar Railway Free como disponibilidad final; cerrar volumen, presupuesto, remitente, RPO/RTO medido, monitorización y responsables antes de apertura.

## 9. Estrategia de pruebas

| Escenario | RF/RNF | Nivel | Condición/resultado esperado | Comando/evidencia prevista |
|---|---|---|---|---|
| BLD-01 Node 22 | RNF01 | Local/CI | API, Worker y frontend compilan en Node 22 compatible sin Node 24/26 accidental | `npm ci`, `npm run build` en `backend/` y `frontend/unified/`; Node exacto registrado |
| BLD-02 backend contract/db | RF20 | Automatizada | Prisma schema válido, OpenAPI válido, migrate deploy limpio y upgrade en DB desechable | `npm run db:validate`, `npm run api:validate`, `npm run test:integration`, `npm run db:verify`, `npm run build` |
| PXY-01 routing | RF10–RF11 | Worker unit/local | SPA deep route resuelve; API exact route/subrutas ejecutan proxy; unknown `/api/**` es API 404, nunca HTML | Vitest/Worker local y `wrangler dev`; fixture de assets |
| PXY-02 methods/body/query | RF12 | Worker unit/local | GET/HEAD/POST/PATCH/PUT/DELETE, query, JSON, multipart y cuerpos stream llegan intactos a upstream fijo | Test fetch stub/mini upstream; no host arbitrary/SSRF |
| PXY-03 response/cookies/download | RF13 | Worker unit/local | status, errores, content-disposition, range y múltiples `Set-Cookie` se conservan separadas; API `no-store` | Test de respuesta con 3 cookies, 206/attachment y cache headers |
| PXY-04 upstream redirects | RF11–RF13, RF15 | Worker unit/local | redirects se manejan manualmente; no hay segunda subrequest a host de `Location`; edge secret nunca aparece en destino externo | upstream simulado 301/302/307/308 externo, inspección de todas las solicitudes |
| SEC-01 edge/direct origin | RF15–RF16, RNF06 | Backend integration | token ausente/incorrecto, IP header spoof, Origin/CORS/CSRF inválido rechazan; token correcto permite request | Vitest/Supertest; integración con middleware y rate limit |
| HEALTH-01 liveness/readiness | RF25, RNF06 | API unit/integration | `/health` no depende de DB; `/ready` verifica DB y retorna 503 genérico ante fallo; Railway apunta a ready | Contrato OpenAPI aprobado primero; Supertest con DB disponible/no disponible |
| AUTH-01 sesiones | RF01–RF03, RF14 | Frontend/backend integration | login empleados/clientes, cambio NIP obligatorio, refresh/logout/revocación y actor, 401/403 | Suites actuales más casos dirigidos; Firefox/Chromium/WebKit según disponibilidad |
| CASH-01 operación | RF04–RF06, RF09 | Integration/E2E | QR móvil → caja → cobro efectivo → cocina/LISTO → ticket; una venta por idempotency key; Stripe sigue apagado | Backend `test:integration`, frontend `test:e2e`; datos sintéticos |
| QR-01 registros/cámara | RF07/RF09, RNF07 | Local + manual remota | QR registro/ticket; alternativa manual; Safari iPad cámara HTTPS; reimpresión no cobra | Playwright where applicable y evidencia manual autorizada |
| DESK-01 Electron | RF08/RNF07 | Unit/E2E/manual | URL `workers.dev`, terminal-only, sandbox/navegación intactos e impresión | `npm run test:e2e`, `npm run dist:win`; prueba Windows manual; artefactos inspeccionados |
| WORK-01 idle/backoff | RF17, RNF03 | Worker unit | Min=1s, crecimiento hasta15s, reset al hacer trabajo, valores inválidos rechazados, no busy loop | Vitest con reloj fake y medición SQL mock |
| WORK-02 leases/restart | RF18, CL05 | Worker integration | dos workers no compiten por lease; caída/lease expirado se recupera, backoff/retry y fencing evitan doble efecto interno | PostgreSQL 17 aislado, reinicio de proceso simulado |
| WORK-03 email | RF02/RF18 | Mock + QA remote | Brevo HTTP success/timeout/429/failure, secret y body no log; QA recibe link y token una vez | tests transport/outbox; live solo con remitente/buzón autorizado |
| IMG-01 cleanup | RF19, CL09 | Worker integration | encola tras gracia, aplica lease y conserva imagen aún referenciada; reinicio y `not found` seguros | Provider fake y PostgreSQL aislado; provider real solo con QA autorizado |
| DB-01 pool/migrations | RF20 | Local/staging | dos pools quedan dentro de límite; una migración antes de API, no desde worker | DB status, connection count, `prisma migrate deploy`; no reset remoto |
| ADM-01 bootstrap | RF21 | Local/manual QA | primer admin Argon2id por TTY/túnel, no existente, sin secreto en args/logs; segunda creación no modifica usuario | test script + rehearsal aislado, no cuenta existente |
| BKP-01 daily | RF22, CL07 | Workflow test + authorized QA | GitHub tunnel produce dump PostgreSQL y metadata/checksum cifrados en R2; failure no avanza “last success”; retención segura | workflow manual en test environment primero; revisión de logs y uso R2; schedule desactivado sin permiso |
| BKP-02 restore/RPO/RTO | RF23, RNF05, CL08 | Aislada/remota autorizada | dump decrypt/checksum/restore PG17; coherencia; medir extremo a extremo y demostrar RPO≤24h/RTO≤4h | PostgreSQL Docker aislado; ejercicio Railway sólo con ambiente y autorización propios |
| R2-LOCK-01 retención protegida | RF22–RF23, RNF05 | QA R2 autorizado | token workflow no cambia locks; DELETE/overwrite de objeto dentro de 7/28/90 días falla; lifecycle no borra antes; restore usa token read-only | bucket QA R2, config versionada y operación separada; no crear bucket ahora |
| OPS-LOAD-01 5 concurrentes | RNF02, RNF06 | Load test | cinco flujos representativos; sin errores de integridad; registrar latencia/consumo Worker, Railway, pool y cuota Cloudinary/Brevo | script/runner aprobado; datos sintéticos; acordar umbral de latencia antes del test |
| OPS-PLATFORM-02 quotas/health | RNF04/RNF06, RF25 | Manual/remote authorized | API cold start/restart/502 se documentan solo en test; liveness/readiness diferenciadas; límite 100k/día, volumen y gasto observables | Railway Metrics/RailQL, Workers Analytics; no crear monitor antes de autorizar |
| MON-01 alertas base | RF25, RNF04–RNF06 | Unit/CI + authorized QA | ops-check detecta worker/cola/backup/PG/quota; UptimeRobot solo prueba API always-on; alertas no muestran datos sensibles | fixtures logs/R2; GHA workflow dry-run y prueba autorizada; intervalos/costos observados |
| DOC-01 config/runbook | RF24–RF25 | Documental | enlaces, variables y comandos coherentes; secretos ausentes; rollback y recovery con gates claros | revisar diff, `git diff --check`, validate Wrangler/Railway plan sin apply |

Ninguno de estos escenarios se considera ejecutado por aparecer en este plan. Los tests reales de proveedor, túnel, correos, restauración Railway y despliegue necesitan autorización y destino QA explícitos.

## 10. Matriz de trazabilidad

| RF/RNF | Componente/decisión | Escenario de verificación | Cobertura |
|---|---|---|---|
| RF01 | Router/NIP UI y auth backend | AUTH-01 | UI+integration |
| RF02 | Accounts, outbox, Brevo Worker | WORK-03, AUTH-01 | integration+QA |
| RF03 | Admin APIs/UI | AUTH-01, CASH-01 | regression |
| RF04 | Orders, QR, cash, tickets | CASH-01 | integration+E2E |
| RF05 | CashSession/POS | CASH-01 | integration+E2E |
| RF06 | UI + Stripe runtime disabled | CASH-01, SEC-01 | direct negative |
| RF07 | QR/camera/print UI | QR-01 | E2E+manual |
| RF08 | Electron security | DESK-01 | unit+manual |
| RF09 | Catalog/account/reports | CASH-01, DOC-01 | regression |
| RF10 | Wrangler Static Assets route | PXY-01 | Worker test |
| RF11 | Fixed upstream guard and redirect policy | PXY-01, PXY-04, SEC-01 | unit+negative |
| RF12 | Worker request mapping | PXY-02 | methods/body matrix |
| RF13 | Worker response mapping/cache | PXY-03 | headers/body matrix |
| RF14 | origins/cookies/session | AUTH-01, PXY-03 | browser/E2E |
| RF15 | edge secret/IP middleware and redirect secret isolation | SEC-01, PXY-04 | negative/direct tests |
| RF16 | CORS/CSRF/rate-limit | SEC-01 | security tests |
| RF17 | Worker poll config/backoff | WORK-01 | fake timers/SQL stats |
| RF18 | worker jobs/retry/shutdown | WORK-02/03 | PG integration |
| RF19 | Cloudinary job handler | IMG-01 | worker + fake provider |
| RF20 | Railway PG/Prisma migration | DB-01 | isolated PostgreSQL |
| RF21 | admin one-time CLI | ADM-01 | tests + isolated rehearsal |
| RF22 | GHA + Railway tunnel + R2 | BKP-01 | scheduled/manual authorized workflow |
| RF23 | restore/runbook | BKP-02 | isolated restore drill |
| RF24 | env examples/secrets | DOC-01, SEC-01 | scan/review |
| RF25 | runbook/liveness-readiness/monitoring/rollback | HEALTH-01, MON-01, DOC-01 | contract gate + document/alert check |
| RNF01 | `.nvmrc`, engines, Railpack | BLD-01 | CI/local build |
| RNF02 | API, worker, pool, Cloudflare quota | OPS-01 | load report |
| RNF03 | Worker env/backoff | WORK-01/02 | latency and query count |
| RNF04 | Railway Free sleep policy | OPS-02 | authorized rehearsal |
| RNF05 | GFS retention, R2 bucket lock, key custody, restore | BKP-01/02, R2-LOCK-01 | 24h/4h evidence + deletion-denial |
| RNF06 | viability/cost matrix and monitoring alerts | OPS-LOAD-01, OPS-PLATFORM-02, MON-01, DOC-01 | official sources + usage/alert report |
| RNF07 | Safari/iPad/Electron | QR-01, DESK-01 | manual/automated |
| RNF08 | config/origin/service boundaries | PXY-01/SEC-01 | design review |
| RNF09 | `ImageProvider`/`MailTransport` | IMG-01/WORK-03 | mocks + QA |
| RNF10 | synthetic dataset/evidence | all test scenarios | evidence audit |
| RNF11 | current visual system | AUTH-01/QR-01/DESK-01 if UI changes | screenshots/axe/human |

## 11. Riesgos y dependencias

| Riesgo/dependencia | Impacto | Mitigación/puerta |
|---|---|---|
| Railway Free duerme API y worker polling lo mantiene activo | Test viable pero consumo y 502 al volver; no aceptable como continuidad comercial | Medir USD usage, aceptar cold-start solo en fase test; comparar Hobby/Pro antes de operar |
| GitHub schedule falla/demora o secrets/logs mal protegidos | RPO 24h incumplido o dump expuesto | Railway snapshot secundario; alertar fallos/frescura; no imprimir tunnel credentials; test manual protegido y restauración frecuente |
| R2 supera 10GB o egress Railway supera crédito | costo/backup bloqueado | medir dump real, retention, egress; no auto-upgrade; presentar costos antes |
| Bucket Lock/lifecycle mal configurado o token admin comprometido | borrar/overwrite antes de retención o eliminar política | QA de lock/lifecycle, admin credential fuera de CI, tokens bucket-scoped separados; aceptar riesgo de dueño Cloudflare comprometido |
| Railway tunnel o CLI no funciona no-interactivo con token de proyecto | no se genera backup sin exponer PostgreSQL | prueba autorizada en QA con versión fijada; no habilitar TCP Proxy como atajo |
| GFS 7/4/3 supera cuota o lifecycle se demora | R2 excede 10GB y retención varía temporalmente | medir dumps, 14 objetos aproximados, alertar cuota, preservar lock; bloquear backup policy si no cabe gratis |
| Monitor o ops-check despierta servicios Free/carga costo | el test altera el comportamiento de suspensión o agota créditos | no activar uptime probe en Free; horarios/uso GHA monitoreados; only enable commercial monitor on always-on tier |
| Contrato `/ready` no aprobado | healthcheck de deploy no concuerda con API contract | tarea contractual previa; no implementar endpoint ni cambiar Railway health path antes de approval |
| Upstream devuelve redirect externo | navegación o secreto edge podría salir del host confiable | fetch manual, destino fijo, sin follow; test 3xx externo confirma una sola subrequest |
| Worker backoff afecta orden vencida/correo | latencia funcional | max15s seleccionado; medir backlog y due tasks; conservar jobs/lease; bloquear si excede criterio aceptado |
| Cloudinary cleanup aún sin handler worker | assets huérfanos y jobs sin ejecutar | unificar claim/fencing y procesamiento; test restart/duplicados antes de production |
| Public Railway origin accesible directo | bypass controles edge si secret falla | middleware edge fail closed, secret rotation, rate-limits backend, test header spoof/direct bypass |
| Redirect upstream no controlado | posible forwarding de secret/token a otro host | upstream fetch `redirect: manual`, host allowlist y PXY-04 con destino externo simulado |
| R2 lock/lifecycle conflict o credential compromise | borrado prematuro, backup loss o storage abuse | probar prefijos/fechas en QA; no entregar token admin al workflow; writer/read/admin separados; alertar cuota |
| readiness introduce endpoint/contrato público | error de contrato o exposición de detalles DB | OpenAPI review+aprobación explícita antes de runtime; body genérico y no-store; health/ready excepciones limitadas |
| UptimeRobot/GHA checks mantienen o consumen Free | workers dormidos despiertan/costo de crédito y CI | no UptimeRobot en test Free; ops-check hourly solo con límites de uso revisados; monitorear compute compartido |
| CORS localhost y rate-limit por request.ip | seguridad/IP attribution incorrecta detrás de Railway | local origins solo dev/test; IP personalizada autenticada post edge; no proxy trust global |
| 0,5 GB volumen Free insuficiente | PostgreSQL write failure | medir tamaño/crecimiento, backups; bloquear antes de acercarse al límite y presentar plan costed |
| healthcheck no es monitor continuo | fallo runtime/worker no detectado por healthcheck | logs/status y runbook de revisión; no declarar HA/uptime |
| Admin CLI actual solo local | no hay bootstrap seguro remoto | herramienta de operador por tunnel con TTY y guardas; revisar humanamente antes de prod |
| No hay ambiente remoto QA separado en Free | integrar sobre datos reales arriesgado | tests destructivos locales; remoto solo QA aislado con autorización; si el destino no puede aislarse, bloquear esos ensayos |
| Node `.nvmrc` 22.14 es anterior a la última 22.x security release observada | runtime desactualizado | proponer 22.24.0 en CI/railpack, verificar dependencias/compilación; no cambiar major |
| Independencia futura de rate limiting y datos | escalado horizontal podría fragmentar límites en memoria y singleton actual | no limitar el plan de una réplica; registrar decisión para futuro scale-out; no agregar Redis/tenant schema sin aprobación |

Dependencias externas (credenciales, dominios/cuenta Worker, correo remitente, Railway project y destino QA) no están comprobadas ni disponibles en este plan. Provisionar/configurar requiere autorización separada.

Fuentes oficiales adicionales consultadas el 2026-12-10:

- [Railpack Node](https://railpack.com/languages/node) confirma prioridad de `RAILPACK_NODE_VERSION`, `engines.node` y `.nvmrc`, soporte de native modules y `npm ci`; [Node.js releases](https://nodejs.org/dist/index.json) lista `v22.24.0` como security release del 2026-12-07.
- [Railway IaC reference](https://docs.railway.com/infrastructure-as-code/reference) documenta `source.rootDirectory`, `preDeploy` con acceso a red privada, healthchecks y volúmenes.
- [Railway connect](https://docs.railway.com/cli/connect) documenta `--tunnel-only`, que usa SSH si no hay TCP Proxy público y muestra datos de conexión; el workflow deberá capturarlos sin imprimirlos.
- [GitHub schedule syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#onschedule) indica UTC por defecto y que el workflow usa el último commit de la rama default. [GitHub Actions billing](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions) documenta USD 12/mes de compute incluido en GitHub Free y tarifas por runner.
- [Railway PostgreSQL](https://docs.railway.com/databases/postgresql) confirma base privada por defecto y que TCP Proxy público debe habilitarse expresamente.
- [R2 Bucket Locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/) describe prefix locks que impiden delete/overwrite durante retención y que prevalecen frente a lifecycle; [R2 lifecycle](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) indica propagación de expiración de hasta 24 h; [R2 token permissions](https://developers.cloudflare.com/r2/api/tokens/) permite tokens read-only/read-write por bucket.
- [UptimeRobot Free](https://uptimerobot.com/pricing/) publica 50 monitores, intervalos de cinco minutos, correo de alertas y uso comercial; no se contratará ni configurará sin autorización.

### Costos y alternativas (USD, precios oficiales consultados el 2026-12-10)

| Servicio | Estrategia Free de prueba | Alternativa/costo publicado | Condición |
|---|---|---|---|
| Cloudflare Workers | Assets estáticos gratis; Worker 100.000 requests/día | Workers Paid mínimo USD 5/mes, incluye 10 M requests/mes y uso CPU mensual | No activar sin comparar consumo medido; API supera límite diario Free antes de este upgrade |
| Railway | USD 0, USD 5 de uso/mes, 3 servicios, 0,5 GB de volumen; al agotarse se detienen servicios | Hobby mínimo USD 5/mes con USD 5 de uso incluido; Pro USD 20/mes con USD 20 incluidos. Excedentes aumentan el total | Free duerme; Hobby siempre activo pero el plan se describe para side projects. Pro se describe para equipos profesionales de producción; verificar términos/condiciones y consumo antes de operar |
| Cloudflare R2 (solo backups) | 10 GB-mes, 1 M Class A, 10 M Class B y egress gratis | Para nuevas suscripciones desde 2027-01-01: USD 0,0185/GB-mes sobre cuota; USD 4,50/M Class A y USD 0,36/M Class B | Mantener dump/retención debajo de la cuota o bloquear el aumento hasta aprobación |
| R2 Bucket Lock/lifecycle | Reglas de retención por prefijo; sin tarifa separada identificada en la ficha | Storage/operations conforme a R2 | Confirmar habilitación y alcance de cuenta; lock impide borrado/overwrite hasta vencimiento y lifecycle puede tardar hasta 24 h |
| Railway volume snapshots | Snapshots incrementales, retención diaria publicada de 6 días | Almacenamiento incremental a la tarifa de volumen publicada de USD 0,15/GB-mes | Mismo proyecto/entorno; no es la única copia offsite |
| GitHub Actions | GitHub Free incluye USD 12/mes de cómputo y 500 MB de artefactos; runners Linux públicos estándar son gratis | Runner Linux estándar privado USD 0,006/min, descontado del cómputo incluido antes de excedentes | Backup 10 min/día ≈ USD 1,80/mes; ops-check 1 min/h ≈ USD 4,32/mes; referencia total ≈ USD 6,12/mes más CI existente. No almacenar dumps como artifacts |
| UptimeRobot Free (candidato) | USD 0/mes, hasta 50 monitores, intervalos de 5 min, sin tarjeta | Solo publicado desde USD 9/mes anual (USD 10 mensual) | Vigilar `/ready` solo cuando API esté always-on; Free test podría despertarla y consumir crédito |
| Cloudinary | 25 créditos por periodo móvil de 30 días compartidos entre storage, transformaciones y bandwidth | Plus publicado: USD 99 mensual o USD 89/mes con pago anual; 225 créditos | La cuota real se mide en consola; no upgrade automático |
| Brevo | El límite Free transaccional actual no quedó confirmado en la ficha oficial consultada | Starter publicado desde USD 9/mes para 5.000 emails/mes | Confirmar que el allowance y características aplican al uso transaccional/remitente requerido; no contratar |

Costos de referencia no son presupuestos ni autorización. Railway egress del túnel del backup se cobra aparte a USD 0,05/GB (por ejemplo, un dump comprimido de 100 MB/día sería ≈3 GB/mes y USD 0,15/mes de egress, antes de medición real). El ops-check horario se estima a 720 runner-minutes/mes (USD 4,32 al precio de runner Linux indicado), más el backup diario; el total se comparte con CI existente y debe verificarse. Los precios pueden cambiar; registrar fuente/fecha de nuevo antes de elegir.

## 12. Dudas y decisiones pendientes para tareas/operación

- Verificar que GFS 7 diarios/4 semanales/3 mensuales (≈14 copias) con locks 7/28/90 días queda dentro de R2 10 GB tras medir dump, overhead y retraso lifecycle; fijar owner de configuración de locks antes de crear bucket/policies.
- Verificar egress/túnel Railway, coste de GitHub Actions compartido y duración no interactiva de `railway connect --tunnel-only`; si no se mantiene dentro del crédito, bloquear backup automático hasta presentar alternativa/costo.
- Registrar tamaño de la BD/dump y confirmar que R2 10GB Free permite la retención elegida; si no, documentar costo o alternativa.
- Confirmar cuenta/repository visibility/Actions available usage; private repos usan crédito mensual compartido, no inferir que el workflow será coste cero.
- Confirmar remitente/cuota Brevo y disponibilidad de buzón QA autorizado.
- Aprobar umbrales de alerta: worker/backlog (propuestos warning 60 s/crítico 5 min), almacenamiento/cuotas (70/85%), backup freshness (20/24 h), API monitor/alert recipients y responsable/canal.
- Aprobar el contrato OpenAPI de `/api/v1/ready` antes de implementar ese endpoint o configurarlo como healthcheck; el plan no autoaprueba el contrato.
- Verificar compatibilidad de CLI/SDK Railway IaC, Wrangler R2 bucket-lock/lifecycle y permisos exactos antes de cualquier `apply`/configuración.
- RPO24/RTO4 son targets aceptados por spec pero siguen sin evidencia; operación comercial no se aprobará por configuración/documentación solamente.

El diseño del plan queda aprobado con estas verificaciones como puertas: ningún bucket/lock, secret, monitor, túnel, destino QA, gasto, dato real, restauración remota o apertura comercial se crea/activa sin autorización separada. El contrato `/ready` debe recibir aprobación de API/OpenAPI antes de su código.

## 13. Criterios de aprobación del plan

- [x] Todos los RF01–RF25 y RNF01–RNF11 tienen componente y verificación prevista en §10.
- [x] No se propone multi-tenant, cambio de esquema, Stripe real, migración de imágenes a R2 ni dependencia de un dominio propio.
- [x] Las elecciones de edge auth, backoff 1–15 s, Railway IaC/Railpack, Cloudinary en worker y GitHub Actions/R2 tienen alternativas y riesgos visibles.
- [x] RPO/RTO, retención GFS, protección R2, backup externo, claves, coste/egress, restauración aislada, readiness, monitoreo y gates están trazados.
- [x] Redirecciones del upstream prueban que el secreto edge no sale a otro host; los contratos readiness y las versiones reales de CLIs tienen gates previos a implementación/aplicación.
- [x] Archivos propuestos no se presentan como existentes ni como infraestructura activa.
- [x] No se declara ninguna prueba ejecutada; comandos y escenarios son propuestos.
- [x] Aprobación explícita condicionada del usuario; condiciones integradas en esta revisión.

**Evidencia de planificación:** revisión de código/documentación y fuentes oficiales en modo lectura. No se instalaron dependencias, no se ejecutaron pruebas, no se aplicaron migraciones, no se creó infraestructura y no se realizó despliegue. El siguiente paso SDD es generar el backlog con la skill `sdd-tasks`; no iniciar implementación antes de aprobar `task.md` y autorizar tareas.
