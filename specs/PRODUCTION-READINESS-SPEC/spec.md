# SPEC-PROD-001 — Preparación para operación remota de una cafetería

- Revisión: 2, propuesta el 2026-12-10.
- Estado: **APROBADA** (aprobación explícita del responsable en conversación, 2026-12-10).
- Historial íntegro de la revisión 1: [spec-v1-2026-11-28.md](spec-v1-2026-11-28.md). Las decisiones anteriores se conservan también en [decisions.md](decisions.md), [viability.md](viability.md) y [PAUSE-AND-LOCAL-DEMO.md](PAUSE-AND-LOCAL-DEMO.md).
- Esta revisión, una vez aprobada, sustituirá el objetivo y la topología de la revisión 1; no borra evidencia ni concede autorización para implementar, contratar, crear recursos, migrar bases ni publicar.

## Revisión 2 — Especificación propuesta

### 1. Contexto y objetivo

Preparar Coffee’s POS para su primer uso remoto como sistema de una sola cafetería, conservando el monorepositorio, arquitectura funcional, interfaz, reglas de negocio y seguridad existentes. El objetivo es una preparación reproducible que pueda evolucionar desde pruebas gratuitas hacia una operación comercial definitiva, sin convertir el sistema en SaaS multi-tenant.

La topología objetivo solicitada es frontend y proxy en Cloudflare Workers Static Assets, API/worker/PostgreSQL en Railway, imágenes en Cloudinary, correo en Brevo, dominio inicial `workers.dev` y control de versiones en GitHub. Los planes gratuitos son una estrategia inicial de validación, no una restricción permanente. Si no satisfacen un criterio, se documentarán alternativas y costos antes de decidir; no se contratará ni publicará por inferencia.

El objetivo final contempla usuarios y datos reales de una cafetería. Esta revisión y su aprobación no autorizan la publicación ni pruebas destructivas o transacciones reales. Los ensayos emplearán datos sintéticos y entornos aislados.

### 2. Usuarios y actores

- Clientes: consulta del catálogo, registro, cuenta, pedidos y funciones ya disponibles.
- Personal: caja, cobro en efectivo, preparación, tickets e impresión.
- Administrador: operación y administración autorizadas por los permisos actuales.
- Operador responsable: configuración, despliegue, respaldos, recuperación y aceptación de riesgos.
- Worker: procesamiento de trabajos persistentes, correos, expiraciones y limpieza programada aprobada.

### 3. Alcance

Incluye preparar `frontend/unified`, el proxy same-origin, backend y worker independientes, PostgreSQL persistente, ejecución segura de migraciones, Cloudinary, Brevo, variables documentadas, pruebas, observabilidad operativa y guía reproducible de despliegue y recuperación.

La capacidad mínima inicial a validar es cinco usuarios concurrentes. Esa cifra no limita funcional ni arquitectónicamente el crecimiento posterior. Se conservan las funciones actuales de cliente, terminal, caja, CASH, QR, administración, cocina, reportes, CSV, móvil y Electron Windows.

### 4. Historias de usuario

- HU-1: Como cliente o empleado, quiero acceder por HTTPS a mis flujos actuales sin cambiar el modelo de sesión. (RF01–RF16)
- HU-2: Como operador de cafetería, quiero que caja, efectivo, QR, cocina, reportes y correos sigan el comportamiento actual. (RF01–RF09, RF17–RF19)
- HU-3: Como responsable, quiero recuperar la operación y los datos después de fallos con respaldos verificables. (RF20–RF23)
- HU-4: Como responsable, quiero empezar con cuotas gratuitas cuando sean compatibles y escalar servicios por separado cuando sea necesario. (RF24–RF25, RNF02–RNF06)

### 5. Reglas de negocio

- RN01: Se conserva el modelo actual de una sola cafetería y los permisos vigentes.
- RN02: Solo se habilita el comportamiento CASH existente; Stripe no se habilita para cobros reales.
- RN03: Se conservan Argon2id, cookies `HttpOnly`, `Secure` en producción, `SameSite=Lax`, prefijo `__Host-`, CSRF, JWT, refresh/revocación, permisos, rate limiting, validación e idempotencia. No se usará `SameSite=None` ni CORS comodín.
- RN04: PostgreSQL no se expone públicamente. Se mantienen Prisma y las migraciones existentes; no se cambia el esquema salvo necesidad técnica justificada y aprobación explícita.
- RN05: Un límite gratuito incompatible bloquea la capacidad afectada hasta que el responsable acepte una alternativa; documentar un costo no autoriza a incurrirlo.
- RN06: Los efectos internos serán idempotentes y protegidos por leases/fencing. No prometer entrega exactly-once ante una respuesta externa incierta.
- RN07: Los respaldos contendrán datos sensibles; se cifrarán y restringirán, y sus claves se custodiarán por separado.
- RN08: Los cinco usuarios concurrentes son un mínimo de validación, nunca un límite de producto.
- RN09: Las nuevas configuraciones y límites no deberán hardcodear el dominio inicial ni impedir validar orígenes, generar enlaces o escalar servicios de manera independiente en una evolución futura. No se implementa todavía aislamiento multi-tenant.

