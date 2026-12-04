# PLAN-PROD-001 — Preparación para publicación piloto

- Fecha: 2026-11-28.
- Estado: aprobado por el responsable en conversación; actualización solicitada para continuidad visual y backlog `task.md`. La ejecución sigue pendiente de autorización de tareas.
- Fuente normativa: [SPEC-PROD-001](spec.md).
- Alcance autorizado en esta entrega: documentación; ninguna fase ejecutada por redactar este plan.
- Modelo de trabajo: SDD spec-first, sin despliegue ni implementación implícitos.

## 1. Resultado esperado

Una versión identificada y aceptada del sistema, publicada para un piloto controlado con datos sintéticos, máximo 5 usuarios simultáneos y solo CASH: frontend Vercel Free, backend Render Free, PostgreSQL Supabase Free, correo Brevo Free y Electron Windows.

El resultado depende de demostrar viabilidad gratuita, seguridad de sesiones entre servicios y ejecución durable del worker. Si no es viable, presentar alternativas y obtener una decisión; no contratar servicios, reducir requisitos ni cambiar arquitectura silenciosamente.

## 2. Puertas SDD

| Puerta | Condición para avanzar | Autorización que no concede |
| --- | --- | --- |
| G0 | Responsable revisa y aprueba `spec.md`, incluidas exclusiones y decisiones pendientes. | No inicia runtime ni recursos externos. |
| G1 | Responsable revisa y aprueba este plan. | No aprueba contratos todavía inexistentes ni todo el despliegue. |
| G2 | Redactar y aprobar [task.md](task.md): tareas acotadas, orden, ejecutor/revisor, aceptación y verificaciones. | No inicia tareas fuera de la selección o secuencia autorizada. |
| G3 | Antes de cada cambio: decisiones dependientes resueltas y contratos/ADR aplicables aceptados. | No permite autoaprobar un contrato por revisarlo técnicamente. |
| G4 | Autorizar destinos, operaciones externas, migraciones y datos QA antes de ejecutarlos. | No permite pruebas destructivas sobre destinos compartidos. |
| G5 | Evidencia completa, revisión independiente y aceptación humana de versión/riesgos. | No autoriza ventas reales ni apertura pública ilimitada. |

Confirmar responsables nominales antes de ejecutar. No asignar personas o subagentes por inferencia. Cambios significativos de alcance vuelven a la spec/plan; defectos detectados durante aceptación originan correcciones acotadas, no cambios ocultos en una tarea de pruebas.

## 3. Base técnica y zonas de cambio previstas

Rutas relativas a la raíz del repositorio; son candidatas de alcance, no autorización para editar todos los archivos.

| Área | Base existente / posibles archivos | Criterio |
| --- | --- | --- |
| Contratos | `backend/docs/api/openapi.yaml`, reglas, permisos y ADR pertinentes. | Reutilizar endpoints existentes; aprobar adiciones/cambios antes del runtime. |
| NIP y cuenta | `frontend/unified/src/app/router.tsx`, `src/features/clientes/account/`, `src/shared/auth/`; módulos backend auth/accounts. | Completar UI con sesión única; no crear otro gestor de refresh. |
| Correo y worker | `backend/src/worker/mail.transport.ts`, `main.ts`, `worker.service.ts`, `worker.repository.ts`, `payload-cipher.ts`. | Reutilizar jobs/outbox y transporte existente; elegir SMTP/API tras verificar restricciones reales. |
| Despliegue | `backend/package.json`, `frontend/unified/package.json`, configuración HTTP/BD y configuración futura mínima del proveedor. | No existen archivos Render/Vercel identificados en la exploración inicial; definirlos solo si son necesarios. |
| Windows | `frontend/unified/electron/`, configuración `dist:win`. | Preservar URL HTTPS, navegación restringida, sandbox y ausencia de secretos en artefactos. |
| Evidencia | Esta carpeta y suites de pruebas backend/frontend existentes. | No duplicar documentación funcional ni versionar datos privados, tokens, respaldos o credenciales. |

## 4. Fases propuestas

### F0 — Viabilidad gratuita y decisiones de arquitectura

**Cubre:** INF01–06, CAP03, P01–P04 y selección inicial de P07.

