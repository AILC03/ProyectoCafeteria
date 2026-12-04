# Tareas — SPEC-PROD-001

- Fecha: 2026-11-28.
- Fuentes: [spec.md](spec.md) y [plan.md](plan.md), aprobados por el responsable en conversación.
- Estado: backlog redactado por encargo; pendiente de aprobación y autorización de ejecución. Todas las tareas están **no iniciadas**.
- Nombre de archivo: `task.md` por solicitud explícita; sustituye las menciones prospectivas a `tasks.md`.

## 1. Reglas comunes

1. Una tarea a la vez, salvo autorización expresa de paralelismo. Aprobar este documento no equivale a aprobar un contrato nuevo, recursos externos o despliegue.
2. Antes de iniciar: confirmar autor y revisor nominales independientes, autorización, dependencias, fuentes actuales y `git status --short`. Todas las asignaciones están por confirmar; los perfiles de revisión indicados no son asignaciones aceptadas ni autorización de subagentes.
3. Cada tarea termina con alcance revisado, matriz requisito → archivo/contrato → prueba → evidencia y resultado de revisión. Registrar omisiones/bloqueos como tales; no sumar pruebas omitidas a aprobadas.
4. Ninguna tarea autoriza secretos versionados, cambios de credenciales existentes, datos reales, migraciones destructivas, modificación de históricos, desactivación de controles ni contratación de servicios pagos. Destinos/remitentes/cuentas QA deben aprobarse antes de operar.
5. Los archivos esperados son rutas candidatas a confirmar al inspeccionar. Cambios de seguridad/negocio/API o arquitectura requieren aceptación explícita de contrato/ADR antes del runtime; bloquear solo la parte dependiente.
6. Toda UI aplica VIS01–03: reutilizar estilos/componentes actuales por área, sin rediseño; capturas comparables 1280/768/390, teclado/foco, axe y aceptación visual humana. No restaurar lógica demo ni introducir bibliotecas por extensión.
7. Commits, push, merge, despliegues, migraciones y envíos reales requieren autorización propia. No crear archivos vacíos de evidencia ni presentar una propuesta como infraestructura activa.
8. Si al inspeccionar una tarea resulta demasiado amplia o exige contratos no previstos, dividirla y obtener aprobación antes de ampliar la implementación.

### Verificaciones reutilizables

- **DOC:** revisar archivos nuevos y diff, enlaces y `git diff --check`; formato aplicable. En archivos no rastreados revisar su contenido explícitamente.
- **BE:** desde `backend/`, `npm run format:check`, `typecheck`, `lint`, `test`, `build`; HTTP: `api:validate`; persistencia/auth: `db:validate`, `test:integration` y `db:verify` con runner autorizado sobre BD aislada. `npm test` no sustituye integración. Node compatible según F0.
- **FE:** desde `frontend/unified/`, `npm run lint`, `typecheck`, `test`, `test:e2e`, `build`; registrar número real de pruebas y suites pertinentes.
- **UI:** VIS01–03, capturas con altura/estado/fixture identificados, comparación con el estilo vigente del área y aceptación visual explícita; no confundir con evidencia de mocks.
- **LIVE:** API y destinos autorizados, dataset sintético, sin mocks; inspeccionar setup antes de `npm run test:e2e:live`. No apuntar runners destructivos locales a Supabase compartido.
- **WIN:** `npm run dist:win`, inspección de artefactos y prueba manual Windows contra HTTPS acordado; no declarar firmado un artefacto sin firma.

Todas las tareas aplican DOC. Los comandos se concretan con pruebas dirigidas antes de ejecutar; si no aplican o están bloqueados, justificarlo. La evidencia remota debe evitar tokens, NIP, correos completos de recuperación y secretos.

## 2. F0 — Viabilidad y decisiones

### PROD-01 — Viabilidad de proveedores gratuitos y runtime