### 6. Requisitos funcionales (EARS)

- RF01: MIENTRAS una sesión requiera cambio obligatorio de NIP, EL SISTEMA permitirá completar el cambio conforme al contrato actual o cerrar sesión, sin conceder acceso operativo antes del cambio.
- RF02: CUANDO se solicite verificación de correo o recuperación de NIP, EL SISTEMA conservará los estados, expiración, uso único, protección contra enumeración y revocaciones existentes.
- RF03: CUANDO se use la administración actual, EL SISTEMA conservará pedidos, corrección/reset autorizados de clientes e historial de caja conforme a roles, auditoría y datos mínimos.
- RF04: CUANDO se complete un pedido móvil CASH por QR, EL SISTEMA conservará el flujo vigente hasta ticket, sin cobrar al escanear ni duplicar pago o venta ante reintentos.
- RF05: CUANDO el personal opere POS/caja, EL SISTEMA conservará la exigencia de caja propia abierta, asociación autorizada, cobro, cierre y diferencias.
- RF06: EL SISTEMA mantendrá Stripe/tarjeta fuera de la operación real de esta revisión tanto en la interfaz como en el runtime del backend.
- RF07: CUANDO se lea un QR en un dispositivo móvil, EL SISTEMA permitirá cámara en contexto HTTPS y conservará la alternativa manual; la reimpresión no realizará un nuevo cobro.
- RF08: CUANDO Electron Windows cargue la terminal remota, EL SISTEMA conservará HTTPS, aislamiento, navegación restringida y bloqueo del área cliente.
- RF09: EL SISTEMA conservará catálogo, registro por ticket, cuenta, favoritos, historial, dashboard, reportes y exportaciones vigentes sin regresiones.
- RF10: CUANDO el navegador recargue una ruta profunda de cliente o terminal, EL SISTEMA servirá la SPA para que React Router resuelva la ruta; una ruta API nunca recibirá el fallback HTML.
- RF11: CUANDO una solicitud use `/api/v1`, EL SISTEMA la reenviará al backend de destino controlado por configuración, sin permitir que el usuario elija o altere el destino.
- RF12: CUANDO el proxy reenvíe una solicitud, EL SISTEMA conservará método, parámetros de consulta, cuerpo, cookies, `Origin`, cabeceras CSRF e idempotencia, multipart, descargas y cabeceras necesarias, excluyendo solo cabeceras HTTP hop-by-hop.
- RF13: CUANDO el backend responda a través del proxy, EL SISTEMA conservará código, cuerpo y cabeceras, incluidas todas las cabeceras `Set-Cookie` separadas; las respuestas API no se almacenarán en caché compartida.
- RF14: CUANDO el frontend se comunique con la API, EL SISTEMA presentará ambas como un mismo origen HTTPS y conservará cookies y protecciones actuales para navegador, Safari/iPad y Electron.
- RF15: SI una solicitud llega directamente al API Railway sin autenticación del proxy, ENTONCES EL SISTEMA la rechazará, salvo la excepción mínima y documentada de salud; los encabezados reenviados no autenticados no se usarán para confiar en la IP del cliente.
- RF16: EL SISTEMA mantendrá CORS y validación de `Origin` exactos por entorno, CSRF en mutaciones y límites de abuso sin desactivar controles para resolver problemas de proxy.
- RF17: CUANDO el worker no encuentre trabajo, EL SISTEMA aplicará espera progresiva configurable; al encontrar trabajo, el intervalo volverá al mínimo configurado. Los intervalos serán variables de entorno con límites validados y la política se elegirá considerando consumo, PostgreSQL, latencia y recuperación.
- RF18: CUANDO haya jobs/outbox elegibles, EL worker conservará durabilidad, leases/fencing, reintentos, deduplicación, expiración conforme a las reglas actuales y recuperación de leases tras reinicio; una demora de polling no alterará los estados de negocio.
- RF19: CUANDO corresponda la limpieza diferida de imágenes, EL SISTEMA evaluará y priorizará ejecutarla mediante el worker existente, conservando exclusión, reintentos y protección contra borrar imágenes referenciadas; no se añadirá un servicio cron sin justificarlo y obtener aprobación.
- RF20: CUANDO se desplieguen o reinicien servicios, EL SISTEMA conservará PostgreSQL mediante almacenamiento persistente y aplicará migraciones existentes con `prisma migrate deploy` mediante un único ejecutor autorizado, sin reset remoto.
- RF21: CUANDO se cree el administrador inicial, EL PROCEDIMIENTO evitará credenciales predeterminadas y exposición de contraseña en código, historial de comandos o logs; no modificará cuentas existentes.
- RF22: EL SISTEMA generará automáticamente respaldos diarios cifrados fuera de la instancia principal de PostgreSQL, con control de acceso y evidencia de última ejecución; un fallo no se presentará como respaldo exitoso.
- RF23: CUANDO ocurra una recuperación, EL PROCEDIMIENTO restaurará en un entorno aislado, verificará esquema y coherencia de órdenes/pagos/ventas/cajas y tendrá como objetivos provisionales RPO ≤ 24 horas y RTO ≤ 4 horas.
- RF24: CUANDO se configure una variable, EL SISTEMA la documentará por servicio, propósito, obligatoriedad, formato, sensibilidad y ejemplo seguro; ningún secreto de servidor llegará al bundle Vite, URL, repositorio o logs.
- RF25: EL SISTEMA tendrá una guía reproducible que incluya despliegue, variables, migraciones, administrador inicial, pruebas posteriores, respaldos/restauración, errores frecuentes, rollback, cuotas y costos. La guía no afirmará que un servicio se encuentra activo si no se creó y verificó.

