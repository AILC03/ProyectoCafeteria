# PROD-01 — Viabilidad de proveedores gratuitos y runtime

- Fecha de consulta: 2026-11-28.
- Tarea: PROD-01 de [task.md](task.md); requisitos INF05–06, CAP02 y plan F0.
- Alcance ejecutado: investigación documental de fuentes oficiales y revisión de los manifiestos del repositorio. Sin crear servicios, cuentas, claves, migraciones ni cambios de dependencias.
- Dictamen: **viable solo con condiciones y decisiones pendientes**. No se puede afirmar todavía que Vercel + Render + Supabase + Brevo gratuitos cumplan el alcance aprobado.

## 1. Resumen ejecutivo

| Proveedor | Función prevista | Dictamen | Motivo principal |
| --- | --- | --- | --- |
| Vercel Hobby | Frontend | **Bloqueado por condiciones de uso** | Hobby se limita a uso personal o no comercial; el piloto de una cafetería no encaja sin decisión. |
| Render Free | API | **Condicionado** | 0.1 CPU/512 MB, suspensión por inactividad y umbral de tráfico saliente; SMTP bloqueado. |
| Render Free | Worker | **No disponible** | No existe instancia gratuita de background worker, cron job ni private service. |
| Supabase Free | PostgreSQL | **Condicionado** | 500 MB, pausa por 7 días de inactividad y **sin respaldos automáticos**; requiere volcado externo. |
| Brevo Free | Correo | **Viable con condiciones** | 300 correos/día; debe usarse API HTTPS porque Render bloquea SMTP. |

### Bloqueos que requieren decisión antes de PROD-02

1. **Vercel Hobby no es compatible con uso comercial.** Sus términos exigen uso personal o no comercial. Opciones: aceptar Vercel Pro (coste), cambiar de proveedor de frontend o demostrar que el piloto es estrictamente no comercial. No se debe presentar como resuelto.
2. **No hay worker gratuito en Render.** El proceso de correo, expiraciones y limpieza no puede ejecutarse como servicio separado sin coste. Opciones: integrarlo en el proceso web (cambio de arquitectura y de comportamiento ante suspensión), pagar un worker o usar un disparador externo autorizado. Ninguna está aprobada.
3. **Supabase Free no ofrece respaldos automáticos.** Solo recomienda `supabase db dump` y custodia externa. Sin almacenamiento y procedimiento de restauración, REC01–04 no se cumplen.

Además, la separación ensayo + piloto es ajustada: Render comparte 750 horas gratuitas entre servicios web y Supabase Free permite dos proyectos. Mantener dos entornos siempre activos no cabe con garantías.

## 2. Fuentes consultadas

| Fuente | URL | Uso |
| --- | --- | --- |
| Render — Deploy for Free | https://render.com/docs/free | Límites de instancias gratuitas, suspensión, puertos SMTP |
| Render — Compute Plans | https://render.com/docs/compute-plans | CPU/RAM y ausencia de plan gratuito para worker/cron |
| Render — Background Workers | https://render.com/docs/background-workers | Tipo de servicio continuo sin tráfico entrante |
| Render — Node.js Version | https://render.com/docs/node-version | Selección de versión y default actual |
| Vercel — Hobby Plan | https://vercel.com/docs/plans/hobby | Cuotas incluidas y funciones Hobby |
| Vercel — Terms of Service | https://vercel.com/legal/terms | Restricción de uso personal/no comercial y contenido |
| Vercel — Supported Node.js versions | https://vercel.com/docs/functions/runtimes/node-js/node-js-versions | Disponibilidad de Node 22.x |
| Vercel — Limits / Fair Use | https://vercel.com/docs/limits · https://vercel.com/docs/limits/fair-use-guidelines | Límites generales y uso razonable |
| Supabase — Billing | https://supabase.com/docs/guides/platform/billing-on-supabase | Cuotas Free: 500 MB, 5 GB egress, 2 proyectos |
| Supabase — Compute and Disk | https://supabase.com/docs/guides/platform/compute-and-disk | Nano Free, conexiones, IOPS |
| Supabase — Project Pausing | https://supabase.com/docs/guides/platform/project-pausing | Pausa tras 7 días de baja actividad |
| Supabase — Backups | https://supabase.com/docs/guides/platform/backups | Respaldos automáticos solo en planes pagos |
| Supabase — Pooling | https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits | Pooler IPv4, límites y tamaños |
| Supabase — Prisma | https://supabase.com/docs/guides/database/prisma | Session pooler para servidor y migraciones |
| Brevo — Transactional Email | https://www.brevo.com/products/transactional-email/ | Free 300/día, API, idempotencia, SPF/DKIM/DMARC |
| Brevo — Pricing | https://www.brevo.com/pricing/ | Plan Free y planes superiores |