- Requisitos: INF06, INF05, CAP02; plan F0.
- Alcance/archivos: redactar `viability.md` en esta carpeta; inspeccionar `backend/package.json`, `frontend/unified/package.json` y documentación oficial vigente de los cuatro proveedores. Sin crear servicios ni cambiar dependencias.
- Aceptación: fuentes/fecha para cuotas, términos, suspensión, límites de conexiones, logs, backups, correo y worker; compatibilidad Node `>=22.13 <23`, plataforma Windows y seguridad/soporte del runtime. Distinguir viable, condicionado y bloqueado; no asumir SMTP/worker gratuito.
- Dependencias/puerta: backlog y tarea autorizados. Si hay incompatibilidad, proponer alternativa o tarea correctiva; aprobación antes de implementarla.
- Verificación/revisión: DOC y contraste de fuentes oficiales; revisor de infraestructura/backend por confirmar. Salida: informe de viabilidad, no despliegue.
- Estado propio: **implementada y verificada documentalmente el 2026-11-28 en [viability.md](viability.md)**; sin revisión independiente ni aceptación. Resultado: viable solo con condiciones; Vercel Hobby bloqueado por uso no comercial, worker gratuito no disponible y Supabase Free sin respaldos automáticos. No se crearon servicios ni cuentas.

### PROD-02 — Topología HTTPS, cookies, BD y aislamiento

- Requisitos: INF01–04, CAP03, P01/P04; plan F0.
- Alcance/archivos: `decisions.md`, `viability.md`; inspeccionar configuración HTTP/BD, guardas/sesión y Electron existentes. Documentar opciones sin alterar código ni recursos.
- Aceptación: dominio/topología, orígenes exactos, previews, cookies/CSRF/refresh, fallback SPA, pool/TLS/migraciones Supabase, separación de destinos y acceso controlado para cinco usuarios; identificar costes o límites de dominio/remitente. Supabase solo PostgreSQL, no Auth.
- Dependencias/puerta: PROD-01. P01/P04 requieren aceptación explícita; bloqueos no se resuelven abriendo CORS ni quitando seguridad.
- Verificación/revisión: DOC y matriz de amenazas/escenarios negativos; perfiles backend/seguridad/operación por confirmar. No atribuir pruebas de cookies reales a un diseño documental.
- Estado propio: **implementada documentalmente el 2026-11-28 en [decisions.md](decisions.md)**; pendiente P01, P03–P06 y aceptación. Topología aceptada: frontend y API percibidos como mismo origen mediante rewrite de Vercel (DP-05), sin cambiar cookies `SameSite=Lax`/`__Host-`; Supabase session pooler IPv4 5432 y un solo entorno remoto propuesto. No se ejecutaron pruebas de red.

### PROD-03 — Decisión worker y transporte Brevo

- Requisitos: INF05–06, RF02, P02/P03; plan F0/F1.
- Alcance/archivos: `decisions.md`; inspeccionar `backend/src/worker/` y contratos de cuentas/recuperación. Proponer ejecución y transporte SMTP/API compatibles con coste cero, sin activarlos.
- Aceptación: restart/reintentos/jobs cifrados y efectos únicos preservados; política ante suspensión/cuota; remitente QA verificable, canal permitido y límites contrastados. Si exige combinar procesos, cron o nuevo proveedor, presentar ADR; no asumir aprobación.
- Dependencias/puerta: PROD-01/02; aceptar P02/P03 y ADR aplicable antes del runtime.
- Verificación/revisión: DOC, escenarios entrega/fallo/reintento/reinicio; backend/seguridad/operación por confirmar.

## 3. F1–F2 — Contratos y flujos locales

### PROD-04 — Diseño contractual y visual de NIP/correo

- Requisitos: RF01/02/06, SEG01–04, VIS01–03; plan F1.
- Alcance/archivos: `flow-design.md`, `decisions.md`, OpenAPI y ADR solo si existe brecha; inspeccionar router, account, shared/auth y módulos auth/accounts. Sin implementar UI/API.
- Aceptación: matriz completa de endpoints existentes/ausentes, validaciones/errores, uso único/30 minutos, revocación/sesión restringida, enlaces con token limpiado, antienumeración y CASH-only. Inventario de CSS/componentes actuales y composición de pantallas con estados por área, sin nueva estética.
- Dependencias/puerta: PROD-02/03; aceptación contractual y de adaptaciones antes de implementar. Si no hay cambios de API, registrar el contrato vigente que se reutiliza.
- Verificación/revisión: DOC, `api:validate` y formato si se modifica contrato; revisión backend/frontend/seguridad por confirmar. No declarar aprobaciones visuales no recibidas.

