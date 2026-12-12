# TASK-PROD-001 — Backlog de preparación remota, revisión 2

- Fecha: 2026-12-11.
- Estado: **APROBADO CONDICIONADO — T01–T30, T30-CORR y T47 completadas; T31–T46 bloqueadas por autorización externa. Veredicto T47: NO APROBADO PARA PRODUCCIÓN.**
- Validación estructural: 47 tareas originales + T30-CORR secuenciales, sin dependencias inválidas; cobertura RF01–RF25/RNF01–RNF11 y `git diff --check` sin errores. T01–T30 revisadas; contrato readiness y cadencia B aprobados.
- Spec normativa: [SPEC-PROD-001 revisión 2](spec.md), estado APROBADA, SHA-256 `1F199C106505CBF43FF5DD13C25BA4689CC55053A14B7E1D9642B32A6F7312B0`.
- Plan normativo: [PLAN-PROD-001 revisión 2](plan.md), estado APROBADO, SHA-256 `34DC971CB4F02E8B4032B50FC986EAE883736E46419126D6F8ABDF185B69BE98`.
- Backlog anterior: [task-v1-2026-11-28.md](task-v1-2026-11-28.md), archivado sin importar estados a esta revisión.
- T01–T30, T30-CORR y T47 están completadas. T31–T46 permanecen **BLOQUEADAS** por autorización externa y no se marcan exitosas.

## 1. Reglas y autorizaciones

1. Una tarea a la vez salvo permiso explícito de paralelismo. Antes de empezar, revisar `git status --short`, dependencias, destino y persona revisora.
2. Las tareas **LOCAL** usan fixtures, mocks o PostgreSQL desechable sintético. No leer `.env`, `.env.local` ni valores secretos.
3. Las tareas **EXTERNA** requieren autorización independiente que especifique cuenta, ambiente/destino, operación, credenciales, posible gasto y dataset. La aprobación del backlog no autoriza ejecutar ninguna.
4. Código/configuración de comportamiento: test primero (caso que falle por la carencia esperada), implementación mínima, prueba dirigida y regresión en la **misma tarea atómica**; el commit deja las pruebas obligatorias en verde. Documentación/config: diff, enlaces y validación no destructiva.
5. El contrato `/api/v1/ready` se presenta y aprueba antes de implementarlo o cambiar el healthcheck Railway.
6. Aplicaciones R2 (locks/lifecycle), schedules y UptimeRobot requieren aprobación de la política exacta. No se crean cuentas/buckets/tokens ahora.
7. Migraciones remotas usan solo `prisma migrate deploy` en un único ejecutor autorizado. Prohibidos `migrate reset`, `migrate dev`, `db:prepare` y restauración en la base real.
8. Pruebas reales de Brevo/Cloudinary usan mailbox/assets QA. No envío a clientes, cobro real, activación de Stripe ni acceso de terceros.
9. No incluir secretos, dumps, NIP, tokens, cookies, emails de recuperación ni URLs con credenciales en GitHub/logs/evidencias.
10. Cada tarea implementada, verificada y revisada termina con **un único commit local atómico** que contenga solo sus archivos, pruebas/evidencia y actualización de estado. El commit requiere autorización de la tarea y revisión sin hallazgos bloqueantes; aprobar este backlog no autoriza por sí solo ningún commit. Prohibidos `git add -A`, commits que mezclen tareas, `push`, `merge`, despliegue o apertura comercial. Usar Conventional Commits en inglés. El hash real se registra en el reporte de ejecución posterior, fuera del commit; no se modifica retroactivamente el commit para insertarlo. No se reduce cobertura para ajustar a cuota gratuita.

### Cierre obligatorio de cada tarea

- [ ] La tarea está autorizada y su alcance quedó completo.
- [ ] Las pruebas/verificaciones obligatorias se ejecutaron; omisiones o bloqueos están registrados como tales.
- [ ] La revisión independiente aplicable no tiene hallazgos bloqueantes.
- [ ] `git diff --check` y `git status --short` están revisados; no se incluyen cambios ajenos, secretos, `.env`, artefactos ni lockfiles injustificados.
- [ ] Se añadieron solo rutas explícitas de la tarea con `git add -- <ruta>...`.
- [ ] Existe un solo commit local con Conventional Commit en inglés y las pruebas obligatorias quedaron en verde.
- [ ] La tarea queda marcada completada en este backlog **en el mismo commit**; si está bloqueada o parcial, se registra BLOCKED y no se crea commit de cierre.
- [ ] Después del commit, el hash real se registra en el reporte de ejecución posterior; el commit no se enmienda para insertarlo.
- [ ] No se hizo `push`, `merge`, `rebase`, `reset --hard` ni despliegue como parte del cierre.

### Verificaciones reutilizables

