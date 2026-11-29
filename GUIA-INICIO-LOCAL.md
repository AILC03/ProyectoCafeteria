# Guía de preparación y ejecución local

Esta guía explica cómo preparar Coffee's POS en Windows desde cero y mostrarlo en un iPad o teléfono con HTTPS mediante ngrok. Los comandos usan **PowerShell** y `npm.cmd` para evitar problemas con la política de ejecución de scripts.

> Usa datos sintéticos. Esta configuración es de desarrollo/demostración, no de producción. No borres bases existentes, volúmenes Docker ni archivos privados para solucionar un error.

## Usar el sistema desde la web o un teléfono

El sistema se usa desde **un navegador web**. Electron es opcional: no necesitas abrir una aplicación de escritorio para hacer pedidos, cobrar o administrar.

En esta guía, «terminal» puede significar dos cosas diferentes:

- **PowerShell/consola:** herramienta del responsable para preparar e iniciar el servidor en la computadora anfitriona.
- **Área `/terminal` de la aplicación:** pantalla web para personal de caja, cocina y administración. Se abre en un navegador, no es una consola.

### En la computadora que aloja el sistema

1. El responsable completa la instalación descrita más abajo una sola vez.
2. Para el arranque diario puede hacer **doble clic en `iniciar-demo.bat`**, sin escribir los comandos manualmente.
3. Con los servicios activos, abre Chrome, Edge o Firefox y escribe `http://localhost:5173`.
4. Entra al área de cliente o al área de personal desde la página de inicio.

Las ventanas de procesos que abre el lanzador deben permanecer abiertas, aunque el uso del sistema se haga en el navegador.

### En un teléfono Android, iPhone o iPad

1. El responsable inicia ngrok en la computadora anfitriona siguiendo el apartado 8.
2. Comparte la **URL pública HTTPS**, por ejemplo `https://tu-demo.ngrok-free.dev`. Comparte solo esa dirección, nunca el authtoken de ngrok ni archivos `.env`.
3. Abre el enlace en **Chrome para Android o Safari para iPhone/iPad**. No necesitas instalar Node.js, Docker, ngrok ni Electron en el teléfono.
4. Para comprar, entra a `/cliente/menu`. Para operar como personal autorizado, entra a `/terminal` e inicia sesión.
5. Si vas a escanear un QR desde caja, permite el uso de la cámara cuando el navegador lo solicite. Usa HTTPS.

También puedes abrir esa misma URL desde el navegador de otra computadora. El dispositivo necesita acceso a Internet; con ngrok no es obligatorio compartir la misma red Wi-Fi.

| Uso | En la computadora anfitriona | Desde teléfono u otro equipo |
| --- | --- | --- |
| Inicio | `http://localhost:5173` | `https://TU-DOMINIO-NGROK` |
| Menú del cliente | `http://localhost:5173/cliente/menu` | `https://TU-DOMINIO-NGROK/cliente/menu` |
| Login del cliente | `http://localhost:5173/cliente/iniciar-sesion` | `https://TU-DOMINIO-NGROK/cliente/iniciar-sesion` |
| Acceso de personal | `http://localhost:5173/terminal` | `https://TU-DOMINIO-NGROK/terminal` |

Sustituye `TU-DOMINIO-NGROK` por el dominio real que aparece en ngrok. No escribas `localhost` en el teléfono: representa al propio teléfono, no al servidor.

**Disponibilidad:** la computadora anfitriona debe permanecer encendida, sin suspensión, con Docker, API, worker, frontend y ngrok activos. Si se cierra el túnel, el enlace externo deja de funcionar. Este acceso web temporal no significa que el proyecto esté desplegado en un servidor permanente.

## 1. Instalar herramientas

- **Git**, si descargarás el repositorio mediante clonación.
- **Node.js 22**, versión `>=22.13.0 <23`, con npm.
- **Docker Desktop**, iniciado, con soporte para contenedores Linux y Docker Compose. Completa la instalación de WSL/virtualización si Docker lo solicita.
- Chrome/Edge actualizado; Safari actualizado en el iPad.
- **ngrok actualizado** y una cuenta para acceso HTTPS externo.
- Cuenta de **Brevo** con remitente verificado si necesitas enviar correo real.

Comprueba en una terminal nueva:

```powershell
node --version
npm.cmd --version
git --version
docker version
docker compose version
ngrok version
```

Si un programa no se reconoce después de instalarlo, cierra y vuelve a abrir la terminal para actualizar `PATH`. Docker debe mostrar también información del servidor, no solo del cliente.