- Consultar documentación oficial vigente de Vercel, Render, Supabase y Brevo; registrar URL, fecha, límites relevantes y condiciones del plan.
- Verificar versiones Node admitidas frente al requisito actual `>=22.13 <23`; si hay incompatibilidad o necesidad de actualización por soporte/seguridad, proponer tarea y decisión propias, sin actualizar dependencias por extensión.
- Resolver hosting del worker, suspensión/reinicio y posibilidad de transporte Brevo desde Render. No asumir disponibilidad de worker gratuito, SMTP o tareas programadas.
- Definir topología HTTPS/cookies, dominio, CORS, rutas SPA y política de URLs de preview; no permitir orígenes arbitrarios.
- Definir conexión Prisma/Supabase: TLS, pool, conectividad, transacciones/locks y conexión de migraciones.
- Proponer separación desarrollo/ensayo/piloto y acceso controlado compatible con las cuotas.

**Salida prevista:** informe de viabilidad y registro de decisiones en esta carpeta, con P01–P04 resueltas o bloqueos explícitos. ADR/contrato propuesto cuando cambie una decisión existente.

**Puerta:** aceptación de topología y solución gratuita. Una incompatibilidad mantiene bloqueada su fase dependiente; no da permiso para contratar ni usar pings artificiales para eludir suspensión.

### F1 — Diseño de flujos faltantes y matriz de escenarios

**Cubre:** RF01–02, RF06, SEG01–04. Depende de G0–G3 y de las decisiones F0 pertinentes.

- Inspeccionar contratos y estado real de cambio de NIP, alta/cambio/verificación de correo y recuperación, incluidos expiración, uso único, revocación y códigos de error.
- Diseñar rutas/pantallas y estados accesibles; limpiar tokens del fragmento de URL según contrato, sin persistencia ni difusión.
- Aplicar VIS01–03: inventariar componentes/CSS actuales del área cliente o terminal, reutilizarlos y documentar capturas de referencia. Mantener colores, tipografías, controles, espaciados, overlays y comportamiento responsive vigentes; no rediseñar ni copiar lógica demo del legado. Aprobar previamente cualquier desviación necesaria.
- Definir transporte Brevo sobre la infraestructura existente, comportamiento ante cuota/rechazo y reintentos durables.
- Confirmar bloqueo de Stripe tanto en UI como servidor; identificar si basta la configuración o hace falta un control contractual.
- Vincular cada escenario con pruebas backend, frontend e integración real futura.

**Salida prevista:** diseño acotado y matriz requisito → contrato → cambio → prueba. Solo actualizar OpenAPI si existe brecha; no inventar endpoints para completar el plan.

**Puerta:** contratos y decisiones de seguridad aceptados antes de sus implementaciones.

### F2 — Implementación local por unidades verificables

**Cubre:** RF01–02, RF06, SEG01–04 y soporte de INF05 aprobado.

Orden previsto para descomponer en tareas, no una tarea masiva:

1. Cambio obligatorio de NIP y flujo de sesión restringida.
2. Cuenta/correo verificado y pantallas de verificación.
3. Solicitud/confirmación de recuperación de NIP.
4. Integración Brevo y ejecución del worker según decisión aprobada.
5. Controles CASH-only y ajustes mínimos de configuración necesarios.

Reutilizar backend existente donde ya cumpla; no reimplementar por defecto. Cada unidad incluye validaciones, permisos, pruebas negativas, fallos y documentación. Proveedores simulados en pruebas locales; envío real únicamente con autorización posterior y buzones QA.

**Puerta:** verificación local aplicable y revisión independiente sin bloqueantes. Registrar qué sigue pendiente de ensayo remoto, sin declarar la capacidad aceptada solo con mocks.

### F3 — Preparación y despliegue de ensayo restringido

**Cubre:** INF01–06, DB01–03, OPS01/03/04 y SEG02. Depende de F0, de F2 aplicable y de G4.

- Inventariar migraciones por destino y reconciliar las discrepancias documentales existentes.
- Probar migración limpia y actualización en bases desechables antes de tocar el ensayo remoto.
- Preparar manifiesto de versión, inventario de configuración sin valores secretos, comandos de build/inicio y procedimiento de migración.
- Backend: revisar `npm ci`, `npm run build`, `npm start`; worker: `npm run worker:start` sujeto a topología aprobada. Frontend: raíz `frontend/unified`, build y salida Vite verificadas. Son comandos candidatos, no instrucciones de ejecutar aquí.
- No usar `db:prepare`, `db:migrate` (`migrate dev`) o seed demo directamente como procedimiento de producción. Definir migración de despliegue y carga QA separadas, con revisión y autorización propias.
- Configurar recursos/secrets en las consolas autorizadas, con cuentas del responsable. No leer ni imprimir secretos para documentarlos.
- Desplegar ensayo restringido, aplicar migraciones autorizadas, cargar dataset sintético y ejecutar pruebas de humo de HTTP, BD y worker.