Las cifras son las publicadas en esas páginas en la fecha indicada. Los proveedores pueden cambiarlas; deben revalidarse antes de contratar o desplegar.

## 3. Vercel

### Límites confirmados

- Plan Hobby gratuito; 100 GB de transferencia de datos, 1 000 000 de solicitudes CDN y 100 despliegues/día.
- 45 minutos de build por despliegue; 1000 variables de entorno por entorno y 64 KB totales.
- Logs de runtime conservados solo 1 hora.
- Node.js 22.x disponible; también 24.x y 26.x.

### Restricciones relevantes

- **Uso personal o no comercial únicamente.** Los términos indican que el plan Hobby solo puede usarse para uso personal o no comercial; Vercel puede deshabilitar o eliminar proyectos Hobby.
- En Hobby/trial, Vercel puede usar el contenido para entrenamiento de modelos de IA y compartirlo con terceros con ese fin.
- Los límites pueden cambiar y el plan puede descontinuarse.

### Consecuencia

El frontend del piloto es una aplicación de una cafetería. Aunque los datos sean sintéticos, el uso no es personal ni necesariamente no comercial. **No se puede asumir que Hobby cumple los términos.** Mantener Vercel Hobby exigiría una decisión del responsable y una interpretación jurídica que este informe no puede dar.

Opciones a decidir en PROD-02:

1. Vercel Pro (coste recurrente) y actualizar el alcance presupuestario.
2. Cambiar la decisión D01 a otro hosting estático gratuito que permita uso comercial, revalidando límites y condiciones.
3. Confirmar por escrito que el piloto es estrictamente no comercial y aceptar el riesgo de suspensión; no recomendado para una cafetería.

La configuración SPA (`vercel.json` con fallback a `index.html`), la raíz `frontend/unified` y el build de Vite quedan para PROD-11. No se validaron aún en un despliegue.

## 4. Render

### Límites confirmados

- Web service Free: **0.1 CPU y 512 MB RAM**.
- **750 horas de instancia gratuitas por workspace y mes**; al agotarlas se suspenden los servicios Free hasta el mes siguiente.
- Suspensión tras **15 minutos sin tráfico entrante**; el siguiente arranque tarda aproximadamente **1 minuto** y muestra una página de carga.
- Sistema de archivos efímero: se pierde en cada reinicio, redeploy o suspensión. No hay disco persistente en Free.
- Render puede reiniciar el servicio en cualquier momento. Sin escalado, sin shell, sin trabajos one-off.
- **Puertos SMTP 25, 465 y 587 bloqueados** para tráfico saliente. El puerto 25 se bloquea en todos los servicios.
- Puede suspenderse un servicio Free que genere un volumen "poco común" de tráfico saliente; entre los ejemplos figuran **acceso a una base de datos externa** y llamadas a APIs externas.
- Solo web services, static sites, Postgres y Key Value admiten instancia Free. **Background workers, cron jobs y private services no tienen plan gratuito.**

### Consecuencia para la API