- **DOC:** revisar enlaces, archivos nuevos y `git diff --check`; verificar también el contenido de archivos no rastreados.
- **BE:** desde `backend/`: `npm ci`, `npm run format:check`, `npm run db:validate`, `npm run typecheck`, `npm run lint`, `npm run api:validate`, `npm test`, `npm run test:integration`, `npm run db:verify`, `npm run build`. Integración solo en PostgreSQL aislado.
- **FE:** desde `frontend/unified/`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`. Registrar cuántas pruebas se ejecutaron; `--pass-with-no-tests` no demuestra cobertura.
- **CF:** tests Worker con upstream simulado, `wrangler types`, `wrangler dev` y `wrangler deploy --dry-run`; nunca `wrangler deploy` en tareas locales.
- **REMOTE:** requiere autorización G4, QA sintético, secretos por canal protegido y comprobación manual de que el runner apunta al ambiente correcto.
- **BKP:** dump/restore solo sintético en destino aislado; R2 real y locks solo tras autorización. Nunca publicar dump en artifacts de GitHub.
- **VIS:** si cambia UI, evidencia 1280/768/390, teclado/foco, axe aplicable y aceptación visual humana; sin rediseño.

## 2. Orden y grupos

```text
T01–T05: decisiones/preparación local y propuestas contractuales
T06–T12: edge, CORS/CSRF, readiness, pools, administrador, backoff y leases
T13–T17: worker production, Cloudinary, heartbeat y proxy Cloudflare
T18–T22: SPA, same-origin, NIP, correo y transporte durable
T23–T30: IaC, CI, backup/GFS, monitoreo, guía y validación local
T31–T46: operaciones externas/QA separadas por proveedor y capacidad
T47: revisión final de evidencia; no abre producción
```

El contrato readiness T03/T08 tiene una puerta de aprobación. T03 no es dependencia del cambio obligatorio de NIP T20; este usa el contrato de autenticación aceptado en la spec y se detiene si descubre una brecha contractual. Las tareas externas T31–T46 permanecen sin iniciar hasta autorización individual. La aceptación de tareas externas no implica ventas reales ni despliegue comercial.

## 3. Tareas

Cada tarea termina con el **cierre obligatorio de §1**: un único commit local atómico, sin `push`, `merge` ni despliegue. Las tareas RED y GREEN relacionadas se ejecutan en la misma unidad atómica y el commit deja las pruebas obligatorias en verde. Una tarea bloqueada o parcial se registra como BLOCKED y no genera commit de cierre.

### T01 — Verificar compatibilidad de Node y herramientas
- [x] T01 completada
- **Tipo:** LOCAL, lectura/configuración no destructiva.
- **Estado:** Completada el 2026-12-10; evidencia en [tooling-compatibility.md](tooling-compatibility.md).
- **Objetivo:** confirmar Node 22.x vigente y compatibilidad de Railpack/Railway CLI-IaC/Wrangler/R2 lock-lifecycle CLI.
- **RF/RNF:** RF25, RNF01, RNF06; plan §3.3/D6, §6/D15.
- **Depende de:** ninguna.
- **Archivos/componentes:** `.nvmrc` actual, manifests/lockfiles de `backend/` y `frontend/unified/`, configuración `.railway`/Wrangler propuesta.
- **Estimación:** 25 min.
- **Pasos:** 1) Contrastar `engines.node` y última 22.x security patch; proponer actualizar el pin 22.14 si es compatible. 2) Verificar versiones documentadas de Railway CLI/SDK, Wrangler y helpers requeridos. 3) Comprobar `--help`/dry-run local sin login, `apply` ni recursos.
- **Pruebas requeridas:** versión Node local y builds cuando las dependencias se autoricen; validación sintáctica de comandos/config.
- **Hecho cuando:** existe tabla versionada/fuentes/fecha y alternativa documentada para cada comando no disponible.
- **Riesgos:** herramientas deprecadas/flags R2 ausentes; no improvisar una versión ni aplicar cambios.

### T02 — Inventariar y documentar variables de entorno
- [x] T02 completada
- **Tipo:** LOCAL documental.
- **Estado:** Completada el 2026-12-10; evidencia en [environment-inventory.md](environment-inventory.md).
- **Objetivo:** clasificar variables existentes/propuestas por frontend, Cloudflare, API, worker, PostgreSQL, Cloudinary, Brevo, backup y test.
- **RF/RNF:** RF24, RNF06, RNF10; plan §3.6.
- **Depende de:** T01.
- **Archivos/componentes:** `backend/.env.example` existente; `frontend/unified/.env.example` nuevo; documentación de variables propuesta.
- **Estimación:** 30 min.
- **Pasos:** 1) Buscar `process.env`, `import.meta.env` y referencias Vite sin abrir `.env` local. 2) Documentar propósito, servicio, required/optional, formato y sensibilidad. 3) Mantener dev/test separados; ejemplos vacíos/no secretos y sin variables secretas `VITE_*`.
- **Pruebas requeridas:** inspección de manifest/bundle y `DOC`.
- **Hecho cuando:** inventario cubre variables de runtime, scripts y test, con nombres sin valores reales.
- **Riesgos:** omitir variable de script o publicar `DATABASE_URL`/API key en frontend.

### T03 — Proponer contrato OpenAPI liveness/readiness y obtener aprobación
- [x] T03 completada
- **Tipo:** LOCAL, gate contractual; no implementa endpoint.
- **Estado:** Completada el 2026-12-10; contrato aprobado con ajustes en [readiness-contract-proposal.md](readiness-contract-proposal.md). Implementación pendiente de T08.
- **Objetivo:** definir `GET /api/v1/health` liveness y proponer `GET /api/v1/ready` readiness, estados, respuestas genéricas, cache y acceso del healthchecker.
- **RF/RNF:** RF25, RNF06; plan §3.7/D11 y §12.
- **Depende de:** ninguna.
- **Archivos/componentes:** propuesta documental/API OpenAPI; no modificar runtime en esta tarea.
- **Estimación:** 25 min.
- **Pasos:** 1) Revisar contrato y health existente. 2) Proponer readiness mediante chequeo acotado `SELECT 1`, 200/503 sin detalles DB y excepción mínima al edge gate. 3) Presentar propuesta y registrar aprobación/cambios; si se rechaza, remitir a `sdd-plan`.
- **Pruebas requeridas:** `api:validate` si se actualiza contrato tras aprobarlo; revisión de errores/seguridad.
- **Hecho cuando:** hay aceptación explícita del contrato antes de que T08 implemente la ruta.
- **Riesgos:** ampliar contrato implícitamente o revelar estado sensible; no añadir `/ready` por inferencia.

### T04 — Evaluar GFS, margen RPO y costo de respaldos
- [x] T04 completada
- **Tipo:** LOCAL documental/finanzas; no crea bucket.
- **Estado:** Completada el 2026-12-10; análisis en [viability-r2.md](viability-r2.md). Cadencia B aprobada; presupuesto condicionado a medición real.
- **Objetivo:** verificar 7 diarios, 4 semanales y 3 mensuales, y proponer una cadencia con margen operativo frente al RPO máximo de 24 h, incluyendo retrasos, fallos y reintentos.
- **RF/RNF:** RF22–RF23, RNF05–RNF06; plan §3.5/D13, §6 y §11.
- **Depende de:** T01.
- **Archivos/componentes:** propuesta `r2-retention-policy.json`; `viability-r2.md`; runbook.
- **Estimación:** 40 min.
- **Pasos:** 1) Calcular ocupación con tamaño real/estimado de dump y 10 GB compartidos. 2) Modelar cadencias de 24 h, 12 h y 6 h con cantidad de objetos, edad máxima esperada, minutos de GitHub Actions, egress de Railway y operaciones/almacenamiento R2; una cadencia diaria no deja margen suficiente ante retrasos o un fallo. 3) Proponer umbrales de frescura y reintentos, y presentar el impacto en costos antes de decidir la cadencia. 4) Documentar roles writer/read-only/admin y qué protege cada control.
- **Pruebas requeridas:** revisión de fórmulas, fuentes y enlaces; no tocar Cloudflare/R2 ni decidir unilateralmente la cadencia.
- **Hecho cuando:** hay opciones con costo y margen visibles, límites GFS explícitos y recomendación presentada y aprobada por el responsable.
- **Riesgos:** retención mal configurada, objetos bloqueados más tiempo, más de 10 GB o costo de Actions/egress no aprobado.

### T05 — Definir umbrales de monitoreo/alertas y gates de actividad
- [x] T05 completada
- **Tipo:** LOCAL documental.
- **Estado:** Completada el 2026-12-10; umbrales y gates en [monitoring-alerts.md](monitoring-alerts.md). Sin monitores activos.
- **Objetivo:** establecer señales para disponibilidad, worker, backlog, backups, PG y cuotas, sin mantener Railway Free despierto.
- **RF/RNF:** RF25, RNF04–RNF06; plan §3.7/D12.
- **Depende de:** T01, T04.
- **Archivos/componentes:** runbook, `operations-check.yml` propuesto, viability report.
- **Estimación:** 25 min.
- **Pasos:** 1) Presentar warning/crítico iniciales y alert recipients. 2) Confirmar UptimeRobot Free (5min) solo para always-on; Free test sin ping. 3) Estimar compute GitHub Actions compartido y especificar que cualquier plan/monitor adicional requiere aceptación.
- **Pruebas requeridas:** revisar thresholds vs límites proveedor y política de costos.
- **Hecho cuando:** API/worker/queue/backup/storage/spend tienen fuente, frecuencia, thresholds propuestos y responsable/approval gate.
- **Riesgos:** probe despierta servicio Free, alerta tardía o runner usa presupuesto compartido.

### T06 — Implementar edge auth y client IP con TDD
- [x] T06 completada
- **Tipo:** LOCAL backend/security, test-first.
- **Estado:** Completada el 2026-12-10; evidencia en `backend/tests/edge-auth.test.ts` (16 pruebas dirigidas y suite completa verde).
- **Objetivo:** demostrar bypass directo/spoof y cerrar la brecha con edge auth fail-closed e IP autenticada.
- **RF/RNF:** RF15–RF16, RN03, RNF06; plan SEC-01.
- **Depende de:** T01.
- **Archivos/componentes:** `backend/src/app.ts`, middleware nuevo, contexto de request y tests auth/security.
- **Estimación:** 45–60 min.
- **Pasos:** 1) Escribir tests RED: token ausente/incorrecto, `X-Forwarded-For` falsificado, client-IP sin edge auth, Origin no permitido y token correcto con origen exacto. 2) Implementar validación constant-time, excepción mínima de health/readiness, IP solo después del gate y sin `trust proxy=true`; redactar el token. 3) Ejecutar los tests hasta verde y regresión de auth/rate limits.
- **Pruebas requeridas:** Supertest/Vitest; sin token real. El commit deja los tests obligatorios en verde.
- **Hecho cuando:** bypass directo y spoof IP son rechazados, el request autenticado permitido funciona y logs/errores no revelan el secreto.
- **Riesgos:** excepción de rutas demasiado amplia o pérdida/filtración del secreto. El webhook directo de Stripe queda detrás del edge gate; Stripe está deshabilitado en el piloto, pero antes de habilitarlo debe enrutarse por el Worker o aprobarse una excepción autenticada explícita.

### T07 — Limitar CORS/Origin/CSRF por entorno
- [x] T07 completada
- **Tipo:** LOCAL backend/security, test-first.
- **Estado:** Completada el 2026-12-10; evidencia en `backend/tests/cors-csrf.test.ts`.
- **Objetivo:** usar origen exacto Cloudflare en prod y conservar localhost solo en dev/test, sin relajar CSRF.
- **RF/RNF:** RF14–RF16, RN03/RNF06.
- **Depende de:** T06.
- **Archivos/componentes:** `backend/src/app.ts`, `backend/src/middleware/csrf.ts`, pruebas de auth/CORS.
- **Estimación:** 25 min.
- **Pasos:** 1) Añadir tests RED de origin válido/incorrecto, localhost en prod, CSRF ausente/malformado. 2) Ajustar allowlists a configuración por entorno. 3) Ejecutar integración auth y contract tests hasta verde.
- **Pruebas requeridas:** Supertest, 401/403 y sin `Access-Control-Allow-Origin: *`; commit con pruebas en verde.
- **Hecho cuando:** el origen de producción es exacto y el cliente conserva solicitudes válidas.
- **Riesgos:** bloquear login/CSRF o ampliar CORS por necesidad de previews no aprobadas.

### T08 — Implementar readiness con TDD y contrato aprobado
- [x] T08 completada
- **Tipo:** LOCAL backend/config, test-first; gate contractual.
- **Estado:** Completada el 2026-12-10; OpenAPI y tests de health/readiness verdes. Railway usará `/ready` al configurarse en T23.
- **Objetivo:** implementar `/api/v1/health` liveness y `/api/v1/ready` con `SELECT 1` tras aprobar el contrato.
- **RF/RNF:** RF25, RNF06; plan HEALTH-01/D11.
- **Depende de:** T03, T06.
- **Archivos/componentes:** `backend/src/app.ts`, `backend/docs/api/openapi.yaml`, tests health/readiness.
- **Estimación:** 40–60 min.
- **Pasos:** 1) Escribir tests RED: liveness sin DB; readiness 200 con DB, 503 genérico sin DB y `no-store`; sin SQL/config/secrets. 2) Implementar query acotada, contrato OpenAPI y excepción edge mínima solo para health/readiness. 3) Ejecutar TDD, `npm run api:validate` y dry-run de configuración Railway; no desplegar.
- **Pruebas requeridas:** Vitest/Supertest con fake DB e integración aislada; commit con pruebas en verde.
- **Hecho cuando:** liveness/readiness quedan distintas, el contrato aprobado se cumple y no se expone estado detallado.
- **Riesgos:** ruta pública de más, healthchecker no autorizado o contrato no aprobado.

### T09 — Configurar pools por proceso con pruebas de límite
- [x] T09 completada
- **Tipo:** LOCAL backend.
- **Estado:** Completada el 2026-12-10; integración PostgreSQL 17 y cinco consultas concurrentes con max=5 verificadas.
- **Objetivo:** hacer configurable `max` API/worker y verificar el inicio de ensayo 5/2.
- **RF/RNF:** RF20, RNF02.
- **Depende de:** T01.
- **Archivos/componentes:** `backend/src/config/database.ts`, `config/env.ts`, `tests/env.test.ts`.
- **Estimación:** 25 min.
- **Pasos:** 1) Tests de valores default, inválidos y límites. 2) Implementar vars separadas por servicio con defaults propuestos API5/worker2. 3) Ejecutar integration y medir conexiones/wait/ram con 5 operaciones simultáneas.
- **Pruebas requeridas:** BE, PostgreSQL 17 aislado; commit con pruebas en verde.
- **Hecho cuando:** pool total configurado/documentado, variables inválidas fallan sin filtrar connection string.
- **Riesgos:** saturación de pool o conexiones/memoria en DB 0,5 GB; ajustar tras baseline.

### T10 — Asegurar la herramienta de administrador inicial
- [x] T10 completada
- **Tipo:** LOCAL backend/ops tool.
- **Estado:** Completada el 2026-12-11; guardas local/`--remote` loopback, confirmación explícita, TTY, Argon2id y no modificación de usuario existente verificadas en 11 pruebas unitarias.
- **Objetivo:** permitir una creación única de admin por operator TTY sobre túnel autorizado sin password por argumentos/archivo.
- **RF/RNF:** RF21, RN03.
- **Depende de:** T01.
- **Archivos/componentes:** `backend/scripts/create-admin.ts` y tests.
- **Estimación:** 30 min.
- **Pasos:** 1) Tests para local, remote flag ausente/presente, loopback tunnel, admin ya existente, no TTY. 2) Implementar explicit guard/confirmation, password oculta, Argon2id y no modifica usuario existente. 3) Revisión de salida/logs y BE tests.
- **Pruebas requeridas:** tests de script/mock y lectura de flujo; remote rehearsal en tarea separada.
- **Hecho cuando:** herramienta falla cerrada por defecto, crea solo si no existe y nunca imprime password.
- **Riesgos:** flag remoto reutilizable o túnel apuntando a otra DB; remote execution sigue gate separado.

### T11 — Implementar backoff del worker 1–15 s con TDD
- [x] T11 completada
- **Tipo:** LOCAL backend worker, test-first.
- **Estado:** Completada el 2026-12-11; backoff 1/2/4/8/15 s, reset al encontrar trabajo, backlog sin espera adicional, tolerancia a DB caída y validación 1–15 s verificados en 8 pruebas unitarias.
- **Objetivo:** implementar espera progresiva configurable 1–15 s, reset al encontrar trabajo y validación de configuración.
- **RF/RNF:** RF17–RF18, RNF03, CL04.
- **Depende de:** T01.
- **Archivos/componentes:** `worker/main.ts`, `worker.service.ts`, `config/env.ts`, `.env.example`, tests worker.
- **Estimación:** 45–60 min.
- **Pasos:** 1) Tests RED con fake clock: 1/2/4/8/15 s, trabajo nuevo, DB caída, configuración inválida y backlog. 2) Añadir vars `WORKER_POLL_MIN_MS`/`WORKER_POLL_MAX_MS` con defaults 1000/15000, `didWork`, backoff con jitter acotado y reset. 3) Verificar tests en verde y comparar queries/lag frente a polling fijo.
- **Pruebas requeridas:** Vitest con fake timers, sin sleeps reales; commit con pruebas en verde.
- **Hecho cuando:** no hay busy loop, el máximo observado no supera 15 s en reposo y el mínimo se recupera al encontrar trabajo.
- **Riesgos:** retraso de expiración/correo por backlog; medir demora total y bloquear si supera la regla aprobada.

### T12 — Verificar leases, reinicio y apagado del worker con TDD
- [x] T12 completada
- **Tipo:** LOCAL backend integration, test-first.
- **Estado:** Completada el 2026-12-11; PostgreSQL 17 aislado verificó dos workers sin competencia, recuperación de lease caído, fencing del worker viejo, reintento y agotamiento; no se requirió corrección adicional.
- **Objetivo:** verificar leases, fencing, reintentos y recuperación tras crash/SIGTERM, corrigiendo solo brechas demostradas.
- **RF/RNF:** RF18, CL05, RN03.
- **Depende de:** T11.
- **Archivos/componentes:** tests worker/completion, repository y servicio de worker.
- **Estimación:** 40–55 min.
- **Pasos:** 1) Escribir tests para dos workers con SKIP LOCKED/lease, caída en Processing, expiración, retry/agotamiento y worker viejo que no puede finalizar un lease reemplazado. 2) Si algún caso falla, implementar la corrección mínima de recovery/fencing sin duplicar venta/refund. 3) Ejecutar la suite hasta verde y conservar la evidencia de ambos workers.
- **Pruebas requeridas:** PostgreSQL 17 desechable; commit con pruebas en verde.
- **Hecho cuando:** los tests pasan, no hay doble efecto interno y el reinicio no pierde trabajo; no se promete exactly-once externo.
- **Riesgos:** Brevo puede entregar duplicados en incertidumbre; los tokens siguen siendo de un uso.

### T13 — Habilitar runtime de worker production-mode con fallos cerrados
- [x] T13 completada
- **Tipo:** LOCAL backend.
- **Estado:** Completada el 2026-12-11; guard genérico reemplazado por validación de correo/Brevo, SMTP local prohibido en producción, arranque separado del API y parada por SIGTERM con desconexión verificados en 7 pruebas unitarias y 1 de integración PostgreSQL.
- **Objetivo:** quitar el guard genérico solo cuando env/transporte/DB y shutdown cumplen pruebas.
- **RF/RNF:** RF18–RF19, RNF03–RNF06.
- **Depende de:** T02, T12.
- **Archivos/componentes:** `backend/src/worker/main.ts`, config/env, package scripts/start.
- **Estimación:** 25 min.
- **Pasos:** 1) Tests startup config correcta/incorrecta y no usar SMTP local en prod. 2) Reemplazar rechazo genérico por validación de configuración por capability; no hacer que API arranque worker in-process. 3) Start directo `node dist/worker/main.js`, probar SIGTERM/disconnect.
- **Pruebas requeridas:** unit startup + integration; no Railway runtime todavía.
- **Hecho cuando:** worker sólo arranca como servicio independiente y falla cerrado sin secrets/transporte requeridos.
- **Riesgos:** remover guard antes de revisar operación; no se autoriza deploy con esta tarea.

### T14 — Integrar limpieza Cloudinary en el worker con TDD
- [x] T14 completada
- **Tipo:** LOCAL integration, test-first; provider fake.
- **Estado:** Completada el 2026-12-11; scan cada 15 min, dedupe/lease del worker, protección de imágenes referenciadas, límite de 20 y reintento verificados en 5 pruebas unitarias y 1 de integración PostgreSQL; sin Cloudinary real.
- **Objetivo:** integrar limpieza diferida de Cloudinary en el worker existente con discovery, leases, dedupe y protección de imágenes referenciadas.
- **RF/RNF:** RF19, RN06, CL09, RNF03/RNF06.
- **Depende de:** T12.
- **Archivos/componentes:** `image.service.ts`, `worker.repository.ts`, `worker.service.ts`, `worker.main.ts`, tests integración/admin.
- **Estimación:** 50–70 min.
- **Pasos:** 1) Tests RED: asset viejo/referenciado, reemplazo, expiración de upload, destroy OK/not-found/error, crash y reintento; un solo lease y no borrar la imagen ganadora. 2) Separar scan/enqueue y handler `destroy`, reutilizando `jobs`, `dedupeKey`, lease/fencing; scan 15 min y batch ≤20. 3) Ejecutar tests hasta verde y regresión catalog/admin; sin Cloudinary real.
- **Pruebas requeridas:** PostgreSQL aislado y `ImageProvider` fake; commit con pruebas en verde.
- **Hecho cuando:** reinicio/retry no borra assets usados y la operación normal no exige `npm run images:cleanup`.
- **Riesgos:** consultas/egress externa, cuota Cloudinary o errores de reloj/gracia.

### T15 — Implementar heartbeat y backlog logs saneados
- [x] T15 completada
- **Tipo:** LOCAL backend observability.
- **Estado:** Completada el 2026-12-11; eventos `worker_started/worker_heartbeat/worker_error/worker_stopped`, cadencia de 5 min y backlog PENDING/FAILED/oldestDue verificados en 4 pruebas unitarias y 1 de integración, sin datos sensibles.
- **Objetivo:** producir señales útiles de worker/cola para Railway Observability sin nuevo health endpoint de detalles.
- **RF/RNF:** RF18, RF25, RNF06, CL05.
- **Depende de:** T11–T14.
- **Archivos/componentes:** `worker.main.ts`, `worker.service.ts`, logger, tests.
- **Estimación:** 25 min.
- **Pasos:** 1) Tests de heartbeat cada 5 min y agregados PENDING/FAILED/oldestDue. 2) Añadir eventos JSON `worker_started`, `worker_heartbeat`, `worker_error`, `worker_stopped`. 3) Asegurar que no loguean ID, reference, recipient, encrypted payload, tokens o secrets.
- **Pruebas requeridas:** Vitest fake clock y búsqueda de strings sensibles en fixtures; commit con pruebas en verde.
- **Hecho cuando:** health state y backlog pueden diagnosticarse sin datos personales ni query por request.
- **Riesgos:** heartbeat falso si tick/event loop se bloquea; usar tiempo monotonic y timestamp UTC.

### T16 — Implementar routing y streaming del proxy Cloudflare con TDD
- [x] T16 completada
- **Tipo:** LOCAL frontend Worker, test-first.
- **Estado:** Completada el 2026-12-11; origen fijo HTTPS, rutas `/api/v1`, streaming, filtro hop-by-hop, secreto/IP de borde, métodos GET/POST/PUT/PATCH/DELETE/HEAD/multipart y rechazo de rutas ambiguas verificados en 10 pruebas unitarias. La verificación `wrangler dev` queda registrada para T18, cuando se añada la configuración Wrangler.
- **Objetivo:** implementar el proxy API con origen fijo, streaming y sin fallback API→SPA.
- **RF/RNF:** RF10–RF12, RF15, RNF07, CL01–CL02.
- **Depende de:** T01.
- **Archivos/componentes:** `frontend/unified/cloudflare/worker.ts`, tests Worker y fixture upstream.
- **Estimación:** 50–70 min.
- **Pasos:** 1) Tests RED: `/api/v1`, subrutas, `/api/other`, Host/query/path `//evil`, headers con URL, origen fijo y ausencia de open proxy/fallback HTML. 2) Implementar base HTTPS controlada, URL con pathname/query, body stream, filtro hop-by-hop y headers de edge/IP. 3) Verificar métodos/query/JSON/multipart en verde; no Railway real.
- **Pruebas requeridas:** unit/Workers runtime local y `wrangler dev`; commit con pruebas en verde.
- **Hecho cuando:** ningún input de usuario elige host, API no recibe HTML y el método/body se conservan.
- **Riesgos:** normalización de path, separadores codificados, open proxy o límites CPU/body.