## 2. Obtener el proyecto e instalar dependencias

Si no tienes el proyecto, clona la URL de tu repositorio y entra a la carpeta descargada. En los siguientes pasos, **raíz** significa la carpeta que contiene `backend`, `frontend` e `iniciar-demo.bat`.

Desde la raíz:

```powershell
cd backend
npm.cmd ci
cd ../frontend/unified
npm.cmd ci
cd ../..
```

No hay un único `npm install` en la raíz: backend y frontend tienen sus propias dependencias. La instalación del backend genera el cliente Prisma.

## 3. Configurar variables privadas y claves

Desde la raíz, crea el archivo local **solo si todavía no existe**:

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
cd backend
npm.cmd run auth:setup
```

`auth:setup` prepara las claves de autenticación faltantes sin mostrar secretos ni cambiar contraseñas existentes.

En `backend/.env`, comprueba:

```dotenv
NODE_ENV=development
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173
TICKET_KEY_VERSION=v1
OUTBOX_KEY_VERSION=v1
```

Genera **dos claves distintas**, una para tickets/QR y otra para correo. Ejecuta este comando una vez por clave:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Pega cada resultado únicamente en tu `backend/.env` privado:

```dotenv
TICKET_ENCRYPTION_KEY=CLAVE_HEXADECIMAL_EXCLUSIVA_DE_TICKETS
OUTBOX_ENCRYPTION_KEY=OTRA_CLAVE_HEXADECIMAL_EXCLUSIVA_DE_CORREO
```

Los valores anteriores son marcadores, no claves válidas. Cada clave real tiene 64 caracteres hexadecimales. No reutilices las claves de autenticación. Si ya están configuradas, **conserva las claves existentes**: sustituirlas puede impedir recuperar tickets o mensajes pendientes cifrados.

La clave de tickets es necesaria para el QR de pago y el cobro de invitados con registro por ticket. No dejes `TICKET_KEY_VERSION=v1` con una clave vacía: la configuración incompleta puede impedir iniciar el servidor.

## 4. Preparar PostgreSQL en Docker

Abre Docker Desktop y espera a que esté listo. Desde `backend/`:

```powershell
npm.cmd run db:up
node --env-file=.env.docker node_modules/prisma/build/index.js migrate deploy
node --env-file=.env --env-file=.env.docker --import tsx scripts/seed-demo.ts
npm.cmd run db:check:docker
```

Detente si un comando falla; no continúes el arranque hasta corregirlo.

- `db:up` crea `backend/.env.docker` con credenciales aleatorias si falta y conserva el existente.
- PostgreSQL usa `127.0.0.1:55432`, base `cafeteria`.
- `migrate deploy` aplica migraciones existentes; no crea nuevas ni resetea datos.
- La semilla añade roles y catálogo sintético. No crea contraseñas de acceso compartidas.

**Importante:** `.env` puede apuntar a otro PostgreSQL en el puerto 5432. En esta guía se cargan primero `.env` y después `.env.docker`, para usar la conexión Docker sin perder las claves de autenticación y correo. No mezcles comandos contra dos bases distintas.

## 5. Crear el primer administrador

Solo en una instalación que aún no tenga ese usuario, desde `backend/`:

```powershell
node --env-file=.env --env-file=.env.docker --import tsx scripts/create-admin.ts
```

Se crea el usuario **`AngelAdmin`** y se solicita una contraseña oculta de 8–24 caracteres, con confirmación. No hay contraseña predeterminada. Si ya existe, el script no la restablece ni la sustituye.

Después podrás entrar en **Terminal → Acceso** y crear el personal autorizado desde Administración. Los clientes se registran con un ticket pagado elegible; no existe registro público libre.

## 6. Configurar correo real con Brevo

1. Verifica el remitente en Brevo.
2. Crea una API key transaccional.
3. Completa en `backend/.env`:

   ```dotenv
   BREVO_API_KEY=TU_CLAVE_PRIVADA
   MAIL_FROM=remitente-verificado@ejemplo.com
   MAIL_FROM_NAME=Coffee's POS
   ```

4. Asegúrate de haber configurado `OUTBOX_ENCRYPTION_KEY` y `OUTBOX_KEY_VERSION`.
5. Desde `backend/`, prueba un envío a un buzón que controles:

   ```powershell
   npm.cmd run mail:test -- destinatario@ejemplo.com
   ```

Se usa la API HTTPS de Brevo, no SMTP comercial. Un envío aceptado por la API no garantiza llegada inmediata: revisa el buzón, spam y el panel del proveedor. Si Brevo rechaza la IP, revisa la autorización de IP en tu cuenta. Comprueba también remitente, permisos de la clave y cuota disponible.

El catálogo y la operación local no requieren enviar correo, pero verificación/recuperación necesitan esta configuración y **el worker activo**.

## 7. Arranque manual

Mantén **tres terminales separadas** abiertas. Los comandos parten de la raíz.

### Terminal 1 — API

```powershell
cd backend
node --env-file=.env --env-file=.env.docker --import tsx --watch src/server.ts
```

### Terminal 2 — Worker

```powershell
cd backend
node --env-file=.env --env-file=.env.docker --import tsx src/worker/main.ts
```

Procesa correo en cola y expiraciones. Mantener solo la API activa no sustituye al worker.

### Terminal 3 — Frontend

```powershell
cd frontend/unified
npm.cmd run dev
```

Comprueba que Vite usa **5173**. Si el puerto está ocupado, no levantes otra copia inadvertidamente en 5174.

Abre:

- Aplicación: `http://localhost:5173`
- Cliente: `http://localhost:5173/cliente/menu`
- Terminal: `http://localhost:5173/terminal`
- Salud de API: `http://localhost:3000/api/v1/health`