- El backend puede ejecutarse como web service Free, pero con poca CPU/RAM y arranque en frío de ~1 minuto.
- Cada petición accede a Supabase, que es una base externa. El volumen de cinco usuarios debería ser bajo, pero el umbral no está publicado y la suspensión es discrecional. Debe monitorizarse y aceptarse como riesgo del piloto, no como garantía.
- Node 22 no es el default actual de Render (24.22.1). Se debe fijar `NODE_VERSION` o respetar `engines` con límite superior; el proyecto declara `>=22.13 <23`. Vercel sí soporta 22.x. Confirmar en PROD-11 que ambos resuelven una versión 22 compatible.

### Consecuencia para el worker

No se puede ejecutar `npm run worker:start` como servicio gratuito separado. Las alternativas requieren decisión y, varias, implementación:

1. **Worker dentro del proceso web**: reutiliza los jobs/outbox y leases existentes, pero se detiene con la suspensión y compite por 0.1 CPU/512 MB. Los correos pueden retrasarse hasta el siguiente tráfico. Requiere cambio de arranque y pruebas de concurrencia/reinicio.
2. **Worker pagado**: rompe la restricción de coste cero; requiere aprobación de presupuesto.
3. **Disparador externo**: un cron externo llama a un endpoint o proceso; añade superficie de seguridad, contrato y dependencia. No está aprobado.

No se propone "resolver" el worker enviando correo desde el request HTTP: eso altera el diseño durable de ADR 0008 y puede perder trabajos o duplicar envíos.

## 5. Supabase

### Límites confirmados

- Free: **2 proyectos** por organización/propietario y **500 MB de base de datos por proyecto**, **5 GB de egress** mensual.
- Compute Nano Free: CPU compartida, hasta 0.5 GB RAM; **60 conexiones directas**, 200 clientes de pooler y pool por defecto de 15.
- Free puede cambiar sus recursos.
- **Pausa automática** tras 7 días de actividad insuficiente; se restaura desde el panel dentro de un año. Unas pocas peticiones diarias suelen evitarla.
- **Sin respaldos automáticos en Free.** La documentación recomienda exportar con `supabase db dump` y mantener copias externas. Los respaldos diarios y PITR son de planes pagos.
- Pooler compartido (Supavisor) es **IPv4**; la conexión directa usa IPv6 salvo add-on IPv4. Para despliegue basado en servidor, la guía de Prisma usa el **session pooler en el puerto 5432**; el transaction pooler 6543 con `pgbouncer=true` se reserva para serverless.

### Consecuencia

- 500 MB y Nano son suficientes para un piloto de prueba con cinco usuarios, pero no están dimensionados para historial, auditoría o CSV de crecimiento prolongado. Debe medirse en PROD-19.
- El proyecto se pausará si el piloto queda inactivo una semana. Es aceptable para pruebas, pero no para una operación que espere disponibilidad continua.
- La falta de respaldo automático obliga a definir un volcado periódico externo, custodia, restauración y responsable (REC01–04). Sin eso, no hay RPO/RTO defendible.
- La conexión debe usar el pooler IPv4; no asumir que Render tiene IPv6. La migración debe probarse con Prisma y el pooler elegido, no solo con PostgreSQL local.
- Dos proyectos Free permiten ensayo y piloto, pero no un tercero de repuesto. La separación es posible, aunque ajustada.

## 6. Brevo

### Límites confirmados

- Plan Free: **300 correos por día**; el límite se reinicia a diario y no se acumula.
- Envío transaccional por API REST o SMTP relay.
- La API admite idempotencia con UUID y TTL de 30 minutos, y lotes de hasta 1000 correos.
- Recomienda autenticación de dominio con SPF, DKIM y DMARC.
- Datos alojados en Francia y Alemania según la página del producto.

### Consecuencia