### T17 — Implementar respuestas, cookies y redirects del proxy con TDD
- [x] T17 completada
- **Tipo:** LOCAL frontend/security, test-first.
- **Estado:** Completada el 2026-12-11; 3 cookies separadas, 204, Problem Details, 206/attachment, `no-store` y 301/302/307/308 con `Location` preservado y sin follow ni fuga del secreto verificados en 9 pruebas unitarias.
- **Objetivo:** conservar respuestas, cookies y redirects sin cache ni fuga del secreto edge.
- **RF/RNF:** RF13–RF15, CL03; plan D14.
- **Depende de:** T16.
- **Archivos/componentes:** Worker nuevo y tests de respuesta/redirect.
- **Estimación:** 45–60 min.
- **Pasos:** 1) Tests RED: 3 `Set-Cookie`, 204, Problem Details, 206, attachment, `no-store` y 301/302/307/308 con `Location` externo; verificar que no hay segunda subrequest ni secreto al host externo. 2) Implementar fetch con `redirect: manual`, copia fiel de status/headers/body, cookies separadas y política de `Location`. 3) Ejecutar tests hasta verde.
- **Pruebas requeridas:** tests TDD de cookies/status/range/error; commit con pruebas en verde.
- **Hecho cuando:** no hay follow automático, no se filtra el secreto y las respuestas contractuales se conservan.
- **Riesgos:** alterar un 3xx legítimo o revelar el host upstream.