## 8. Levantar ngrok e ingresar desde iPad/teléfono

### Autorizar ngrok una sola vez por equipo

Copia el authtoken desde tu cuenta de ngrok y ejecuta localmente:

```powershell
ngrok config add-authtoken TU_AUTHTOKEN_PRIVADO
```

No compartas ese token, capturas del comando ni archivos de configuración de ngrok. Si lo expones, revócalo desde tu cuenta.

### Abrir el túnel

Con el frontend funcionando en 5173, en una cuarta terminal:

```powershell
ngrok http 5173
```

Copia la dirección **HTTPS** que muestra `Forwarding`, por ejemplo `https://tu-demo.ngrok-free.dev`, y ábrela en Safari. Si aparece la advertencia del plan gratuito, continúa con **Visit Site**.

No uses `localhost` desde el iPad: apuntaría al propio iPad, no a la computadora. El dispositivo necesita Internet; no requiere estar en la misma red que el servidor si usa el túnel.

### Ajustar los enlaces públicos

Actualiza `backend/.env` con la URL exacta del túnel:

```dotenv
FRONTEND_ORIGIN=http://localhost:5173
PUBLIC_FRONTEND_ORIGIN=https://tu-demo.ngrok-free.dev
```

**Reinicia API y worker** después del cambio. Los QR de registro y correos nuevos usarán el origen público. Los enlaces ya enviados o impresos no se actualizan solos: genera nuevos correos o reimprime tickets elegibles si la URL cambió.

Expón **solo 5173**, no el backend por separado. Vite reenvía `/api/v1` a `localhost:3000`; esto conserva el flujo de cookies/CSRF en un único origen. No cambies `FRONTEND_ORIGIN` a ngrok ni desactives CSRF para resolver errores.

Los dominios ngrok habituales ya están permitidos en Vite. Para un dominio personalizado no permitido, configura `VITE_ALLOWED_HOSTS` según [DEMO-LOCAL.md](DEMO-LOCAL.md) y reinicia Vite.

### Dominio fijo y lanzador

Si tu cuenta dispone de un dominio asignado, puedes abrirlo así:

```powershell
ngrok http 5173 --domain=tu-demo.ngrok-free.app
```

Para usarlo con el lanzador, copia `tunel-config.example.bat` a `tunel-config.bat` si aún no existe y configura:

```bat
set "NGROK_DOMAIN=tu-demo.ngrok-free.app"
```

No incluyas `https://` en `NGROK_DOMAIN`. En `PUBLIC_FRONTEND_ORIGIN` sí debe incluirse. El lanzador busca `ngrok` en `PATH`; no lo descarga ni lo autoriza por ti.

## 9. Arranque diario automático

Después de completar la instalación, configuración, migraciones, semilla y administrador, desde la raíz:

```powershell
.\iniciar-demo.bat
```

Prepara Docker/PostgreSQL, aplica migraciones y abre API, worker y frontend. También intenta abrir ngrok. **No ejecutes a la vez el arranque manual y el automático**: duplicarías procesos/puertos.