**Puerta:** ensayo preparado y comprobado. Aún no se abre el piloto; un build local no acredita servicio remoto activo.

### F4 — Aceptación real de funciones y seguridad

**Cubre:** RF01–09, SEG01–04, INF02–05 y P07. Depende de F3.

- Verificar en navegador publicado login, CSRF, refresh, logout, sustitución de actor y acceso negativo por rol/propiedad.
- Probar correo en Brevo con remitente verificado y buzón QA: entrega, enlace, expiración, reutilización, recuperación y cambio obligatorio de NIP. Distinguir entrega del proveedor de recepción comprobada.
- Conciliar flujo CASH móvil/POS, caja, QR, cocina y ticket contra API/BD de ensayo, sin mocks y sin duplicar ventas ante fallos/reintentos.
- Validar administración reciente y regresión de catálogo/cuenta/favoritos/historial/dashboard/CSV.
- Probar cámara física, alternativa manual e impresión en los dispositivos acordados.
- Empaquetar portable y NSIS Windows, verificar que no contienen secretos y probar contra HTTPS real. No debilitar Electron para permitir cámara o navegación; resolver diferencias de permisos mediante decisión acotada si aparecen.
- Registrar teclado/axe y capturas comparables a 1280/768/390 de pantallas nuevas o modificadas, con aceptación visual humana de continuidad con los estilos actuales (VIS01–03), sin reabrir el diseño aceptado del resto.

**Puerta:** revisión independiente y aceptación funcional real por capacidad. Fallos/omisiones quedan identificados; no heredarlos como aprobados desde cierres locales anteriores.

### F5 — Capacidad, recuperación y operación

**Cubre:** CAP01–03, REC01–04, OPS01–05 y P05–P07. Depende de F3; cerrar antes de F6.

- Acordar duración, mezcla de operaciones y umbrales de la carga antes de medir; ejecutar 5 sesiones activas y registrar errores/latencias/concurrencia efectiva.
- Ensayar arranque en frío, reinicio del worker, dependencia indisponible y cuota/rechazo de correo en entorno permitido; sin caos contra servicios compartidos no autorizado.
- Elegir frecuencia/retención y almacenamiento de backups, recuperar claves mediante procedimiento seguro y restaurar en destino aislado.
- Medir pérdida recuperable y tiempo de recuperación; proponer RPO/RTO alcanzables. Si no se garantizan, registrar limitaciones explícitamente aceptadas para datos de prueba.
- Nombrar principal/suplente, canal de incidentes y ventana de soporte; preparar procedimientos de diagnóstico, pausa de escrituras, cobro incierto y conciliación.
- Ensayar recuperación de versión compatible con el esquema. No plantear rollback SQL automático como equivalente a revertir código.

**Puerta:** restauración comprobada, capacidad aceptada y operación asignada. No declarar alta disponibilidad ni respaldo garantizado por ser gratuito.

### F6 — Aceptación y apertura del piloto

**Cubre:** criterios de salida de spec §9.1. Depende de F4 y F5 completas.

- Consolidar matriz de requisitos y evidencia de una versión identificada; revisar cambios desde la última validación.
- Confirmar que destinos y datos del piloto coinciden con lo aceptado. Si difieren del ensayo, autorizar su preparación y repetir migraciones/checks de humo y pruebas críticas aplicables; no trasladar aceptación automáticamente entre entornos.
- Aprobar explícitamente pendientes permitidos y riesgos de planes gratuitos, sin omitir bloqueantes de seguridad/integridad.
- Obtener autorización humana de apertura y habilitar únicamente el grupo de prueba acordado.
- Supervisar la ventana inicial y registrar resultado o activar procedimiento de recuperación.

**Salida prevista:** acta de aceptación del piloto y versión publicada, no certificación comercial. La apertura pública/ventas reales queda fuera del plan.

## 5. Dependencias