### T18 — Configurar Wrangler SPA/static assets y rutas profundas
- [x] T18 completada
- **Tipo:** LOCAL frontend config.
- **Estado:** Completada el 2026-12-11; Wrangler 4.150.0 (compatible con Node local 22.14), assets `dist`, SPA fallback, Worker solo en `/api/v1`, `worker:types` y dry-run sin deploy verificados; `wrangler dev` sirvió `/cliente`, `/terminal` y `/admin` como HTML y `/api/v1/health` por el Worker (502 esperado con API_ORIGIN placeholder).
- **Objetivo:** servir `dist` con fallback SPA y ejecutar Worker solo en API.
- **RF/RNF:** RF10–RF14, RNF07/RNF11.
- **Depende de:** T16–T17.
- **Archivos/componentes:** `frontend/unified/wrangler.jsonc` nuevo, Worker config, assets headers si aplican.
- **Estimación:** 25 min.
- **Pasos:** 1) Configurar assets/binding, SPA fallback, run_worker_first API y `workers.dev`. 2) Revisar caché de assets vs API y headers de index. 3) Ejecutar build, types y dry-run; pruebas direct navigation `/cliente/**`, `/terminal/**`, `/api/v1/**`.
- **Pruebas requeridas:** frontend build, Wrangler local/dry-run.
- **Hecho cuando:** rutas profundas resuelven sin que API reciba HTML y solo API invoca proxy.
- **Riesgos:** fallback intercepta `/api` o asset paths invocan innecesariamente Worker.

### T19 — Verificar cliente HTTP same-origin y bundle frontend
- [x] T19 completada
- **Tipo:** LOCAL frontend/security.
- **Estado:** Completada el 2026-12-11; cliente, SSE y ajustes de sesión usan `/api/v1` relativo en producción, override solo en desarrollo; bundle escaneado sin Railway, localhost, secretos ni URLs PostgreSQL.
- **Objetivo:** conservar `/api/v1` relativo y detectar secretos o dependencias absolutas a Railway.
- **RF/RNF:** RF14, RF24, RNF07/RNF10.
- **Depende de:** T18.
- **Archivos/componentes:** `client.ts`, `ThemeProvider.tsx`, `SessionSettings.tsx`, `vite.config.ts`, bundle tests.
- **Estimación:** 25 min.
- **Pasos:** 1) Buscar APIs callers/variables `VITE_*` sin abrir `.env.local`. 2) Mantener defaults relativos en production; dev proxy solo local. 3) Build bundle y escanear dominios/secrets ficticios; no tocar UI ajena.
- **Pruebas requeridas:** unit tests API client, build y bundle scan.
- **Hecho cuando:** producción habla solo `/api/v1` y ningún secreto/origin Railway entra al bundle.
- **Riesgos:** consumidores aparte del client (SSE/administración) usan base absoluta.

### T20 — Completar el cambio obligatorio de NIP
- [x] T20 completada
- **Tipo:** LOCAL frontend/backend, test-first; sin envío ni cambio de credenciales reales.
- **Estado:** Completada funcionalmente el 2026-12-11; formulario obligatorio sobre `PATCH /auth/pin` existente, validación 4 dígitos/confirmación, CSRF, errores sin filtrar datos, revocación por contrato, foco/aria y retorno al login; 4 pruebas de componente y regresión de rutas en verde. Backend sin cambios. Capturas 1280/768/390 en `evidence/t30/`; aceptación visual humana final en T47.
- **Objetivo:** completar la ruta de cambio de NIP obligatorio desde login restringido hasta acceso permitido, respetando la sesión y contrato actuales.
- **RF/RNF:** RF01, RNF06, RNF10–RNF11; plan AUTH-01.
- **Depende de:** T01. No depende del contrato readiness T03.
- **Archivos/componentes:** `frontend/unified/src/app/router.tsx`, feature acotada de NIP y pruebas; `shared/auth`/backend auth/accounts solo si se demuestra una brecha y su contrato se aprueba.
- **Estimación:** 60–90 min.
- **Pasos:** 1) Añadir tests RED con actor sintético/local preparado para login restringido, cambio válido/inválido, logout y transiciones de sesión. 2) Implementar el formulario y flujo usando las rutas/contrato existentes; no crear un segundo gestor de sesión. 3) Si endpoint, validación o revocación no están cubiertos por el contrato aprobado, detener ese cambio y solicitar aprobación SDD antes de alterar backend/API.
- **Pruebas requeridas:** FE + VIS; BE si cambia backend. Verificar que no se conserva NIP/token en storage/logs y que no hay acceso operativo antes del cambio; la verificación remota queda para T41.
- **Hecho cuando:** el cambio obligatorio funciona conforme a spec/contrato, errores no filtran datos y la UI mantiene patrones actuales; cualquier brecha contractual está bloqueada explícitamente, no improvisada.
- **Riesgos:** ampliar semántica de autenticación o debilitar revocación/controles para completar el formulario.

### T21 — Completar UI de verificación y recuperación de correo
- [x] T21 completada
- **Tipo:** LOCAL frontend, test-first; sin Brevo real.
- **Estado:** Completada el 2026-12-11; alta opcional de correo, verificación y recuperación con token de un solo uso, expirado/reutilizado, validación, antienumeración existente y limpieza de URL verificados en 7 pruebas de componente; sin envío real. Backend sin cambios.
- **Objetivo:** completar alta/cambio de correo verificado y recuperación de NIP desde la UI, conservando tokens, expiración y antienumeración del contrato actual.
- **RF/RNF:** RF02, RNF06, RNF10–RNF11; plan AUTH-01/WORK-03.
- **Depende de:** T01, T20.
- **Archivos/componentes:** feature de cuenta/recuperación, `frontend/unified/src/app/router.tsx` y pruebas; backend accounts/auth solo si una brecha contractual se aprueba.
- **Estimación:** 60–90 min.
- **Pasos:** 1) Tests RED para correo opcional, cambio con correo anterior conservado hasta verificar el nuevo, token de un uso/30 min, vencido/reutilizado, error, antienumeración y limpieza de URL. 2) Implementar con el cliente HTTP, sesión y estilos existentes; no crear sesión ni login implícito al verificar. 3) Detener cualquier cambio de contrato/backend no cubierto y remitirlo a aprobación SDD.
- **Pruebas requeridas:** FE + VIS; sin envío real. Comprobar que tokens/NIP no se persisten en storage/logs y que los estados de error son accesibles.
- **Hecho cuando:** la UI completa los estados del contrato RF02 sin rediseño, sin enumeración y sin persistir secretos.
- **Riesgos:** introducir enumeración, tokens en URL/historial o estilos nuevos no aceptados.

### T22 — Asegurar transporte durable de correo y outbox
- [x] T22 completada
- **Tipo:** LOCAL backend/worker, test-first; proveedor simulado.
- **Estado:** Completada el 2026-12-11; éxito, timeout, 429, error de proveedor, payload vencido/corrupto, reintento y outbox sin transporte verificados en pruebas unitarias e integración PostgreSQL aislada; sin Brevo real ni log de destinatario/token.
- **Objetivo:** conservar outbox, cifrado, leases, reintentos y fallo cerrado del transporte de correo sin enviar mensajes reales.
- **RF/RNF:** RF02/RF18, RNF06/RNF09; plan WORK-03.
- **Depende de:** T02, T13.
- **Archivos/componentes:** `backend/src/worker/mail.transport.ts`, `main.ts`, servicio/repositorio y configuración estrictamente necesaria; pruebas.
- **Estimación:** 45–60 min.
- **Pasos:** 1) Tests RED de éxito, timeout, 429, error del proveedor, reinicio y reintento; un fallo no debe marcar éxito ni perder el job. 2) Implementar/configurar el transporte existente con secretos fuera del repo y sin loguear cuerpo, destinatario ni token. 3) Documentar que la entrega externa no garantiza exactly-once y mantener el envío real para T38.
- **Pruebas requeridas:** BE + integración con PostgreSQL aislado y proveedor fake; no Brevo real.
- **Hecho cuando:** jobs/outbox sobreviven fallo/reinicio, el fallo no avanza el éxito y logs/argumentos no exponen secretos.
- **Riesgos:** duplicados externos, pérdida de outbox o filtración de contenido/destinatario.

### T23 — Validar IaC Railway y comandos de build/start/migration
- [x] T23 completada
- **Tipo:** LOCAL backend/config; `plan` remoto solo tras autorización de lectura.
- **Estado:** Completada localmente el 2026-12-11; SDK `railway` 3.21.0, API/worker/PostgreSQL privado, Node 22.24, health `/api/v1/ready`, secrets `preserve()` por servicio, build con devDependencies y migración solo en predeploy API; import/typecheck en verde. `railway config plan` remoto no se ejecutó por requerir proyecto/autorización de lectura y queda como gate de T31/T32 (sin deletes verificados aún).
- **Objetivo:** declarar API/worker/PostgreSQL en IaC TypeScript monorepo y definir comandos reproducibles por servicio.
- **RF/RNF:** RF20/RF25, RNF01/RNF06/RNF08.
- **Depende de:** T01, T08–T09, T11, T13.
- **Archivos/componentes:** `backend/.railway/railway.ts`, backend package/lock, Railway CLI/SDK, engines/.nvmrc y configuración de deploy.
- **Estimación:** 45 min.
- **Pasos:** 1) Verificar versiones de CLI/SDK y añadir SDK `railway` dev-only solo si compatibilidad está confirmada. 2) Definir source/root `backend`, API/worker/PostgreSQL privado, Node 22, secrets preserve/sealed y health. 3) Proponer `RAILPACK_NODE_VERSION=22.24.0` si sigue vigente; API `node dist/server.js`, worker `node dist/worker/main.js`, y `prisma migrate deploy` solo en predeploy API. 4) Ejecutar parse/build/dry-run local; ningún `apply` ni recurso.
- **Pruebas requeridas:** build Node 22, config estática y CLI plan solo-lectura con autorización; no creación de recursos.
- **Hecho cuando:** plan no propone deletes involuntarios, no hay secretos literales, worker no migra y las señales SIGTERM llegan al proceso Node.
- **Riesgos:** IaC puede exigir vincular proyecto; Railpack/native argon2 incompatibles. Dockerfile vuelve a plan solo ante fallo reproducible.