### PROD-05 — Completar cambio obligatorio de NIP

- Requisitos: RF01, SEG01–03, VIS01–03; plan F2.
- Alcance/archivos: `frontend/unified/src/app/router.tsx`, feature acotada de NIP y pruebas; shared/auth y backend auth/accounts solo si PROD-04 identifica brecha aprobada. Sin segundo gestor de sesión ni cambio de credenciales existentes para probar.
- Aceptación: reset QA → login restringido → formulario válido → transición conforme contrato; errores, validaciones, revocación y logout; sin token/NIP en storage/logs y sin acceso operativo antes de cambiarlo. Estética actual por área.
- Dependencias/puerta: PROD-04 con contrato/diseño aceptados, BD QA local autorizada si aplica.
- Verificación/revisión: FE + UI; BE si se modifica backend y LIVE diferida a PROD-14; revisión frontend/seguridad independiente. Cierre local no equivale a aceptación remota.

### PROD-06 — Correo de cuenta y verificación

- Requisitos: RF02, SEG01–04, VIS01–03; plan F2.
- Alcance/archivos: feature cliente de cuenta/verificación, router y pruebas; backend accounts solo para brechas aprobadas. Reutilizar cliente HTTP, sesión y contratos; no activar Brevo real.
- Aceptación: correo opcional, alta/cambio con anterior conservado hasta verificar nuevo, token de un uso/30 minutos, estados vencido/reutilizado/error, limpieza de fragmento y sin persistencia; no crear sesión implícita por verificar. Reutilizar estilos vigentes.
- Dependencias/puerta: PROD-04; contrato/diseño aceptados.
- Verificación/revisión: FE + UI y BE aplicable; pruebas de enlace/montaje/repetición/errores. LIVE diferida a PROD-14; revisión frontend/backend/seguridad según cambios.

### PROD-07 — Solicitud y confirmación de recuperación de NIP

- Requisitos: RF02, SEG01–04, VIS01–03; plan F2.
- Alcance/archivos: feature cliente de recuperación, router y suites; backend accounts/auth únicamente para brecha aprobada. Sin cambio de reglas de identidad ni recuperar cuentas del personal por extensión.
- Aceptación: requiere correo verificado; respuesta sin enumeración, límites y errores; token de un uso/30 minutos, confirmación y revocación conforme contrato; sin token en URL persistente/logs/storage. Usuario puede volver al acceso; no login automático no contratado.
- Dependencias/puerta: PROD-04/06; contrato/diseño aceptados.
- Verificación/revisión: FE + UI y BE aplicable; expiración, reutilización, entrada inválida, 429 y red. LIVE en PROD-14; revisión seguridad/frontend/backend pertinente.

### PROD-08 — Adaptar transporte y ejecución durable aprobados

- Requisitos: INF05, RF02, SEG02/03; plan F2.
- Alcance/archivos: `backend/src/worker/mail.transport.ts`, `main.ts`, servicio/repositorio y configuración estrictamente necesaria según PROD-03; pruebas y documentación. No desplegar ni enviar correos reales.
- Aceptación: transporte seleccionado sin secretos por defecto; jobs/outbox existentes, cifrado, leases y reintentos preservados; fallo/cuota/reinicio no pierden trabajos ni producen éxito falso. Documentar semántica de entrega y posibles duplicados externos sin prometer exactly-once del proveedor.
- Dependencias/puerta: PROD-03/04 y arquitectura aceptada; dependencias nuevas requieren autorización. Si la configuración existente basta, no refactorizar por rutina.
- Verificación/revisión: BE, transporte simulado, cuota/fallo y concurrencia; auditoría si cambia dependencia. Revisor backend/seguridad; entrega real pendiente PROD-14.

### PROD-09 — Asegurar publicación CASH-only