```text
G0 spec → G1 plan → G2 tasks/autorización
F0 viabilidad/decisiones → F1 contratos → F2 implementación local
F0 + F2 aplicable + G4 → F3 ensayo remoto
F3 → F4 aceptación funcional real
F3 → F5 capacidad/restauración/operación
F4 + F5 + aceptación humana → F6 apertura piloto
```

El grafo expresa dependencias, no autoriza paralelismo. Las propuestas operativas de F5 pueden prepararse antes, pero sus ensayos requieren destinos autorizados.

## 6. Verificación por tipo de tarea

Desde cada paquete, usando Node compatible y dependencias instaladas en entorno autorizado:

| Cambio | Verificación prevista |
| --- | --- |
| Documentación | Revisión del contenido y enlaces, diff/archivos nuevos y `git diff --check`; formato aplicable. |
| Backend | `npm run format:check`, `typecheck`, `lint`, `test`, `build`; para HTTP `api:validate`; para persistencia/auth `db:validate`, `test:integration` y `db:verify` con el runner y destino aislado aprobados. |
| Frontend | `npm run lint`, `typecheck`, `test`, `test:e2e`, `build`. Confirmar que hay pruebas ejecutadas: los scripts E2E permiten cero pruebas. |
| Real remota | Suites autorizadas mediante `npm run test:e2e:live` cuando sean compatibles con el destino/dataset; inspeccionar su setup antes de ejecutar, no redirigir fixtures locales a Supabase sin revisión. Añadir suites acotadas si falta cobertura. |
| Electron | `npm run dist:win`, inspección de artefactos y operación Windows contra el destino HTTPS acordado. |
| Dependencias | Auditoría de seguridad y lockfile, sin `audit fix --force` ni cambios ajenos. |
| Operación | Registro de carga, migraciones, respaldo/restauración y ensayo de recuperación con destinos comprobados. |

Las suites exactas y comandos adicionales se concretarán en cada tarea. No aplicar herramientas de test que requieran CREATEDB, limpieza o recreación sobre Supabase compartido por asumir equivalencia con PostgreSQL local.

## 7. Entregables y trazabilidad

- Base aprobada: `spec.md` y `plan.md`, sin ejecución implícita.
- Backlog solicitado: [task.md](task.md), con tareas suficientemente pequeñas y trazabilidad completa; pendiente de aprobación y selección/secuencia autorizada.
- Durante ejecución autorizada: registro de decisiones con estado/fecha/aceptación; informe de viabilidad, matriz de validación, runbook y acta de apertura en esta carpeta según tareas.
- Cada tarea vinculará requisitos de spec → archivos/contrato → prueba → evidencia → revisión. Anotar resultados ejecutados, omitidos y bloqueados sin inventar métricas o aprobaciones.
- No versionar respaldos, correos completos con tokens, secretos ni exportaciones privadas; artefactos externos saneados con ubicación y acceso controlado.
- Commits, push, merge y despliegues requieren encargo explícito; este plan no los autoriza.

## 8. Riesgos que pueden bloquear el plan

| Riesgo | Respuesta prevista |
| --- | --- |
| Worker/SMTP no disponibles en el plan gratuito. | Resolver F0 con evidencia y alternativa aprobada; no relegar correo/expiraciones para después de publicar. |
| Cookies entre dominios de proveedores bloqueadas. | Probar topología acordada y solicitar decisión; no desactivar CSRF, usar CORS abierto ni restaurar Bearer legado. |
| Runtime soportado por proveedor no coincide con el proyecto. | Tarea explícita de compatibilidad/actualización con pruebas, sin fijar una versión obsoleta por comodidad. |
| Cuotas impiden separación o restauración. | Acordar destino aislado/estrategia segura antes de operación; no probar destructivamente sobre el piloto. |
| Latencia/suspensión afectan cobros y UX. | Medir, conservar idempotencia y estados inciertos; limitar o posponer piloto si no cumple. |
| Presupuesto cero incompatible con un requisito obligatorio. | Registrar bloqueo y pedir cambio explícito de alcance/presupuesto; no prometer viabilidad aún no demostrada. |

## 9. Estado de esta entrega

Spec y plan aprobados; continuidad visual incorporada por solicitud del responsable y backlog `task.md` redactado para revisión. Ninguna fase iniciada. No se consultaron cuotas actuales de proveedores ni se configuraron servicios. No se ejecutaron pruebas funcionales, migraciones, envíos de correo, empaquetados ni despliegues. Siguiente puerta: aprobación del backlog y autorización de la tarea o secuencia seleccionada.