### T24 — Añadir CI frontend y validate Wrangler sin publish
- [x] T24 completada
- **Tipo:** LOCAL GitHub CI.
- **Estado:** Completada el 2026-12-11; workflow Node 22 con lint/typecheck/unit/component/build, `wrangler types`/dry-run, Smoke E2E bloqueante (9/9) y suite E2E completa no bloqueante. Los 84 fallos preexistentes quedaron comparados contra el baseline `5542800` y documentados en [e2e-known-failures.md](e2e-known-failures.md); sin secretos ni deploy.
- **Objetivo:** cubrir build/lint/types/tests frontend y Worker sin desplegar.
- **RF/RNF:** RF09–RF14, RNF01/RNF07/RNF10/RNF11.
- **Depende de:** T01, T16–T21.
- **Archivos/componentes:** `.github/workflows/frontend-ci.yml` nuevo; frontend package lock.
- **Estimación:** 25 min.
- **Pasos:** 1) Node22, npm ci, lint/typecheck/unit/component/E2E/build. 2) Añadir `wrangler types`/`wrangler deploy --dry-run` sin login/deploy. 3) Confirmar suites E2E no reportan 0 tests como éxito.
- **Pruebas requeridas:** workflow syntax, `FE`, Worker tests.
- **Hecho cuando:** CI no tiene secrets external ni deploy triggers y reporta conteos.
- **Riesgos:** workflows disparados por PR/forks no reciben secrets; no ponerlos como requisito live.

### T25 — Implementar utilidades de backup/cifrado testeables sin R2
- [x] T25 completada
- **Tipo:** LOCAL, workflow helper.
- **Estado:** Completada el 2026-12-11; dump custom por `PGDATABASE` sin URL en args, validación `PGDMP`, cifrado age con `AGE_PUBLIC_RECIPIENT`, headers age, SHA-256/tamaño, manifest sin secretos, permisos temporales, borrado del plaintext antes del upload y cleanup en éxito/fallo verificados en 10 pruebas; sin túnel ni R2 reales.
- **Objetivo:** capturar dump desde túnel, cifrar, verificar hash y preparar upload/manifest R2 sin servicios live.
- **RF/RNF:** RF22–RF24, RNF05/RNF06/RNF10.
- **Depende de:** T01, T04.
- **Archivos/componentes:** script(s) propuestos en `.github/scripts/` o `scripts/`, tests fake.
- **Estimación:** 30 min.
- **Pasos:** 1) Tests red para CLI/missing vars/pg_dump failure/corrupt/checksum. 2) Implementar `pg_dump -Fc`, age encryption con public recipient, permisos de archivo temporal y cleanup. 3) Stub de S3/R2 que valida `put` y manifest no sensible; no connection URL en args/logs.
- **Pruebas requeridas:** script tests, syntax/security scan; no access real tunnel.
- **Hecho cuando:** mock workflow no guarda dump plaintext y failed upload no registra backup success.
- **Riesgos:** CLI Railway muestra credential en salida, memory/disk temp leaks y clave privada mal custodiada.

### T26 — Definir manifest y política GFS 7/4/3 verificable (sin aplicar)
- [x] T26 completada
- **Tipo:** LOCAL/config review.
- **Estado:** Completada el 2026-12-11; JSON con locks/lifecycle por prefijo, validación de lifecycle posterior al lock, simulación de objetos reales con locks, 6/18 meses, límites de calendario, ejecuciones perdidas y duplicados con 7/4/3 estable y pico máximo de 16 en 12 pruebas. Sin aplicar al bucket ni credenciales.
- **Objetivo:** preparar una política GFS para la opción B aprobada (12 h, 15 objetos) que conserve de forma verificable 7 respaldos diarios, 1 intradía, 4 semanales y 3 mensuales, sin asumir que 90 días garantizan tres copias mensuales.
- **RF/RNF:** RF22–RF23, RNF05/RNF06.
- **Depende de:** T04, T25.
- **Archivos/componentes:** `r2-retention-policy.json` propuesto, runbook, pruebas de parser y simulación de calendario.
- **Estimación:** 40 min.
- **Pasos:** 1) Definir slots diarios (uno por día UTC), semanales (uno por semana ISO) y mensuales (uno por mes calendario), con prefijos y locks; lifecycle nunca precede al lock. 2) Simular límites de mes, meses de 28/30/31 días, ejecuciones perdidas, duplicados y reintentos; comprobar que la rotación conserva exactamente 7/4/3 y no deriva por retención de 90 días. 3) Calcular objetos/costos para la cadencia aprobada y exigir aprobación antes de aplicar.
- **Pruebas requeridas:** validación JSON, fixtures de calendario, semántica mock de lock/lifecycle; no tocar bucket.
- **Hecho cuando:** la política demuestra conteos 7/4/3 en los escenarios simulados, con alerta/rollback y costos visibles, sin aplicar cambios.
- **Riesgos:** lock incorrecto, lifecycle demorado o pérdida de slots mensuales por límites de calendario; no aplicar como parte de CI normal.

### T27 — Preparar workflow de backup con cadencia, retries y frescura
- [x] T27 completada
- **Tipo:** LOCAL GitHub Actions config; no secrets/trigger externo.
- **Estado:** Completada el 2026-12-11; workflow UTC 00/12 con gate `BACKUP_ENABLED`, credenciales R2 mapeadas a AWS CLI, `railway link`/SSH key para túnel capturado sin imprimir URL, dump/age, verificación `head-object` antes de `last-success`, retry 3×300 s incluyendo upload, rotación 7/4/3/1 y alerta de fallo; 5 pruebas estáticas. Sin ejecutar secrets, R2 ni schedule real; túnel real se valida en T35.
- **Objetivo:** orquestar la cadencia B aprobada (12 h), retry ≤30 min, rotación GFS 15 objetos, alertas 20/24 h y marca de frescura sin activar recursos todavía.
- **RF/RNF:** RF22–RF24, RNF05/RNF06/RNF10.
- **Depende de:** T25–T26.
- **Archivos/componentes:** `.github/workflows/postgres-backup.yml` propuesto.
- **Estimación:** 35 min.
- **Pasos:** 1) `schedule` UTC default branch + manual dispatch y `BACKUP_ENABLED` default disabled; la cadencia no se hardcodea como “diaria” si T04 aprueba otra. 2) Limitar permisos a read contents; secrets no disponibles a PR/forks; no GitHub artifacts. 3) Ejecutar rotación 7/4/3, reintentos acotados y actualizar el último éxito solo tras verificar el objeto; un fallo debe alertar y no avanzar frescura. 4) Validar YAML/fixtures con el gate apagado.
- **Pruebas requeridas:** workflow static tests/fixture action; confirmar ausencia de URL/password en logs y conteos GFS correctos.
- **Hecho cuando:** el trigger no usa secretos ni red con el gate off, la cadencia es configurable y la frescura solo avanza con un backup verificado.
- **Riesgos:** GitHub schedule se demora o falla, retries insuficientes, coste GHA compartido.

### T28 — Preparar operations-check con frescura RPO y alertas
- [x] T28 completada
- **Tipo:** LOCAL GitHub/observability config.
- **Estado:** Completada el 2026-12-11; evaluador saneado de readiness, worker, backlog, FAILED, frescura 20/24 h, último backup, PostgreSQL, R2, Worker y créditos; workflow horario con gate `OPS_MONITORING_ENABLED`, sin secretos ni red con gate off, verificado en 6 pruebas.
- **Objetivo:** comprobar en fixtures worker/backlog, frescura 20/24 h, Railway/volumen y cuota Worker, con alertas de ejecuciones perdidas o fallidas según [monitoring-alerts.md](monitoring-alerts.md).
- **RF/RNF:** RF18, RF22–RF25, RNF04–RNF06.
- **Depende de:** T05, T15, T27.
- **Archivos/componentes:** `.github/workflows/operations-check.yml` nuevo, parser de logs/manifest.
- **Estimación:** 35 min.
- **Pasos:** 1) Tests fixtures para worker muerto, oldest queue, backup sin éxito, edad warning/crítico, fallo/retry y quota/volume. 2) Crear workflow horario con gate `OPS_MONITORING_ENABLED` default off y output saneado. 3) Alinear umbrales con el margen RPO aprobado (no solo 24 h); definir notificación GitHub y no habilitar secretos.
- **Pruebas requeridas:** unit/fixture, workflow lint, dry-run; no Railway token.
- **Hecho cuando:** cada alarma tiene valor/threshold ligado a RPO y los tests no filtran token/PII; gates off no hacen network request.
- **Riesgos:** scheduled Actions se demora, umbrales tardíos o falsos positivos.

### T29 — Escribir guía y viabilidad operativa revisión 2
- [x] T29 completada
- **Tipo:** LOCAL documental.
- **Estado:** Completada el 2026-12-11; runbook reproducible, variables/gates, deploy/migraciones, admin, backup/restore, monitoreo, rollback y costos documentados; validación distingue evidencia local de gates remotos y T36 puntual de T37 sostenido.
- **Objetivo:** describir instalación, despliegue, contratos, operación, monitoreo, RPO/RTO, rollback y costos a partir del plan real.
- **RF/RNF:** RF24–RF25, RNF05–RNF10.
- **Depende de:** T01–T05, T20–T28.
- **Archivos/componentes:** `viability-r2.md`, `runbook-r2.md`, `validation-r2.md` nuevos.
- **Estimación:** 30 min.
- **Pasos:** 1) Tabla variables por frontend/CF/API/worker/PG/R2/Cloudinary/Brevo. 2) Instrucciones zero-to-deploy y migration/restore/rollback con cada operación marcada autorizada/no ejecutada. 3) Freemium limits, alternatives/cost, monitoring alerts, image cleanup, GFS 7/4/3 verificable, margen RPO y diferencia entre restauración puntual y cumplimiento sostenido. 4) No presentar RPO/RTO como cumplidos sin T37.
- **Pruebas requeridas:** revisión de links/content, no secrets, `DOC`.
- **Hecho cuando:** guía reproducible y límites/riesgos no se presentan como desplegados/probados; la evidencia sostenida se distingue de una prueba puntual.
- **Riesgos:** guía puede contener comandos destructivos; marcar explícitamente sólo QA/backup targets.