- **SMTP no es viable desde Render Free**: los puertos 465/587 están bloqueados. Debe usarse la **API HTTPS** (443), que encaja con la idempotencia y el worker existentes.
- 300 correos/día sobran para cinco usuarios de prueba, pero el remitente debe estar verificado y el dominio autenticado para evitar spam. Sin dominio propio, el remitente y la entrega quedan condicionados.
- El worker debe seguir siendo durable; la idempotencia de Brevo complementa, pero no sustituye, el control de trabajos del backend.
- La cuenta gratuita y el remitente requieren configuración y prueba reales en una tarea posterior autorizada. No se creó ninguna cuenta.

## 7. Evaluación contra requisitos

| Requisito | Estado | Observación |
| --- | --- | --- |
| INF01 separación de entornos | **Condicionado** | Dos proyectos Supabase y 750 h Render: ensayo y piloto simultáneos no caben con holgura. |
| INF02 HTTPS y rutas SPA | **Pendiente de verificación** | Vercel/Render ofrecen HTTPS; falta probar fallback y rutas profundas. |
| INF03 dominio y cookies | **Pendiente de decisión** | No hay dominio definido; Hobby limita el uso comercial. |
| INF04 Render ↔ Supabase con Prisma | **Condicionado** | Usar session pooler IPv4 y validar migraciones; no se probó conectividad real. |
| INF05 worker durable | **Bloqueado** | No hay worker gratuito; falta decidir in-process, pago o disparador externo. |
| INF06 viabilidad de planes | **Completada con bloqueos** | Este informe; Vercel Hobby, worker y respaldos impiden un "sí" limpio. |
| CAP02 arranque en frío | **Riesgo identificado** | ~1 min de arranque y suspensión por inactividad; debe medirse. |
| REC01–04 respaldos | **Bloqueado sin almacenamiento** | Supabase Free no respalda automáticamente. |

## 8. Recomendación provisional

Para continuar sin convertir el piloto en una promesa falsa:

1. **Resolver Vercel primero.** Sin una decisión sobre uso comercial, el frontend no es desplegable conforme a los términos. Recomendación: presupuestar Vercel Pro o cambiar D01 a un hosting que permita uso comercial; mantener Hobby solo si el responsable acepta por escrito que el piloto es no comercial.
2. **Resolver el worker.** Recomendación para coste cero: evaluar worker in-process con jobs/outbox y documentar que correo y expiraciones se retrasan con la suspensión. Si el piloto exige correo oportuno, el coste cero no se sostiene.
3. **Asumir respaldos manuales.** Definir volcado `supabase db dump`, almacenamiento externo y restauración antes de REC; sin ello no hay RPO/RTO.
4. **Aceptar las limitaciones del piloto por escrito:** suspensión de Render, pausa de Supabase, 60 conexiones, 500 MB, 5 GB egress, 300 correos/día y 750 horas.
5. **Mantener una sola versión activa del backend.** Ensayo debe ser temporal y apagarse; no mantener dos servicios Free siempre encendidos.

Ninguna de estas recomendaciones está ejecutada ni aprobada. PROD-02 debe convertir las decisiones en topología y aislamiento concretos.

## 9. Evidencia y límites del informe

- Comprobado: límites publicados en las fuentes de §2 el 2026-11-28; manifiestos `backend/package.json` y `frontend/unified/package.json`; ausencia de archivos `render.yaml`, `vercel.json` o equivalentes en la exploración inicial.
- No comprobado: cuotas reales dentro de una cuenta, disponibilidad de regiones, latencia desde México, rendimiento con cinco usuarios, entrega de correo, conectividad Prisma/Supabase, suspensiones efectivas ni facturación.
- No se crearon cuentas, servicios, claves, dominios, bases ni correos. No se instalaron dependencias ni se modificó código.
- Las decisiones de coste y de arquitectura corresponden al responsable. Este informe no aprueba Vercel Pro, un worker pagado, un hosting alternativo ni un cambio de ADR.