- Requisitos: RF06, SEG03; plan F2.
- Alcance/archivos: inspeccionar configuración server/worker y creación de pedidos/checkout; frontend carrito y tests solo si hay brecha. Mantener implementación histórica Stripe inactiva.
- Aceptación: UI no crea tarjeta/checkout, backend no inicia Stripe ni permite efectos de tarjeta por petición directa; política para solicitudes no habilitadas conforme contrato aceptado. No eliminar soporte histórico de lectura de tickets Stripe ni alterar ventas existentes.
- Dependencias/puerta: PROD-04 y aceptación de cualquier cambio contractual. Si todo está cubierto, entregar evidencia sin modificar código innecesariamente.
- Verificación/revisión: BE/FE según alcance y negativos directos; UI si cambia presentación; revisor backend/frontend por confirmar.

## 4. F3 — Preparación del ensayo

### PROD-10 — Inventario y ensayo local de migraciones

- Requisitos: DB01/02, INF04; plan F3.
- Alcance/archivos: `migration-inventory.md`, procedimiento en `runbook.md`; inspeccionar `backend/prisma/`, runners y evidencias previas. Consultar estado remoto solo con destino y acceso autorizados.
- Aceptación: distinguir aplicado/versionado/desconocido por entorno; reconciliar discrepancias; migración limpia y actualización probadas sobre BD desechable; instrucciones de despliegue sin `migrate dev`, `db:prepare` ni resets compartidos. No reescribir migraciones aplicadas.
- Dependencias/puerta: PROD-01/02, cambios de esquema de F2 identificados; destinos temporales autorizados.
- Verificación/revisión: BE de persistencia aplicable, diff de esquema y rollback/compatibilidad de aplicación; datos/backend por confirmar. No aplicar todavía al ensayo remoto.

### PROD-11 — Configuración reproducible y procedimiento de ensayo

- Requisitos: INF01–06, DB03, OPS01/03/04, SEG02; plan F3.
- Alcance/archivos: `runbook.md`, manifiestos Render/Vercel si necesarios, configuración backend/Vite/Electron y ejemplos saneados. Sin crear recursos ni escribir valores secretos.
- Aceptación: raíces/build/start/output, SPA, orígenes, DB/pool, worker, limpieza, remitente, health HTTP vs BD/worker y carga QA documentados; distinguir variables públicas de servidor y canales de claves. Versión compatible y procedimiento de detención/recuperación definidos.
- Dependencias/puerta: PROD-02/03/08/09/10 y flujos locales aplicables verificados. Cambios de runtime/endpoint requieren tareas/contratos propios si no fueron aprobados.
- Verificación/revisión: DOC, BE/FE según archivos modificados, inspección de bundle sin secretos; backend/frontend/operación por confirmar.

### PROD-12 — Preparar recursos y desplegar ensayo restringido

- Requisitos: INF01–06, DB01–03, OPS01/03, SEG02; plan F3.
- Alcance/archivos: recursos aprobados Vercel/Render/Supabase/Brevo, inventario saneado y `validation.md`; configuración por canales seguros, migración autorizada y dataset QA. Sin apertura a usuarios del piloto.
- Aceptación: autorización explícita identifica destinos/operaciones/remitente y datos; respaldo previo si existe información; migraciones aplicadas comprobadas, HTTPS/SPA, conectividad y worker funcionales; rollback/parada documentados. No registrar secretos ni cambiar cuentas ajenas.
- Dependencias/puerta: PROD-05–11 aplicables cerradas; G4 expresa y P01–P04 resueltas. Si falta autorización, tarea bloqueada, no ejecutada parcialmente por inferencia.
- Verificación/revisión: humo HTTP/BD/worker y orígenes, inventario de versiones/migraciones/QA; operación/backend independiente. No redirigir test runners destructivos al destino remoto.

## 5. F4 — Aceptación integrada real

### PROD-13 — Sesiones, permisos y CASH-only publicados

- Requisitos: INF02–04, SEG01–04, RF06; plan F4.
- Alcance/archivos: suites live dirigidas y `validation.md`; navegador y API de ensayo sin mocks. Ningún refactor correctivo ajeno en una tarea de aceptación.
- Aceptación: cookies, CORS/Origin/CSRF, refresh coordinado, vencimiento/logout/cambio de actor y negativos por rol/propiedad; ausencia de credenciales/tokens en bundle/storage/logs; checkout deshabilitado por UI y petición directa.
- Dependencias/puerta: PROD-12, matriz QA/roles y operaciones autorizadas.
- Verificación/revisión: LIVE, suites locales de seguridad pertinentes y revisión independiente; pruebas omitidas bloqueantes no cuentan como aprobadas.