### T30 — Ejecutar verificación local completa
- [x] T30 completada
- **Tipo:** LOCAL con datos sintéticos.
- **Estado:** Completada el 2026-12-11 tras T30-CORR; BE/FE/Wrangler, integración, build, restore sintético y VIS 1024/1280/390 verdes. E2E completo conserva 84 fallos preexistentes documentados; aceptación humana final en T44/T47.
- **Objetivo:** ejecutar matrices de backend, frontend, Wrangler, tests proxy/worker y restore local.
- **RF/RNF:** Todos aplicables localmente; RNF01, RNF03, RNF10–RNF11.
- **Depende de:** T06–T29.
- **Archivos/componentes:** todas las suites locales; PostgreSQL Docker temporal PG17.
- **Estimación:** 45 min (excepción justificada: suites varias y registro separado de resultados).
- **Pasos:** 1) BE, FE, test integration, builds y Worker dry-run, incluidos los negativos locales de Stripe/tarjeta y correo simulado. 2) Probar migración/restauración con test DB y synthetic snapshot. 3) Registrar tests exactos, fallos/skip, screenshots VIS y no declarar E2E vacíos como green.
- **Pruebas requeridas:** comandos anteriores; no env real/proveedor externo.
- **Hecho cuando:** evidencia local por RF/RNF aplicables con run IDs y ausencia de cambios en datos reales.
- **Riesgos:** runner local apuntando a `.env`; confirmar TEST_DATABASE_URL aislada antes.

### T30-CORR — Corregir deriva schema/migraciones detectada por T30
- [x] T30-CORR completada
- **Tipo:** LOCAL backend/database, correctiva de T30.
- **Estado:** Completada el 2026-12-11; defaults `updated_at` alineados con `@updatedAt`, tipos `SMALLINT` y defaults 0/1440 de `store_hours` documentados en schema, migración correctiva no destructiva y verificación limpia + upgrade sintético.
- **Depende de:** T30 (bloqueo), T29.
- **Causa raíz:** migraciones `20261209_preparation_areas` y `20261210_store_hours` añadieron `DEFAULT CURRENT_TIMESTAMP` a `updated_at`, que Prisma `@updatedAt` no declara; `store_hours` y `store_settings` se crearon como `SMALLINT` mientras `schema.prisma` usaba `Int`; `store_hours.opens_at_minute`/`closes_at_minute` tenían defaults 0/1440 no reflejados en schema.
- **Archivos:** `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261211_align_updated_at_defaults/migration.sql`.
- **Migración:** retira solo los defaults de `updated_at` en `preparation_areas`, `store_hours` y `store_settings`; no altera tipos, filas ni constraints. No se editaron migraciones históricas.
- **Pruebas:** `db:validate`; `db:verify:docker` (22 comprobaciones, mutantes C01–C04); instalación limpia vía runner; upgrade sintético desde migraciones previas con conteos preservados; unitarias 333; integración PostgreSQL 17; typecheck/build.
- **Riesgo residual:** defaults de `opens_at_minute`/`closes_at_minute` se conservan intencionalmente para el estado 24/7 inicial; documentados en schema.
- **Hecho cuando:** `prisma migrate diff` vacío, `db:verify` verde, actualización sin pérdida y commit atómico.

### T31 — Provisionar Railway QA (EXTERNA: requiere autorización)
- [ ] T31 completada
- **Tipo:** EXTERNA / recursos y gasto potencial.
- **Estado:** BLOQUEADA — corrección local, verificación de cuenta, proyecto/entorno QA y plan remoto completados el 2026-12-12; servicios API/worker no creados; pendiente T32 y aprobación de su procedimiento. Evidencia: [t31-local-iac-qa.md](t31-local-iac-qa.md).
- **Objetivo:** crear un ambiente Railway QA sintético con Postgres privado y servicios API/worker dentro de límites aprobados.
- **RF/RNF:** RF20–RF21, RNF04–RNF06.
- **Depende de:** T20–T30; permiso que indique proyecto, entorno, budget y destino.
- **Archivos/componentes:** Railway QA project/services/volume, IaC plan.
- **Estimación:** 30–45 min más alta de cuenta.
- **Pasos:** 1) Revisar `.railway/railway.ts` plan, count services/volumes/storage/billing. 2) Obtener autorización escrita para cada recurso. 3) Aplicar solo cambios del proyecto QA y documentar IDs/versions sin secretos.
- **Pruebas requeridas:** `railway config plan/apply` controlado; no producción.
- **Hecho cuando:** Railway QA privado, coste/cuotas y estado quedan documentados; PG público remains disabled.
- **Riesgos:** cuotas/pagos/resource creation; abortar si supera free/authorized budget.

### T32 — Desplegar API/worker y migrar Railway QA
- [ ] T32 completada
- **Tipo:** EXTERNA / deployment QA.
- **Estado:** BLOQUEADA — preparación local de IaC, secretos por referencia y rama `release/qa` completada el 2026-12-12; pendiente provisión remota de secretos, origen Cloudflare y autorización por fases. Evidencia: [t32-preparation.md](t32-preparation.md).
- **Objetivo:** validar Node22, build/start, secret edge, DB private pool, una migración y worker production mode en QA.
- **RF/RNF:** RF15–RF21, RNF01–RNF06.
- **Depende de:** T03 approval, T23–T31.
- **Archivos/componentes:** Railway service vars/secrets, IaC; no secrets en repo.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Configurar vars mediante canales sealed; comprobar no TCP proxy DB. 2) Deploy API con preDeploy `migrate deploy` y health readiness aprobado; deploy worker sin migration. 3) Probar direct origin gate, Worker token, restart/shutdown y R2/Cloudinary/Brevo config presence.
- **Pruebas requeridas:** smoke QA synthetic, service logs/health; no production data.
- **Hecho cuando:** service versions, migrations and private db/path are recorded; no secret values in evidence.
- **Riesgos:** migration/destructive effect, Free credits stop service; explicit authorization before each deploy.

### T33 — Desplegar Cloudflare Worker QA y comprobar proxy
- [ ] T33 completada
- **Tipo:** EXTERNA / Cloudflare account and deployment.
- **Estado:** Pendiente de autorización específica.
- **Objetivo:** desplegar Worker/Static Assets a workers.dev y comprobar same-origin a Railway QA.
- **RF/RNF:** RF10–RF16, RNF07.
- **Depende de:** T18, T19, T32; permisos Cloudflare/Worker name.
- **Archivos/componentes:** Wrangler config, Worker, secrets Cloudflare sealed.
- **Estimación:** 30 min.
- **Pasos:** 1) Confirmar name/account/subdomain, API_ORIGIN fixed and secret channel. 2) `wrangler deploy --dry-run` then only with explicit deploy approval perform `wrangler deploy`. 3) Test routes/cookies/errors/no-cache and direct Railway without token.
- **Pruebas requeridas:** manual browser/API suite synthetic; Worker logs/metrics.
- **Hecho cuando:** evidence lists worker URL/version and each route outcome without cookies/tokens.
- **Riesgos:** publishing static/Worker resource is deployment; no execution absent explicit approval.

### T34 — Crear R2 QA bucket, tokens y reglas protegidas
- [ ] T34 completada
- **Tipo:** EXTERNA / R2 resource, credentials and policy.
- **Estado:** Pendiente de autorización específica.
- **Objetivo:** validar storage offsite, least privilege, GFS locks/lifecycle, cuota y comandos efectivos.
- **RF/RNF:** RF22–RF23, RNF05–RNF06.
- **Depende de:** T04, T26, T31; owner/account and cost approval.
- **Archivos/componentes:** R2 QA bucket; secret storage in GitHub env only after approved.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Confirm free tier/account use, bucket location and cost. 2) Create QA bucket; create writer bucket-scoped Object Read/Write, read-only restore, separately held lock/admin credentials. 3) Apply lock/lifecycle only against QA after `wrangler/cf` version verification, then test delete/overwrite denial.
- **Pruebas requeridas:** R2 QA 409 lock test, read-only restore, lifecycle schedule/latency; no production objects.
- **Hecho cuando:** policy/credentials/cost/retention are verified with synthetic QA objects.
- **Riesgos:** R2 enablement may require billing setup; lock admin misconfiguration/bucket delete; task pauses if costs or permissions differ.

### T35 — Ejecutar backup workflow contra QA
- [ ] T35 completada
- **Tipo:** EXTERNA / GitHub secrets and data export.
- **Estado:** Pendiente de autorización separada.
- **Objetivo:** validar tunnel noninteractive, cadencia aprobada, cifrado, rotación GFS, reintentos, frescura y alertas con datos sintéticos.
- **RF/RNF:** RF22, RNF05–RNF06.
- **Depende de:** T27, T28, T31–T34; explicit workflow/secrets authorization.
- **Archivos/componentes:** GitHub QA environment secrets; workflow schedule stays disabled until explicit enable.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Configure project-scoped Railway token/R2 writer secret only in protected env. 2) Run `workflow_dispatch` QA; suppress/mask Railway CLI tunnel output. 3) Verify encrypted object/manifest/checksum/size/egress/Actions minutes, retry behavior, freshness marker, alert on failure and 7/4/3 rotation counts.
- **Pruebas requeridas:** authorized manual workflow run; inspect sanitized logs.
- **Hecho cuando:** hay un backup QA válido, el último éxito solo avanza tras verificar, la rotación conserva 7/4/3 y no hay plaintext/secret en repo/logs.
- **Riesgos:** target de producción, prints de DB URL o cadencia no aprobada; abortar si environment/ref no es QA.

