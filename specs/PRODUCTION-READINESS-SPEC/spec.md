# SPEC-PROD-001 — Preparación para publicación piloto

- Fecha: 2026-11-28.
- Estado: spec y plan aprobados por el responsable en conversación; actualización de continuidad visual y redacción de `task.md` solicitadas posteriormente. El backlog requiere aprobación propia antes de ejecutarse.
- Destino: primera publicación remota con datos de prueba; no certifica producción comercial.
- Autorización actual: organizar esta spec y redactar [plan.md](plan.md) bajo SDD spec-first. No autoriza implementar, contratar, configurar proveedores, migrar bases ni desplegar.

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