### PROD-14 — NIP y correo Brevo reales

- Requisitos: RF01/02, INF05/06, SEG01–04, VIS01–03; plan F4.
- Alcance/archivos: suites live de cuenta/NIP/recuperación, `validation.md`; buzones QA y remitente autorizados. No usar teléfonos/correos de clientes reales.
- Aceptación: reset/login restringido/cambio NIP completo, envío y recepción verificados, correo anterior conservado hasta verificar nuevo, tokens vencidos/reutilizados rechazados, recuperación/revocación/antienumeración y límites; worker/reintento demostrado con fallos simulados separados del envío real.
- Dependencias/puerta: PROD-12/13, autorización de envíos y cuota disponible; diseño aprobado PROD-04.
- Verificación/revisión: LIVE + FE/BE dirigidas + UI, evidencia saneada sin enlaces secretos; revisión backend/frontend/seguridad y aceptación humana de capacidad/estilos.

### PROD-15 — Flujo CASH y administración publicados

- Requisitos: RF03–05/07/09, SEG03; plan F4.
- Alcance/archivos: suites live CASH/admin/regresión y `validation.md`; dataset controlado. Solo estados/datos QA autorizados.
- Aceptación: pedido móvil QR → escaneo sin cobro → pago único → cocina/LISTO → ticket; POS y apertura/cierre/caja ajena/conflictos, asociación de cliente, administración reciente y regresión dashboard/CSV. Conciliar pagos/ventas/importes, reimpresión sin nuevo cobro, QR vencido/alternativa manual y cámara física/impresión.
- Dependencias/puerta: PROD-12/13 y plan de dispositivos/dataset acordado. Si la matriz excede una tarea revisable, separar capacidades antes de ejecutar, sin omitirlas.
- Verificación/revisión: LIVE y suites locales dirigidas; UI solo superficies modificadas; revisión frontend/backend/datos y aceptación funcional humana. Hardware no probado queda explícitamente pendiente.

### PROD-16 — Distribución y aceptación Electron Windows

- Requisitos: RF08, INF02/03, SEG01/02; plan F4.
- Alcance/archivos: `frontend/unified/electron/`, package/config solo si es necesario; portable y NSIS, evidencia en `validation.md` y ubicación controlada de artefactos.
- Aceptación: paquetes inspeccionados, sin secretos ni respaldo offline del SPA; HTTPS/origen correcto, instalación/arranque/login/POS/caja/cobro/ticket/impresión, área cliente bloqueada e aislamiento intacto. Firma/SmartScreen documentados honestamente; no prometer firma sin ella.
- Dependencias/puerta: PROD-12/13/15, Windows/dispositivos acordados y configuración de distribución aprobada; cambios de permisos Electron requieren decisión previa.
- Verificación/revisión: WIN, FE y pruebas Electron aplicables; revisión seguridad/frontend y aceptación humana Windows. Cámara no justifica relajar sandbox o seguridad.

## 6. F5 — Recuperación, capacidad y operación

### PROD-17 — Política de respaldos y responsables

- Requisitos: REC01/03/04, OPS02/05, P05/P06; plan F5.
- Alcance/archivos: política en `runbook.md` y decisiones en `decisions.md`; sin ejecutar respaldos ni leer claves.
- Aceptación: almacenamiento externo protegido, frecuencia/retención, acceso y eliminación; recuperación de claves separada del respaldo; principal/suplente/canal de incidentes y ventana de prueba. Proponer RPO/RTO alcanzables o limitaciones de piloto explícitas, sin autoaprobar valores/nombres.
- Dependencias/puerta: PROD-01–03/10/11; aceptar P05/P06 antes de ensayo operativo. Puede prepararse sin acceso remoto.
- Verificación/revisión: DOC y revisión operación/seguridad; política no acredita backup activo ni restauración.

### PROD-18 — Ensayo de respaldo, restauración y recuperación