### T36 — Restaurar backup QA: evidencia puntual
- [ ] T36 completada
- **Tipo:** EXTERNA/isolated restore, requires specific authorization.
- **Estado:** Pendiente de autorización y isolated destination.
- **Objetivo:** confirmar decrypt/checksum/pg_restore y registrar el tiempo/dato de una restauración puntual, sin declarar cumplimiento sostenido.
- **RF/RNF:** RF23, RNF05, CL07–CL08.
- **Depende de:** T35; separate restore target ready and approved.
- **Archivos/componentes:** `runbook-r2.md`, QA R2, PostgreSQL isolated PG17.
- **Estimación:** 45–60 min (restore + data validation; split if >30m).
- **Pasos:** 1) Use read-only R2 token and separately recovered private key. 2) Restore only to isolated QA, verify constraints, counts/orders/payments/sales/cash sessions and API health. 3) Record the data point and wall-clock duration of this restore; do not restore over source. 4) Etiquetar el resultado como evidencia puntual; T37 medirá cumplimiento sostenido.
- **Pruebas requeridas:** pg_restore exit-on-error and smoke/integration tests; synthetic dataset.
- **Hecho cuando:** la restauración puntual es verificable y el informe no extrapola RPO/RTO sostenido desde una sola muestra.
- **Riesgos:** key unavailable/corrupt dump/restore onto primary; stop immediately on wrong destination.

### T37 — Medir cumplimiento sostenido de RPO/RTO
- [ ] T37 completada
- **Tipo:** EXTERNA/QA observation; requiere autorización, ventana y destino aislado.
- **Estado:** Pendiente; no se infiere de una restauración puntual.
- **Objetivo:** medir el cumplimiento sostenido de frescura RPO y recuperación RTO durante una ventana definida.
- **RF/RNF:** RF22–RF23, RNF05, CL07–CL08.
- **Depende de:** T35–T36; autorización de ventana y dataset sintético.
- **Archivos/componentes:** `validation-r2.md`, runbook, métricas de workflows R2/GitHub.
- **Estimación:** 45–60 min más ventana de observación; dividir si excede una unidad revisable.
- **Pasos:** 1) Definir ventana (por ejemplo, 7 días o 14 ejecuciones programadas), edad máxima aceptable y criterio de fallo. 2) Registrar cada ejecución/retry/fallo, último éxito y alertas; provocar o registrar al menos un fallo recuperable sin datos reales. 3) Medir RPO observado y repetir/completar una restauración cronometrada para RTO. 4) Distinguir explícitamente restauración puntual de cumplimiento sostenido.
- **Pruebas requeridas:** QA sintético autorizado; no datos reales ni restauración sobre el origen.
- **Hecho cuando:** el periodo observado demuestra RPO≤24 h y RTO≤4 h con margen documentado, o se registra BLOCKED con delta medido. Una sola restauración no acredita cumplimiento sostenido.
- **Riesgos:** ventana insuficiente, costos/límites de Actions o falsa confianza por una muestra única.

### T38 — Entregar correo real a mailbox QA en Brevo
- [ ] T38 completada
- **Tipo:** EXTERNA / API key/sender/send; specific authorization.
- **Estado:** Pendiente de autorización de remitente y buzón QA.
- **Objetivo:** comprobar verificación y recuperación por outbox/worker con Brevo actual.
- **RF/RNF:** RF02/RF18, RNF06.
- **Depende de:** T22, T32–T33; worker QA listo y sender/cuota confirmados. No depende de los flujos POS.
- **Archivos/componentes:** Railway secrets `BREVO_API_KEY`, `MAIL_FROM` only in provider secret storage; `validation-r2.md`.
- **Estimación:** 25–30 min.
- **Pasos:** 1) Confirm official account quota and registered sender/domain/auth. 2) Send only synthetic QA verification/recovery message. 3) Verify receipt, links point to workers.dev, expire/reuse behavior and no sensitive logs.
- **Pruebas requeridas:** live API send and inbox receipt, separate from mocks.
- **Hecho cuando:** provider acceptance and mailbox receipt evidence captured without exposing complete token/link.
- **Riesgos:** email goes to non-QA; abort if recipient/sender not explicitly authorized.

### T39 — Verificar Cloudinary QA upload/inspect/delete real
- [ ] T39 completada
- **Tipo:** EXTERNA / credentials and synthetic image; specific authorization.
- **Estado:** Pendiente de Cloudinary QA account/keys.
- **Objetivo:** testear signed upload, metadata validation, replace, worker cleanup y quota real.
- **RF/RNF:** RF19, RNF06.
- **Depende de:** T14, T32–T33; QA asset/product and Cloudinary credentials authorized.
- **Archivos/componentes:** Cloudinary QA config; no credentials in files.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Upload valid/invalid synthetic images; check size/type/signature. 2) Inspect and associate; verify failures retain previous image. 3) Run worker cleanup only after grace and validate deletion not-found/retries and quota usage.
- **Pruebas requeridas:** live provider against test account/assets, fake regression remains.
- **Hecho cuando:** upload/lookup/delete verified and asset reference/data consistency recorded.
- **Riesgos:** use of real media, deletion of referenced asset or quota exceed; stop if QA isolation unknown.

### T40 — Crear primer administrador sintético en Railway QA
- [ ] T40 completada
- **Tipo:** EXTERNA / interactive credentials over approved tunnel.
- **Estado:** Pendiente de autorización de QA user.
- **Objetivo:** rehearse safe admin CLI and validate first login/change-PIN/session controls.
- **RF/RNF:** RF01/RF21, RN03.
- **Depende de:** T10, T32; migraciones QA aplicadas y ruta de login disponible; identidad sintética aprobada.
- **Archivos/componentes:** admin tool, QA Railway tunnel, no user real.
- **Estimación:** 25 min.
- **Pasos:** 1) Confirm QA DB URL over SSH tunnel, no public proxy, no existing admin mutation. 2) Create one synthetic admin via hidden prompt. 3) Check Argon2id, role, required PIN flow if relevant, logs/output only success event.
- **Pruebas requeridas:** manual TTY, service login and second-run no-op/reject.
- **Hecho cuando:** admin exists only in QA and password never appears in history/logs/evidence.
- **Riesgos:** accidentally point to live DB; abort if project/env mismatch.

### T41 — Remotely verify origin, CSRF, sessions and readiness
- [ ] T41 completada
- **Tipo:** EXTERNA/QA browser/API, synthetic.
- **Estado:** Pendiente de authorization of QA live tests and approved readiness contract.
- **Objetivo:** validate cookies/proxy direct-origin protection and actor/session rules.
- **RF/RNF:** RF01–RF03, RF10–RF16, RF25.
- **Depende de:** T03, T08, T20–T22, T32–T33, T40.
- **Archivos/componentes:** E2E live tests, `validation-r2.md`.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Login staff/customer, CSRF/mutations, refresh/logout/revocation/change actor and `/ready`. 2) Attempt direct Railway functional request, wrong edge secret, forged IP/Origin and upstream redirect. 3) Check all cookies through workers.dev and private API no-store.
- **Pruebas requeridas:** Playwright/Supertest live safe cases, no tests destructively mutate a shared database.
- **Hecho cuando:** expected status/error matrix documented with sanitized evidence; no cookie/secrets saved.
- **Riesgos:** session data in screenshots, origin bypass, touching real accounts; use QA only.

### T42 — Validar CASH/POS/caja/QR/registro en Railway QA
- [ ] T42 completada
- **Tipo:** EXTERNA/QA synthetic operations.
- **Estado:** Pendiente de authorization and dataset.
- **Objetivo:** exercise operational cash path and related customer flow without real sales.
- **RF/RNF:** RF04–RF07, RF09, RNF02/RNF10.
- **Depende de:** T32–T33, T40–T41.
- **Archivos/componentes:** live e2e/validation evidence.
- **Estimación:** 45 min (split if scenarios exceed one reviewable run).
- **Pasos:** 1) Open own cash session, create mobile/cashier order, QR manual/camera, charge synthetic cash and reconcile sale. 2) Kitchen READY, ticket/reprint, guest QR registration, expiry/retry/idempotency. 3) Verify UI does not offer card checkout and a direct synthetic request cannot start Stripe or contact its provider. 4) Close cash session and verify no duplicate/foreign caja actions.
- **Pruebas requeridas:** no mocks, only synthetic/test transaction data in authorized QA; physical camera cases deferred to T44.
- **Hecho cuando:** order/payment/sale/cash totals consistent and repeated requests do not duplicate; screenshots/details sanitized.
- **Riesgos:** cash order mistakenly created in live business database; abort on target mismatch.

### T43 — Validar recuperación, administración y reportes en QA
- [ ] T43 completada
- **Tipo:** EXTERNA/QA synthetic, no real customer email.
- **Estado:** Pendiente de authorization/buzón.
- **Objetivo:** verificar recovery/email, admin permissions, dashboard, reports and exports on deployed revision.
- **RF/RNF:** RF02–RF03, RF09, RF24.
- **Depende de:** T21–T22, T38, T40–T41.
- **Archivos/componentes:** live tests, `validation-r2.md`.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Verify email and recover/reset NIP using QA mailbox, one-use expiry, rate/anti-enumeration. 2) Exercise admin-only customer/order/cash/report views and permissions. 3) Export supported CSV/PDF/XLSX and compare synthetic values.
- **Pruebas requeridas:** provider real inbox plus endpoint/browser e2e and expected data comparison.
- **Hecho cuando:** role/ownership/data protections and all report downloads verified with synthetic data.
- **Riesgos:** send QA links to non-QA or leak tokens/export personal data.

### T44 — Verificar Safari/iPad, QR camera y Electron Windows
- [ ] T44 completada
- **Tipo:** EXTERNA/manual device; explicit device/user approval.
- **Estado:** Pendiente de hardware and QA deployment authorization.
- **Objetivo:** validate HTTPS deployment and device behaviors without loosening Electron/browser protections.
- **RF/RNF:** RF07–RF08, RNF07/RNF11.
- **Depende de:** T33, T42, T43.
- **Archivos/componentes:** manual acceptance evidence, Electron security tests/installer.
- **Estimación:** 45 min (hardware/manual scenarios).
- **Pasos:** 1) Safari iPad direct deep route, login, camera QR over workers.dev and manual fallback. 2) Windows portable/NSIS terminal, login, print, blocked client route, no secret in package. 3) Capture comparable states, keyboard/focus and axe if UI changed.
- **Pruebas requeridas:** manual hardware plus `npm run dist:win` and E2E Electron; no signing claim without signature.
- **Hecho cuando:** evidence includes browser/version/device/printer and all failures/limits.
- **Riesgos:** camera permissions or Electron sandbox relaxed; such workaround requires new approval.