### 7. Requisitos no funcionales

- RNF01: Backend y frontend mantendrán compatibilidad con Node `>=22.13 <23`; la versión fijada actualmente es `22.14.0`.
- RNF02: Las pruebas de capacidad cubrirán al menos cinco usuarios simultáneos y registrarán duración, mezcla de operaciones, concurrencia efectiva, latencias, errores, CPU, memoria, solicitudes al worker y actividad PostgreSQL. No establecerán un límite artificial de usuarios.
- RNF03: El polling progresivo será configurable. Antes de operación real se aprobará un máximo de demora para trabajos y expiraciones a partir de mediciones; el cambio no podrá perder trabajos ni debilitar leases/idempotencia.
- RNF04: Los planes gratuitos se evaluarán como estrategia de prueba. En validación se aceptan suspensión, cold starts y errores temporales documentados; no se consideran condiciones aceptables para operación comercial definitiva.
- RNF05: RPO será como máximo 24 horas y RTO como máximo 4 horas; habrá respaldo diario automatizado fuera de la instancia principal y prueba aislada de recuperación. Si la oferta gratuita no lo permite, no se rebajarán estos objetivos sin aprobación.
- RNF06: El costo gratuito y las cuotas de API, worker, PostgreSQL, correo, almacenamiento, respaldos y logs se comprobarán con fuentes oficiales actuales y consumo medido. No crear servicios pagados ni ampliar presupuestos sin autorización explícita.
- RNF07: Se conservará compatibilidad con navegadores móviles, Safari/iPad y Electron Windows; QR por cámara requiere HTTPS y se conservará entrada manual.
- RNF08: El diseño de configuración no fijará un dominio irreemplazable; el backend permitirá evolucionar la validación de orígenes y enlaces públicos, y API/worker podrán escalar por separado sin introducir ahora tenants, subdominios o aislamiento de negocio.
- RNF09: Los adaptadores de correo y almacenamiento conservarán límites que permitan sustituir proveedor en el futuro; no se migrarán imágenes de Cloudinary a R2 en esta revisión.
- RNF10: Todo ensayo usará datos sintéticos y artefactos saneados. La aceptación distinguirá verificaciones locales, automatizadas y remotas; ninguna prueba se marca exitosa si no se ejecutó.
- RNF11: Toda UI que deba cambiar reutilizará estilos y patrones actuales de `frontend/unified`, sin rediseño ni dependencias visuales nuevas; presentará evidencia comparable a 1280, 768 y 390 px, teclado/foco, axe aplicable y aceptación visual humana.

### 8. Casos límite y manejo de errores

- CL01: Una ruta API desconocida responde como API/404 y nunca como HTML de la SPA.
- CL02: Un acceso directo al backend sin autenticación del proxy se rechaza; una cabecera `Origin`, `X-Forwarded-For` o de IP falsificada no concede confianza.
- CL03: Las tres cookies de sesión/CSRF sobreviven al proxy como cabeceras separadas en login, refresh y logout.
- CL04: Si no hay trabajos, el backoff crece hasta el máximo configurado; si llega trabajo durante la espera, se procesa dentro del límite aprobado y se resetea el intervalo.
- CL05: Si el worker cae con trabajo en `PROCESSING`, al vencer el lease otro ciclo recupera el trabajo sin duplicar efectos internos.
- CL06: Una respuesta incierta de Brevo se reintenta según política; nunca se registra el cuerpo, destinatario, token ni clave API. No se promete entrega externa exactly-once.
- CL07: Una copia diaria fallida o ausente no actualiza la marca de último respaldo exitoso; se genera una señal operativa antes de superar el RPO.
- CL08: Una restauración corrupta, incompleta o mayor a cuatro horas bloquea la aceptación del objetivo RTO.
- CL09: Un fallo de limpieza Cloudinary, reinicio del worker o referencia vigente no elimina la imagen en uso.
- CL10: Al superar cuota gratuita, límite de volumen o almacenamiento externo, el sistema informa el bloqueo y no asume una ampliación pagada.

### 9. Fuera de alcance

- Implementar multi-tenant, dominios/subdominios por negocio, validación de tenant, aislamiento de datos, suscripciones, facturación o superadministrador.
- Migrar imágenes de Cloudinary a R2. R2 solo podrá evaluarse como destino de respaldos PostgreSQL, sujeto al análisis técnico y aprobación correspondiente.
- Habilitar pagos reales con Stripe, nuevas funciones comerciales, rediseño visual o cambios de esquema no aprobados.
- Crear cuentas/recursos de proveedor, contratar servicios, aplicar migraciones remotas, hacer pruebas destructivas o publicar sin autorización específica.