- Requisitos: REC01–04, OPS03/04; plan F5.
- Alcance/archivos: ejecución autorizada según runbook y evidencia saneada en `validation.md`; respaldos fuera de git y destino de restauración aislado.
- Aceptación: respaldo recuperable y claves disponibles por canal seguro, restauración comprobada de esquema/cuentas QA/órdenes/pagos/ventas/cajas; medir duración y antigüedad de datos. Ensayar recuperación de aplicación compatible con esquema y conciliación de operaciones, no rollback SQL destructivo.
- Dependencias/puerta: PROD-12/17; autorización identifica origen/destino/operaciones. Nunca restaurar sobre ensayo compartido o piloto como prueba.
- Verificación/revisión: conteos/constraints y humo dirigido en destino restaurado; revisor datos/operación/seguridad independiente; RPO/RTO contrastados sin convertir mediciones puntuales en garantía.

### PROD-19 — Carga piloto y arranque en frío

- Requisitos: CAP01–03, INF06, SEG03, OPS01; plan F5.
- Alcance/archivos: escenario reproducible de carga aprobado y `validation.md`; cinco sesiones distribuidas entre cliente/caja/cocina/admin. Herramienta/dependencia nueva requiere aprobación.
- Aceptación: duración, mezcla y umbrales acordados antes de medir; concurrencia efectiva, percentiles/errores/cuotas y coste observados; reinicio/suspensión/arranque en frío sin ventas duplicadas ni éxito falso. No generar carga pública ni caos contra servicios ajenos.
- Dependencias/puerta: PROD-12/13/15, P07 resuelta y ventana/destino autorizados.
- Verificación/revisión: LIVE y conciliación antes/después, evidencia de cinco usuarios; operación/backend independiente. No extrapolar resultados a plataforma pública ilimitada.

## 7. F6 — Cierre y apertura

### PROD-20 — Revisión de preparación y acta de aceptación

- Requisitos: todos los aplicables y spec §9.1; plan F6.
- Alcance/archivos: consolidar `validation.md`, `runbook.md` y `pilot-acceptance.md`; sin abrir acceso ni desplegar cambios adicionales.
- Aceptación: trazabilidad de todos los requisitos, versión/destinos identificados, estilo vigente aceptado, pendientes clasificados y riesgos gratuitos aceptados por el responsable; seguridad/integridad sin bloqueantes. Dominios, worker, correo, cinco usuarios, Windows y restauración comprobados.
- Dependencias/puerta: PROD-13–19 cerradas, correcciones necesarias verificadas y revisadas. Diferencias ensayo/piloto generan checklist explícito de preparación y revalidación, no herencia automática de evidencia.
- Verificación/revisión: auditoría documental y regresión BE/FE/LIVE pertinente a la versión candidata; revisores independientes y aceptación humana. No marcar aprobado hasta recibirla.

### PROD-21 — Apertura controlada y observación del piloto

- Requisitos: OPS01–05, CAP03 y spec §9.1; plan F6.
- Alcance/archivos: destino piloto autorizado, acceso del grupo QA, acta y registro de ventana inicial. No ventas reales ni publicidad/apertura ilimitada.
- Aceptación: autorización humana identifica versión, destino, ventana y responsables; preparación/migración propia si cambia destino, humo y revalidación de flujos críticos; acceso controlado, observación y capacidad de detener escrituras/recuperar. Registrar resultado de apertura o incidente y cierre seguro.
- Dependencias/puerta: PROD-20 aceptada y autorización explícita de apertura y operaciones remotas necesarias.
- Verificación/revisión: humo/LIVE autorizado y supervisión operación; aceptación del responsable al cierre. El piloto no habilita producción comercial automáticamente.

## 8. Orden y estado

```text
01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12
12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21
```

Secuencia propuesta conservadora, no autorizada todavía. PROD-17 puede prepararse antes según sus dependencias si el responsable la selecciona expresamente; el grafo de plan expresa dependencias, no permisos de paralelismo.

**Estado inicial de PROD-01…21:** no iniciadas; ejecutores y revisores por confirmar. Siguiente paso propuesto: aprobar este backlog y autorizar PROD-01, investigación documental de viabilidad sin configurar proveedores. Decisiones/contratos/despliegues posteriores conservan sus puertas independientes.