### T45 — Cargar cinco usuarios, reiniciar servicios y medir recuperación
- [ ] T45 completada
- **Tipo:** EXTERNA/load-and-recovery QA; explicit window/resource authorization.
- **Estado:** Pendiente de test environment/threshold approval.
- **Objetivo:** cumplir mínimo cinco concurrentes y measure service/resource usage, worker/db restart and persistence.
- **RF/RNF:** RF18/RF20/RF23, RNF02–RNF06.
- **Depende de:** T32–T33, T36, T40–T43; thresholds/window/dataset approved.
- **Archivos/componentes:** load scenario/script, Railway and Worker metrics, validation report.
- **Estimación:** 45–60 min (load and restarts; split if test window bigger).
- **Pasos:** 1) Define mix/duration/stop condition, synthetic accounts. 2) Run five users with orders/catalog/caja/exports, record latency/errors/requests, CPU/RAM/db connections/egress/credits. 3) Restart worker/API/DB only with authorization; confirm leases/persistence and no duplicates. 4) Cross-link T36 (restauración puntual) and T37 (cumplimiento sostenido); no declarar RPO/RTO sostenido si T37 falta.
- **Pruebas requeridas:** controlled synthetic load and before/after data reconciliation.
- **Hecho cuando:** minimum five users verified, results/costs recorded, no artificial hard user limit, and recovery evidence is correctly labeled as puntual or sostenida.
- **Riesgos:** workload can consume credits/fill 0.5GB PG or alter test state; stop on thresholds.

### T46 — Configure UptimeRobot only after always-on decision
- [ ] T46 completada
- **Tipo:** EXTERNA optional account/monitor.
- **Estado:** Pendiente; only if commercial plan never sleeps and user authorizes account.
- **Objetivo:** configure free 5-minute API readiness/email alerts without exposing private data.
- **RF/RNF:** RF25, RNF04–RNF06.
- **Depende de:** T08, T44–T45, owner/alert recipient, approved always-on plan.
- **Archivos/componentes:** UptimeRobot monitor configuration/runbook; no application secret.
- **Estimación:** 20 min.
- **Pasos:** 1) Confirm target `https://<workers.dev>/api/v1/ready`, 200/503 semantics and recipient. 2) Create monitor only after separate authorization. 3) Simulate authorized outage/recovery and confirm no wake/cost behavior violates selected plan.
- **Pruebas requeridas:** manual monitor event and email alert; monitor disabled in Railway Free test.
- **Hecho cuando:** alert route is accepted, no sensitive response details shown, and activation/deactivation documented.
- **Riesgos:** endpoint check keeps a free Railway service awake or goes to wrong origin; don't create without approval.

### T47 — Final revisión y reporte de aceptación
- [x] T47 completada
- **Tipo:** LOCAL documentation/review after all evidence.
- **Estado:** Completada el 2026-12-11 con veredicto **NO APROBADO PARA PRODUCCIÓN**; reporte en [final-acceptance-report.md](final-acceptance-report.md). T31–T46 bloqueadas, T37 sin RPO/RTO sostenido y E2E con deuda; no se abre producción.
- **Objetivo:** consolidate spec/plan traceability, risk, actual costs/evidence, blocked tests and state; no production opening.
- **RF/RNF:** RF01–RF25, RNF01–RNF11.
- **Depende de:** all tasks applicable; external tasks may be recorded blocked only with reason, never marked successful.
- **Archivos/componentes:** `validation-r2.md`, `viability-r2.md`, `runbook-r2.md`, final report.
- **Estimación:** 30–45 min.
- **Pasos:** 1) Verify matrix per RF/RNF and statuses. 2) Independent review of code/contract/security/diff/evidence/cost. 3) Distinguish single restore T36 from sustained RPO/RTO T37; present unresolved external gates for human decision.
- **Pruebas requeridas:** re-run only required suites approved; no unapproved live action.
- **Hecho cuando:** no false success; RPO/RTO sustained evidence exists in T37 or is explicitly BLOCKED; commercial operation remains closed until separate approval.
- **Riesgos:** treating QA acceptance or one restore as sustained production readiness.

## 4. Resumen de ejecución y gates

### T01–T30 — Locales/configuración/documentación

Se pueden ejecutar sin cuentas ni secretos de proveedor, salvo los dry-run que requieran lectura externa; estos se separan y autorizan. T03 requiere aprobación del contrato readiness antes de implementar T08. Las tareas que incluyen tests RED y GREEN se cierran en un solo commit con las pruebas obligatorias en verde. Ningún workflow GHA ejecuta un schedule con secretos mientras el gate esté apagado.

### T31–T46 — Externas

Cada tarea especifica los recursos/credenciales/operación y necesita autorización expresa propia. Los destinos usan datos sintéticos y pruebas no destructivas. R2, Railway, Cloudflare, Brevo, Cloudinary y UptimeRobot no se crean/configuran por aprobar `task.md`. La restauración puntual de T36 no acredita el cumplimiento sostenido que mide T37.

### Revisión final (T47)

No abre producción ni autoriza gastos, recursos nuevos o despliegue comercial. Si falta autorización o el RPO/RTO sostenido no se mide en T37, registrar BLOCKED, no APPROVED.

Estimación orientativa: T01–T30 ≈15–19 h locales; T31–T46 ≈9–13 h efectivas más ventana de observación y esperas externas; T47 ≈30–45 min. Las tareas externas largas deben dividirse antes de ejecutarse si exceden una unidad revisable.

## 5. Matriz de cobertura

| RF/RNF | Tareas | Verificación prevista |
|---|---|---|
| RF01 | T20, T30, T40–T41, T45 | cambio obligatorio local y validación remota de sesión restringida/login sintético |
| RF02 | T21–T22, T30, T38, T43 | UI/transporte local, entrega QA y verificación/recuperación |
| RF03 | T41, T43 | admin/permisos/historial de caja |
| RF04, RF05, RF06 | T30, T42 | pedidos CASH, caja, pago único y negativos locales/remotos de Stripe |
| RF07–RF08 | T44 | QR camera/manual, print y Electron Windows aislado |
| RF09 | T42–T44 | catálogo, registro QR, cuenta/favoritos/historial/reportes/exportaciones |
| RF10, RF11, RF12, RF13, RF14 | T16–T19, T33, T45 | rutas profundas, semántica request/response, cookies y same-origin/no-cache |
| RF15–RF16 | T06–T07, T17, T45 | edge gate/bypass, IP/redirect confiables y CORS/CSRF |
| RF17–RF18 | T11–T13, T15, T45 | backoff ≤15 s, leases, retry/restart/TERM y heartbeat/backlog |
| RF19 | T14, T39 | cleanup durable, lease/fencing y Cloudinary QA real |
| RF20 | T09, T23, T32, T45 | pool, único migrador, PostgreSQL privado y persistencia/reinicio |
| RF21 | T10, T40 | admin CLI seguro de una sola creación / QA TTY |
| RF22–RF23 | T04, T26–T28, T34–T37, T45 | GFS 7/4/3, locks, backup cifrado, restauración puntual y RPO/RTO sostenido |
| RF24–RF25 | T02–T03, T23–T24, T27–T30, T47 | variables, contratos IaC/readiness, monitoreo/runbook y evidencia |
| RNF01–RNF03 | T01, T09, T11, T23–T24, T45 | Node 22, pool, backoff/latencia/carga de queries |
| RNF04–RNF06 | T04–T05, T27–T37, T45–T47 | costos/cuotas/sleep, RPO/RTO/monitoreo y gates |
| RNF07–RNF08 | T18–T19, T23, T44–T45 | navegadores/móvil/Electron y límites de origen/servicio |
| RNF09 | T14, T22, T38–T39 | abstracciones de proveedor, transporte simulado y QA Cloudinary/Brevo |
| RNF10–RNF11 | T20–T21, T30, T41–T47 | evidencia sintética, fidelidad visual/axe y aceptación |

## 6. Bloqueos y pendientes

- T03 must receive explicit API/OpenAPI contract approval before T08; no implementation occurs first.
- T04/T26 policy is a proposal: R2 Bucket Lock/lifecycle cannot be applied without specific account/bucket authorization, verified cost and proof that GFS 7/4/3 fits actual quota.
- T04 decision approved: option B (12 h, retry ≤30 min, alerts 20/24 h, 15 objects). T27/T28 must implement it without contradicting the approved cost/retry conditions.
- GFS 7/4/3 is not assumed from 90-day retention; T26 must prove the counts with calendar/month-boundary simulation and T35 must verify object counts in QA.
- GHA tunnel/token must run non-interactively, mask Railway connection output and stay within available GitHub/Railway credits; otherwise backup is blocked until an alternative/cost is approved.
- T31–T46 are individually gated external/paid-risk tests; no production DB, actual orders/customer data, or real sender recipient.
- UptimeRobot monitoring stays disabled on Railway Free tests and requires an always-on commercial plan plus explicit authorization.
- T36 proves one restore only; T37 must measure sustained freshness/RPO/RTO across scheduled runs, retries and at least one recoverable failure. Do not mark sustained compliance without T37.
- If any paid plan/account resource is necessary, record USD pricing and MXN estimate only after rate/fees are verified, and wait for explicit budget authorization.

## 7. Aprobación del backlog

- [ ] Identificadores únicos, 47 tareas originales + T30-CORR y dependencias válidas.
- [ ] Cada unidad RED/GREEN relacionada está agrupada y su commit deja pruebas obligatorias en verde.
- [ ] Cobertura completa RF01–RF25 / RNF01–RNF11.
- [ ] Tareas locales separadas de recursos/cuentas/credenciales/gastos/deploy.
- [ ] Cada tarea tiene un criterio de cierre con un único commit local atómico, Conventional Commit en inglés y hash reportado después del commit.
- [ ] T01–T30 y T30-CORR completadas y T31–T46 pendientes/bloqueadas; ninguna tarea pendiente se marca completada sin evidencia.
- [ ] Aprobación explícita del usuario antes de comenzar a modificar código.