El lanzador no configura Brevo, no crea el administrador, no ejecuta la semilla ni actualiza automáticamente `PUBLIC_FRONTEND_ORIGIN`. Verifica esa URL cada vez que abras un túnel diferente.

## 10. Comprobación antes de presentar

- [ ] Docker, API, worker y Vite funcionan sin errores.
- [ ] API responde en `/api/v1/health` y la aplicación carga.
- [ ] El administrador puede iniciar sesión; tienes personal preparado para caja/cocina.
- [ ] La caja del cajero está abierta antes de tomar órdenes o cobrar.
- [ ] El cliente crea una orden CASH y muestra el QR de pago.
- [ ] Caja escanea/carga ese QR y confirma el efectivo; escanear no equivale a pagar.
- [ ] El ticket se visualiza y la impresión se prueba con el equipo real.
- [ ] El QR de registro abre el origen público correcto y un ticket elegible permite el alta.
- [ ] Brevo entrega un correo real y el enlace abre desde el dispositivo de demostración.
- [ ] En el iPad se usa HTTPS y Safari tiene permiso de cámara.

Para representar varios usuarios, usa **perfiles de navegador separados**. Las pestañas del mismo perfil comparten sesión; varias ventanas de incógnito también pueden compartirla. No uses la misma sesión para cliente, caja y cocina simultáneamente.

Recorrido detallado: [DEMO-LOCAL.md](DEMO-LOCAL.md).

## 11. Problemas frecuentes

| Problema | Qué revisar |
| --- | --- |
| `npm.ps1` bloqueado | Usa `npm.cmd` como en esta guía; no es necesario relajar la política de PowerShell. |
| Docker no responde | Abre Docker Desktop, espera a que arranque y comprueba `docker version`. |
| API no inicia | Revisa el error en su terminal, claves incompletas, migraciones y puerto 3000. No compartas `.env`. |
| Catálogo vacío | Comprueba que aplicaste semilla y que API/semilla usan la misma `.env.docker`. |
| Login no disponible | Comprueba claves de auth, API y que creaste el administrador en la base correcta. |
| Error 503 en QR o cobro de invitado | Revisa `TICKET_ENCRYPTION_KEY` y su versión; reinicia la API. |
| Correo pendiente | Revisa worker, clave de outbox, remitente, API key y entrega en Brevo. |
| ngrok dice agente obsoleto | Instala una versión actual y vuelve a abrir la terminal. |
| ngrok no encuentra el servicio | Confirma que Vite escucha en 5173, no en otro puerto. |
| iPad no abre el enlace | Mantén PC encendida, túnel activo e Internet; usa la URL HTTPS actual. |
| Vite bloquea el host | Usa el dominio ngrok permitido o configura un host específico; no abras todos los hosts. |
| Cámara no abre | HTTPS, permisos de Safari y otra app que no esté ocupando la cámara. Hay entrada manual del QR en caja. |
| QR/correo apunta a localhost | Ajusta `PUBLIC_FRONTEND_ORIGIN`, reinicia API/worker y genera un enlace nuevo. |
| Página en blanco después de editar | Revisa consola del navegador/terminal Vite; reinicia Vite si retuvo módulos anteriores y recarga. |
| Orden vencida no pasa a preparación | Es esperado: no se cobra una orden vencida. Revisa su estado; no alteres fechas en la base. |

## 12. Pruebas opcionales de desarrollo

Desde `backend/`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run api:validate
node --env-file=.env --env-file=.env.docker scripts/run-integration.mjs
npm.cmd run build
```

`npm test` no ejecuta las integraciones de BD. El runner de integración requiere PostgreSQL local y crea bases temporales aisladas; no le proporciones una base con datos reales.

Desde `frontend/unified/`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run build
```

Para E2E, revisa que la aplicación local de Vite esté disponible en 5173. Estas pruebas no certifican impresión térmica ni permisos reales de cámara en iPad.

## 13. Detener el sistema sin borrar datos

1. Detén ngrok con `Ctrl+C`: deja de publicarse el acceso externo.
2. Detén Vite, worker y API con `Ctrl+C` en sus terminales.
3. Desde `backend/`, detén PostgreSQL:

   ```powershell
   npm.cmd run db:stop
   ```

Este comando conserva el volumen de datos. No uses `docker compose down -v`, resets de Prisma ni borres `.env.docker`: podrías perder datos o las credenciales que necesita el volumen existente.

No hagas commit de `.env`, `.env.docker`, claves ni tokens. Esta guía solo describe el funcionamiento local: no publica un servicio permanente ni habilita Stripe real.