### 10. Criterios de aceptación y finalización

- Cada RF/RNF tiene una verificación trazable y evidencia clasificada como local, automatizada o remota.
- Se ejecutan build y suites aplicables para backend y frontend con Node 22; las pruebas PostgreSQL usan un destino aislado.
- Proxy, rutas profundas, sesiones, CSRF, acceso directo, cookies múltiples, no-caché, carga multipart y descargas se comprueban con evidencia.
- Se ejecutan pruebas de regresión para CASH, caja, QR, registro, recuperación, reportes/exportaciones y Electron; las pruebas remotas usan QA sintético y autorización propia.
- El backoff configurable se verifica con cola vacía, nuevo job, reinicio, lease vencido, fallos de proveedor y expiración; se registran costo/actividad de BD y latencia observada.
- Se ejecuta al menos un respaldo automatizado diario fuera de la instancia principal y una restauración aislada que demuestre RPO ≤ 24 horas y RTO ≤ 4 horas. No se restaura sobre el entorno real como prueba.
- La viabilidad de cuotas y costos se documenta. Si un objetivo excede el nivel gratuito, se presentan alternativas; la operación comercial queda bloqueada hasta decisión explícita.
- Los cold starts de Railway Free solo cuentan como limitación aceptada en pruebas; la salida comercial requiere una alternativa de disponibilidad que no dependa de esa suspensión o aceptación comercial explícita del responsable.
- No se crea infraestructura ni se abre la operación real como resultado de aprobar esta spec.

### 11. Decisiones y viabilidad preliminar (fuentes consultadas el 2026-12-10)

| Área | Hecho documentado | Evaluación/pendiente |
| --- | --- | --- |
| Cloudflare Workers | Static Assets no cobra solicitudes de assets; Workers Free limita a 100.000 invocaciones diarias. | El proxy invoca el Worker por solicitud API; medir con cinco usuarios y definir bloqueo ante cuota. |
| Railway Free | 3 servicios por proyecto, 0,5 GB de volumen, 1 bucket de hasta 10 GB y USD 5/mes de uso; no incluye cron y los servicios duermen tras 5–10 minutos sin tráfico saliente. | La topología cabe en servicios. El polling mantiene worker/BD despiertos y puede consumir el crédito; medir. El API sleeping se tolera en pruebas, no como salida comercial definitiva. |
| Railway backups | Se pueden programar snapshots diarios (retención publicada: 6 días); no vienen activados por defecto en Free, cuestan por almacenamiento y solo restauran al mismo proyecto/entorno. Borrar el volumen borra sus snapshots. | Útiles como capa adicional, no bastan por sí solos para una copia independiente del proyecto. Confirmar disponibilidad exacta y precio en la cuenta antes de diseñar el runbook. |
| Railway Buckets | S3-compatible, cifrados en reposo, privados y accesibles por red pública; USD 0,015/GB-mes, operaciones y egress del bucket gratuitos. No ofrecen backup automático, versionado ni lifecycle. | No usarlos como única copia offsite sin una segunda protección; considerar ubicación/proyecto y riesgo de borrado. |
| Cloudflare R2 | Cuota Free publicada: 10 GB-mes, 1 M operaciones Class A, 10 M Class B y egress gratuito. Precio Standard publicado cambia a USD 0,0185/GB-mes para suscripciones nuevas desde 2027-01-01; cuotas incluidas según términos vigentes. | Candidato para `pg_dump` cifrado y respaldos únicamente, no para imágenes. Requiere evaluar herramienta, ejecución durable, retención, claves y consumo antes de seleccionarlo. |
| Cloudinary | Free ofrece 25 créditos en ventana móvil de 30 días compartidos por almacenamiento, transformaciones y ancho de banda. | Mantener integración y medir uso. No se aprueba upgrade automático. |
| Brevo | La API requiere remitente registrado y verificado. La ficha de precios consultada no confirma por sí sola el límite transaccional actual; revisión histórica registraba 300/día. | Confirmar cuota exacta, registro del remitente y entrega en QA antes de aceptar. |

La alternativa **técnica preliminar**, no seleccionada, para cumplir RPO/RTO es combinar snapshots de volumen con respaldos lógicos diarios cifrados hacia un almacenamiento de objetos independiente, ejecutados desde el worker existente cuando sea viable. La opción de Cloudflare R2 se evaluará exclusivamente para respaldos. Si la ejecución durable con backoff, `pg_dump`, cifrado, retención y restauración no cabe en Railway Free, se documentará Railway Hobby (mínimo USD 5/mes, con USD 5 de consumo incluido; el consumo superior puede elevar el total) y el costo de almacenamiento fuera de cuota antes de cualquier decisión. No se autoriza gasto.

Fuentes oficiales consultadas para esta evaluación:

- [Cloudflare SPA routing](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/), [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) y [headers/IP trust](https://developers.cloudflare.com/fundamentals/reference/http-headers/).
- [Railway Free plan](https://docs.railway.com/pricing/free-plan), [serverless/sleep](https://docs.railway.com/deployments/serverless), [Postgres backups](https://docs.railway.com/volumes/backups), [Postgres backup guide](https://railway.com/guides/postgres-backups-restores), [Storage Buckets](https://docs.railway.com/storage-buckets) y [Infrastructure as Code](https://docs.railway.com/infrastructure-as-code).
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Cloudinary plans](https://cloudinary.com/documentation/billing_and_plans), [Brevo transactional email](https://developers.brevo.com/docs/send-a-transactional-email) y [Brevo pricing](https://www.brevo.com/pricing/).

### 12. Decisiones pendientes para el plan y la aceptación

| ID | Decisión/medición | Puerta afectada |
| --- | --- | --- |
| P01 | Valores mínimo/máximo de polling, backoff y demora máxima aceptable para expiraciones/trabajos, basados en medición y reglas existentes. | RF17–RF19, RNF03 |
| P02 | Viabilidad de ejecutar limpieza Cloudinary y respaldos desde el worker; alternativa solo si no es segura o sostenible. | RF19, RF22–RF23 |
| P03 | Destino de respaldo independiente, cifrado, retención, costo y custodia/recuperación de claves. | RF22–RF23, RNF05–RNF06 |
| P04 | RPO 24 h y RTO 4 h medidos mediante restauración aislada. | RF23, RNF05 |
| P05 | Consumo de Railway Free con tres servicios, worker activo y almacenamiento; precio/plan requerido para continuidad comercial. | RNF03–RNF06 |
| P06 | Cuota transaccional Brevo, remitente verificado y comportamiento de entrega para dominio `workers.dev`. | RF02, RNF06 |
| P07 | Topología segura de ensayos y operación; identidad del proxy, confianza de IP, URL pública y rotación de secretos. | RF10–RF16 |
| P08 | Latencias/umbrales de respuesta aceptables para la carga mínima de cinco usuarios; la cifra no será un límite funcional. | RNF02 |
| P09 | Responsable/suplente, canal de incidentes, retención de respaldos y revisión de privacidad para datos reales. | RNF05, RF25 |

### 13. Continuación y control de cambios

Flujo obligatorio: **spec revisión 2 aprobada → plan técnico revisión 2 aprobado → tareas aprobadas/autorizadas → implementación → verificación/revisión independiente → aceptación de operación comercial**.

La revisión 1 se conserva en [spec-v1-2026-11-28.md](spec-v1-2026-11-28.md). Los actuales [plan.md](plan.md) y [task.md](task.md) pertenecen a la revisión 1 y no autorizan ni describen ejecución de esta revisión. Se conservarán como historial; no se ejecutarán para la topología nueva.

Aprobar esta revisión no aprueba el plan, tareas, contratos técnicos, costos, recursos, migraciones remotas ni publicación. No se ejecutan pruebas externas/destructivas antes de autorizar su destino. Los estados de requisitos distinguen propuesto, aprobado, implementado y verificado.

**Evidencia de redacción:** consultadas las fuentes oficiales de Cloudflare, Railway, Cloudinary y Brevo citadas arriba. No se crearon recursos, no se probaron proveedores reales, no se ejecutaron pruebas, no se aplicaron migraciones y no se modificó código.

---

## Revisión 1 — histórica, aprobada el 2026-11-28

El contenido que sigue conserva el contexto original de la revisión 1. La revisión 2 de arriba es el borrador vigente para aprobación; los requisitos históricos inferiores no deben interpretarse como decisiones actuales si contradicen la propuesta.

## 1. Objetivo

Publicar y verificar el sistema con un máximo inicial de **5 usuarios simultáneos**, usando datos sintéticos y planes gratuitos. Conservar la seguridad e integridad actuales y documentar las limitaciones reales antes de considerar una apertura pública.

No se prometen disponibilidad continua, recuperación garantizada ni capacidad para público ilimitado. La apertura comercial tendrá su propia aceptación.

## 2. Decisiones confirmadas

| ID | Decisión | Límite |
| --- | --- | --- |
| D01 | Frontend unificado en Vercel Hobby, para proyecto escolar/no comercial. | El responsable acepta el riesgo de suspensión. No usar Hobby para operación comercial; ver [decisiones](decisions.md). |
| D02 | Backend en Render Free. | Worker se ejecuta dentro del proceso web por decisión DP-03; verificar suspensión, recursos, conectividad e implementación antes del despliegue. |
| D03 | PostgreSQL en Supabase Free. | No sustituir autenticación existente por Supabase Auth ni exponer acceso directo desde frontend. |
| D04 | Brevo Free con correo personal del responsable como remitente. | Configuración y pruebas reales requieren tarea autorizada; comprobar cuotas, remitente y entrega. |
| D05 | Solo pagos CASH. | Tarjeta/Stripe no se habilitan; no borrar implementación histórica ni cambiar contratos por extensión. |
| D06 | Navegador y Electron Windows incluidos. | El funcionamiento local no acredita el funcionamiento contra servicios publicados. |
| D07 | Piloto de hasta 5 usuarios simultáneos con datos de prueba. | Sin ventas reales ni datos personales de clientes reales. |
| D08 | Incluir respaldos, restauración y procedimiento de incidentes. | RPO/RTO numéricos y responsables aún no acordados. |

## 3. Fuentes y precedencia

- [Flujo backend](../backend/docs/workflow/README.md), [arquitectura](../backend/docs/architecture.md) y [ADR](../backend/docs/adr/README.md).
- [Reglas de negocio](../backend/docs/business-rules.md), [permisos](../backend/docs/permissions.md) y [OpenAPI](../backend/docs/api/openapi.yaml), actualmente 0.14.0.
- [Estado backend](../backend/docs/README.md), [cierre de unificación](../frontend/docs/specs/frontend-unification/FRONTEND-UNIFICATION-STATUS.md) y [dashboard](../frontend/docs/specs/dashboard-admin/tasks.md).

Esta spec delimita publicación y aceptación, no reemplaza reglas ni contratos aceptados. Resolver contradicciones con el responsable; conservar evidencia histórica. Los límites de proveedores deberán verificarse en documentación oficial vigente y registrar fecha y fuente: no están comprobados por este documento.

## 4. Alcance funcional

Incluye autenticación y permisos, catálogo, personalización, carrito, pedidos CASH móviles/POS, QR, caja, cobro, cocina, tickets, registro por ticket, cuenta, favoritos, historial, administración vigente, dashboard y CSV.

Incluye completar correo verificado, recuperación de NIP y cambio obligatorio posterior a reset. Correo sigue siendo opcional para la cuenta según reglas actuales; recuperación por correo exige dirección verificada. Usar buzones QA controlados, no envíos a terceros.

Excluye Stripe/tarjeta, Cloudinary real, macOS, apertura comercial, funciones nuevas de auditoría/incidencias/alertas e histórico global. No obliga a reconstruir capacidades ya aceptadas ni a retirar aplicaciones legadas.

## 5. Requisitos verificables

| ID | Requisito | Evidencia de aceptación |
| --- | --- | --- |
| RF01 | Completar formulario de cambio obligatorio de NIP, hoy limitado a logout en `/cambiar-nip`. | Reset administrativo → login restringido → cambio válido → acceso permitido; permisos, errores y revocación según contrato. |
| RF02 | Completar UI y transporte de correo/verificación/recuperación con infraestructura existente. | Entrega real en buzón QA; token de un uso y 30 minutos, vencimiento, reutilización rechazada y ausencia de enumeración de cuentas. |
| RF03 | Validar administración reciente. | Pedidos, consulta/corrección de clientes, reset de NIP e historial de cajas contra API publicada; revisión de seguridad y aceptación humana. |
| RF04 | Validar flujo CASH completo. | Pedido móvil → QR → consulta en caja → cobro → preparación → LISTO → ticket; escanear no cobra, reintentos no duplican pago/venta. |
| RF05 | Validar operación POS/caja. | Caja propia abierta obligatoria, asociación de cliente, cobro, cierre, diferencias, conflictos y cierre excepcional autorizado. |
| RF06 | Mantener tarjeta fuera del piloto. | UI no inicia checkout ni crea pedidos con tarjeta; servidor no permite iniciar Stripe runtime. Si falta un control backend, definir y aprobar su contrato antes de implementarlo. |
| RF07 | Validar QR e impresión con dispositivos objetivo. | Cámara física en contexto seguro y alternativa manual; impresión de ticket, expiración y reimpresión sin nuevo cobro. |
| RF08 | Validar Electron Windows publicado. | Portable/instalador según alcance acordado, origen HTTPS, login, POS, caja, cobro, ticket e impresión; aislamiento y bloqueo de área cliente intactos. |
| RF09 | Mantener funciones ya aceptadas. | Regresión de catálogo, registro QR, cuenta/favoritos/historial, dashboard y cinco descargas CSV. |

### 5.1 Continuidad visual obligatoria

- VIS01: todas las pantallas, formularios, diálogos y estados nuevos o modificados deben seguir los estilos ya utilizados en `frontend/unified/`, respetando la identidad vigente de cliente y terminal por separado. Reutilizar componentes, tokens, tipografías disponibles, paleta, espaciados, controles, overlays y patrones responsive del área correspondiente.
- VIS02: usar como referencia el sistema actual y sus decisiones visuales aceptadas, no una plantilla genérica ni la lógica insegura de las aplicaciones legadas. No introducir rediseños, bibliotecas UI, fuentes externas o cambios globales de CSS por extensión de esta entrega. Una desviación necesaria requiere propuesta y aprobación explícita antes del cambio afectado.
- VIS03: cada tarea UI presenta evidencia comparable a 1280, 768 y 390 px, con altura, estado y datos sintéticos identificados, junto con pruebas de teclado/foco y axe aplicables. La aceptación visual humana es independiente del resultado técnico; no se infiere por compilar ni por reutilizar CSS.

### 5.2 Infraestructura y sesiones

| ID | Requisito | Evidencia de aceptación |
| --- | --- | --- |
| INF01 | Separar desarrollo, ensayo y piloto mediante destinos, secretos y datos identificables. | Inventario saneado; ninguna prueba destructiva apunta a datos del proyecto ni a un destino compartido. Si las cuotas impiden separación, acordar alternativa antes de publicar. |
| INF02 | Servir frontend/API por HTTPS y resolver rutas profundas del SPA. | Recarga directa de rutas `/cliente/**` y `/terminal/**`, certificados y URL de API correctos. |
| INF03 | Aprobar topología de dominios compatible con cookies. | CORS con orígenes exactos, cookies, CSRF, refresh, logout y cambio de actor probados en navegador y Electron. Se recomienda `app`/`api` bajo una raíz propia; dominio aún pendiente. No desactivar seguridad para usar dominios gratuitos. |
| INF04 | Conectar Render con Supabase de forma segura y compatible con Prisma. | Validación de TLS, conectividad, pool, límites, transacciones/locks y ruta de migraciones; registrar versiones reales. Credenciales PostgreSQL solo en backend/operación. |
| INF05 | Ejecutar jobs/outbox, correo, expiración y limpieza de forma durable. | Ensayo de reintento, reinicio y exclusión de efectos duplicados. Verificar si Render Free permite la ejecución necesaria: no asumir worker gratuito permanente ni añadir cron externo o combinar procesos sin aprobación. |
| INF06 | Auditar viabilidad de los planes gratuitos. | Matriz de cuotas, suspensión/inactividad, arranque en frío, almacenamiento, conexiones, correo, backups, logs y condiciones de uso con fuentes oficiales y fecha. Un límite incompatible bloquea la parte afectada; no autoriza contratar un plan. |

### 5.3 Seguridad, integridad y capacidad

- SEG01: conservar Argon2id, cookies seguras, sesiones persistentes, CSRF, revocación y permisos por rol/propiedad. Probar 401/403 y accesos directos, no solo navegación.
- SEG02: secretos fuera del repositorio, bundle, URL, logs y capturas; no registrar NIP, contraseñas ni tokens. No versionar `.env` ni usar valores secretos por defecto.
- SEG03: conservar centavos enteros, IDs exactos, snapshots, transacciones e idempotencia. Reinicios y suspensión no deben producir confirmaciones falsas ni duplicar ventas.
- SEG04: comprobar límites contra abuso en login, registro, recuperación y creación de órdenes. Revisar dependencias y resolver o aceptar explícitamente hallazgos antes de publicar; no desactivar controles para superar verificaciones.
- CAP01: ejecutar carga representativa con 5 sesiones activas, distribuidas entre cliente, caja, cocina y administración; documentar duración, dataset, concurrencia efectiva, latencias y errores. Acordar umbrales antes de ejecutar, sin convertir este documento en SLA.
- CAP02: medir arranque en frío y recuperación tras suspensión; mostrar fallo/espera sin inventar éxito. Usar el reintento explícito e idempotente existente, no reintentos automáticos de cobro.
- CAP03: cinco usuarios es el límite de aceptación de capacidad, no una garantía de limitar visitantes. Definir acceso controlado al piloto sin alterar silenciosamente el alta por QR; la apertura pública exige revisión adicional de carga, abuso y costes.

## 6. Datos, migraciones y recuperación

- DB01: inventariar migraciones aplicadas por entorno y resolver discrepancias entre índices backend y evidencias frontend. La existencia del archivo no acredita aplicación.
- DB02: probar migración desde cero y actualización compatible sobre bases desechables. Aplicar al piloto únicamente con autorización, respaldo y destino comprobado. Sin reset de bases compartidas ni reescritura de migraciones aplicadas.
- DB03: cargar catálogo/cuentas sintéticos autorizados. Contraseñas iniciales por canal seguro, sin credenciales demo públicas ni cambios de cuentas existentes por iniciativa del asistente.
- REC01: definir respaldo externo protegido, frecuencia, retención, acceso y eliminación. No asumir que Supabase Free proporciona recuperación suficiente; verificar la oferta vigente.
- REC02: restaurar un respaldo en un destino aislado y comprobar esquema, cuentas QA y consistencia de órdenes/pagos/ventas/cajas. Registrar duración y datos recuperados; no restaurar encima del piloto como prueba.
- REC03: documentar recuperación de claves necesarias para datos cifrados, sin guardarlas junto al respaldo ni publicarlas. Rotación y conservación requieren procedimiento aprobado.
- REC04: acordar objetivos tras revisar viabilidad y coste. **RPO** es la pérdida máxima tolerable de datos; **RTO**, el tiempo objetivo para recuperar servicio. No se aprueban aquí los valores previos de 1 hora/4 horas ni se garantiza recuperación por usar planes gratuitos.

## 7. Operación y entrega

- OPS01: logs saneados, identificación de errores, revisión de salud HTTP, BD y worker; distinguir health HTTP de preparación real. Nuevos endpoints necesitan contrato aprobado.
- OPS02: nombrar responsable principal y suplente, canal de aviso, ventana del piloto y procedimiento para fallo de API/BD/correo, cuota agotada y cobro incierto.
- OPS03: registrar versión de frontend/backend/Electron, configuración no secreta, migraciones y comandos reproducibles. No instalar herramientas ni modificar infraestructura por extensión de esta spec.
- OPS04: ensayar despliegue y recuperación con versiones compatibles. Revertir aplicación no revierte automáticamente esquema ni datos; definir cuándo detener escrituras y cómo conciliar operaciones pendientes.
- OPS05: documentar pausas/limitaciones al equipo de prueba y cómo cerrar el piloto sin dejar recursos o accesos QA expuestos.

## 8. Matriz de verificación

| Puerta | Comprobación | Requisitos cubiertos |
| --- | --- | --- |
| V01 | Backend: formato, tipos, lint, pruebas unitarias, build, OpenAPI y Prisma; integración PostgreSQL aislada y verificación BD aplicable. `npm test` no sustituye integración. | RF01–06, SEG01–04, DB01–02 |
| V02 | Frontend: lint, tipos, unitarias/componentes, E2E y build; teclado, axe, capturas comparables y aceptación visual con los estilos actuales. | RF01–09, SEG01–02, VIS01–03 |
| V03 | Pruebas reales en ensayo, sin mocks: flujos CASH, correo Brevo, sesiones entre servicios, QR e impresión y Electron Windows. | RF01–09, INF01–05 |
| V04 | Auditoría de proveedores gratuitos y carga con 5 usuarios, incluido arranque en frío y fallo recuperable. | INF06, CAP01–03 |
| V05 | Migración, respaldo, restauración y ensayo de despliegue/recuperación. | DB01–03, REC01–04, OPS01–05 |
| V06 | Revisión independiente y aceptación humana de resultados, límites y decisiones pendientes. | Todos los aplicables |

Cada evidencia identifica requisito, versión, fecha, entorno, dataset sintético, ejecutor, resultado, revisión y ubicación de artefactos saneados. Separar aprobado, implementado y verificado; omitidos/bloqueados no son aprobados. No ejecutar esta matriz como parte de la mera redacción documental.

## 9. Criterios de salida

### 9.1 Publicación piloto

- Requisitos aplicables satisfechos y evidencia revisada; sin bloqueantes de seguridad o integridad sin resolver.
- Infraestructura gratuita viable, incluido worker y correo, sin servicios pagos asumidos.
- Cinco usuarios simultáneos verificados; solo datos de prueba y acceso controlado acordado.
- HTTPS/sesiones, Electron Windows, migraciones y restauración comprobados.
- Dominio/topología, responsables, respaldos y objetivos de recuperación resueltos o limitaciones aceptadas explícitamente para el piloto.
- Aceptación humana explícita de versión y riesgos antes de abrir el piloto a usuarios. El despliegue de ensayo y sus migraciones requieren autorización previa propia y acceso restringido; permiten reunir evidencia remota, no equivalen a la apertura del piloto. Aprobar esta spec no equivale a autorizar ninguno de esos despliegues.

### 9.2 Apertura pública o ventas reales

Requiere tarea y autorización nuevas: revisar demanda, capacidad, costes, protección contra abuso, privacidad, continuidad, soporte y recuperación. El piloto aprobado no habilita esta fase automáticamente ni convierte datos de prueba en ventas reales.

## 10. Decisiones todavía pendientes

| ID | Decisión | Puerta afectada |
| --- | --- | --- |
| P01 | Dominio y topología final; alternativa viable si no se adquiere dominio. | INF02–03 |
| P02 | Mecanismo de ejecución durable del worker compatible con coste cero. | INF05–06, RF02 |
| P03 | Remitente/dominio de Brevo, verificación y configuración de entrega. | RF02, INF06 |
| P04 | Separación de destinos y acceso controlado al piloto dentro de cuotas gratuitas. | INF01, CAP03 |
| P05 | RPO/RTO, frecuencia/retención de respaldos y recuperación de claves. | REC01–04 |
| P06 | Responsables principal/suplente y canal de incidentes. | OPS02 |
| P07 | Navegadores, dispositivos/impresora Windows y umbrales de carga. | RF07–08, CAP01 |

## 11. Continuación

Proceso obligatorio: **spec revisada y aprobada → plan revisado y aprobado → tareas acotadas y autorizadas → implementación → verificación/revisión → aceptación → apertura del piloto**.

El [plan](plan.md) está aprobado, pero no es evidencia de ejecución. El backlog se redacta en [task.md](task.md), nombre solicitado por el responsable, con requisito fuente, contrato cuando proceda, archivos previstos, pruebas, dependencias, ejecutor, revisor y autorización. Su redacción no inicia ni aprueba automáticamente las tareas.

Las decisiones P01–P07 pueden resolverse progresivamente: bloquean únicamente las fases dependientes. Un contrato nuevo o un cambio de arquitectura/seguridad exige aceptación explícita antes de implementar la parte afectada. Registrar propuestas y aprobaciones sin convertir silencio en aceptación. Una tarea a la vez salvo autorización expresa de paralelismo; la revisión independiente no implica delegación automática a agentes.

Orden propuesto: viabilidad gratuita/dominios/worker → contratos y flujos faltantes → preparación y migración de ensayo → integración remota → restauración y capacidad → aceptación y apertura piloto. No realizar pruebas remotas antes de autorizar y preparar su destino.

Estado de evidencia de esta entrega: documento redactado; no se verificaron proveedores, no se ejecutaron pruebas funcionales, no se crearon servicios y no se aplicaron migraciones.
