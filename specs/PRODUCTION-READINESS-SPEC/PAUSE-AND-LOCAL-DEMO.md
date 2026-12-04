# Pausa de la spec y alcance de demostración local

- Fecha: 2026-11-28.
- Decisión del responsable: **no continuar con la publicación remota por ahora**. La spec y sus tareas quedan archivadas para una fase futura.
- Nuevo objetivo: **terminar y demostrar el proyecto localmente**, con dos entregables:
  1. Correo real mediante **Brevo**.
  2. Acceso desde **iPad por HTTPS con ngrok**, incluida la cámara del lector QR; entrada manual como alternativa.

## Qué se conserva

- [spec.md](spec.md), [plan.md](plan.md), [task.md](task.md), [viability.md](viability.md) y [decisions.md](decisions.md) se conservan como análisis para una publicación futura.
- Las decisiones de proveedores, cookies, worker y entornos **no se aplican** a la demo local salvo que se indique.
- PROD-01 y PROD-02 quedan como documentación ejecutada; PROD-03 en adelante **no se inician**.

## Por qué se pausa la publicación

La investigación encontró bloqueos reales para un despliegue gratuito:

1. **Vercel Hobby** solo permite uso personal o no comercial. El riesgo se aceptó para un proyecto escolar, pero no es una base para una cafetería real.
2. **Render Free no ofrece background worker.** Ejecutarlo dentro del backend exige cambios, pierde puntualidad cuando el servicio duerme y no estaba implementado.
3. **Supabase Free no tiene respaldos automáticos**, se pausa por inactividad y limita la base a 500 MB.
4. **Render bloquea SMTP**, por lo que Brevo debe usarse por API HTTPS.
5. **Cookies entre Vercel y Render**: el frontend y la API quedaban en sitios distintos; `SameSite=Lax` habría impedido la sesión. El rewrite de Vercel era una hipótesis pendiente de probar.
6. **Cuotas de entornos**: 750 horas de Render y dos proyectos de Supabase no permiten mantener ensayo y piloto siempre activos.
7. **Sin dominio propio**, las cookies y la entrega de correo quedaban condicionadas; no se compró dominio.
8. **Node 22** no es el default de Render, que usa 24; había que fijar la versión y validarla.

Ninguno de estos bloqueos impide una demostración local controlada.

## Nuevo alcance

### Brevo real

- Integrar un transporte de correo por **API HTTPS** de Brevo, sin SMTP.
- Usar el correo personal del responsable como remitente, configurado fuera del repositorio.
- Mantener el worker local para procesar la cola de correo.
- Probar envío real a un buzón QA y completar el flujo de verificación/recuperación necesario para demostrarlo.
- Límite conocido: 300 correos/día.

### iPad con ngrok

- Exponer el frontend unificado por HTTPS con ngrok.
- Acceder desde Safari en iPad a la misma URL; el frontend seguirá usando `/api/v1` a través del proxy de Vite.
- Probar cámara del lector QR en contexto seguro y conservar la entrada manual.
- Aceptar que ngrok añade latencia y que la URL cambia si no se usa un dominio fijo.

## Fuera de alcance de esta demo

- Publicación en Vercel, Render o Supabase.
- Stripe/tarjeta.
- Electron empaquetado para distribución.
- Prueba de carga de cinco usuarios.
- Respaldos automáticos y recuperación remota.
- Apertura al público o ventas reales.

## Criterios de aceptación de la demo local

1. El backend, frontend, PostgreSQL y worker arrancan localmente siguiendo instrucciones reproducibles.
2. Brevo envía un correo real a un buzón QA desde el remitente configurado.
3. El enlace del correo permite verificar el correo o recuperar el NIP sin exponer el token en logs ni almacenamiento.
4. El iPad abre la aplicación por HTTPS, inicia sesión y usa la cámara para leer un QR CASH; si la cámara falla, la entrada manual funciona.
5. La interfaz nueva conserva los estilos y patrones actuales.
6. Se ejecutan las verificaciones técnicas aplicables y se registran resultados y limitaciones.

## Estado

- Sin despliegue, sin cuentas de proveedor creadas y sin migraciones remotas.
- La demo local se trabaja fuera de la carpeta de la spec, en código y pruebas del proyecto.
- Cualquier reanudación de la publicación requerirá revisar de nuevo los precios, términos y límites de los proveedores.
