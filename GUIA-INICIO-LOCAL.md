# Guía de desarrollo local

Esta guía explica cómo preparar y ejecutar Coffee's POS en Windows desde cero, y cómo levantarlo de nuevo cada día. Los comandos usan **PowerShell** y `npm.cmd` para evitar bloqueos de la política de ejecución de scripts.

> **Antes de empezar:** usa datos sintéticos. Esta configuración es de desarrollo y demostración, no de producción. No borres bases, volúmenes Docker ni archivos privados para “arreglar” un error.

---

## Resumen de servicios

| Servicio | Qué es | Dónde corre | Puerto |
| --- | --- | --- | --- |
| PostgreSQL | Base de datos | Contenedor Docker | `127.0.0.1:55432` |
| API | Backend Express/TypeScript | Node.js en Windows | `3000` |
| Worker | Correos en cola y expiraciones | Node.js en Windows | — |
| Frontend unificado | Cliente + terminal en una sola app | Vite | `5173` |
| ngrok | Túnel HTTPS para iPad/teléfono | Programa externo | — |

**Importante:** Docker solo ejecuta **PostgreSQL**. La API, el worker y el frontend se ejecutan con Node.js en Windows.

> **Usa `iniciar-demo.bat`, no `iniciar.bat`.** `iniciar.bat` levanta los frontends antiguos separados (`frontend/clientes` y `frontend/empleados`, puertos 5173/5174). El frontend vigente es **`frontend/unified`**.

El sistema se usa desde un **navegador web**. Electron es opcional: no necesitas una aplicación de escritorio para pedir, cobrar o administrar.

En esta guía, «terminal» puede significar dos cosas:

- **PowerShell/consola:** donde el responsable inicia los servicios en la computadora anfitriona.
- **Área `/terminal` de la aplicación:** pantalla web para caja, cocina y administración. Se abre en el navegador, no es una consola.

---

## 1. Primera vez: preparar el proyecto

Haz esta sección **una sola vez**. Después pasa al arranque diario.

### 1.1. Requisitos

- **Node.js 22**, versión `>=22.13.0 <23`, con npm.
- **Docker Desktop**, iniciado, con contenedores Linux y Docker Compose.
- **ngrok** actualizado y una cuenta (solo para acceso externo).
- Chrome/Edge actualizado; Safari actualizado en el iPad.
- Cuenta de **Brevo** con remitente verificado (solo para correo real).

Comprueba en una terminal nueva:

```powershell
node --version
npm.cmd --version
git --version
docker version
docker compose version
ngrok version
```

Si un programa no se reconoce después de instalarlo, cierra y vuelve a abrir la terminal para actualizar `PATH`. Docker debe mostrar también la información del servidor, no solo la del cliente.

### 1.2. Instalar dependencias

Entra a la **raíz** del proyecto (la carpeta que contiene `backend`, `frontend` e `iniciar-demo.bat`):

```powershell
cd backend
npm.cmd ci

cd ../frontend/unified
npm.cmd ci

cd ../..
```

No hay un `npm install` único en la raíz: backend y frontend tienen dependencias propias. La instalación del backend genera además el cliente Prisma.

### 1.3. Crear la configuración y las claves

Crea el archivo local **solo si todavía no existe**:

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}

cd backend
npm.cmd run auth:setup
```

`auth:setup` prepara las claves de autenticación que falten, sin mostrar secretos ni cambiar contraseñas existentes.

En `backend/.env`, revisa estos valores:

```dotenv
NODE_ENV=development
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173
TICKET_KEY_VERSION=v1
OUTBOX_KEY_VERSION=v1
```

Después genera **dos claves distintas**: una para tickets/QR y otra para correo. Ejecuta este comando **dos veces**:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Cada resultado tiene 64 caracteres hexadecimales. Pégalos en tu `backend/.env` privado:

```dotenv
TICKET_ENCRYPTION_KEY=PRIMER_RESULTADO
OUTBOX_ENCRYPTION_KEY=SEGUNDO_RESULTADO
```

- No reutilices las claves de autenticación.
- **Si las claves ya existen, consérvalas.** Cambiarlas puede impedir recuperar tickets o mensajes pendientes cifrados.
- La clave de tickets es obligatoria para el QR de pago: no dejes `TICKET_KEY_VERSION=v1` con una clave vacía.

### 1.4. Preparar PostgreSQL en Docker

Abre Docker Desktop y espera a que esté listo. Desde `backend/`, ejecuta **un comando a la vez**:

```powershell
npm.cmd run db:up
```

```powershell
node --env-file=.env.docker node_modules/prisma/build/index.js migrate deploy
```

```powershell
node --env-file=.env --env-file=.env.docker --import tsx scripts/seed-demo.ts
```

```powershell
npm.cmd run db:check:docker
```

Qué hace cada paso:

- `db:up` crea `backend/.env.docker` con credenciales aleatorias si falta, y conserva el archivo si ya existe.
- `migrate deploy` aplica las migraciones existentes. No crea migraciones nuevas ni resetea datos.
- La semilla agrega roles y catálogo sintético. No crea contraseñas compartidas.
- `db:check:docker` confirma que la base responde.

**Detente si un comando falla** y corrige el problema antes de continuar.

> `.env` puede apuntar a otro PostgreSQL en el puerto 5432. Por eso se cargan primero `.env` y después `.env.docker`: así se usa la base Docker sin perder las claves de autenticación y correo. No mezcles comandos contra dos bases distintas.

### 1.5. Crear el primer administrador

Solo en una instalación que aún no tenga ese usuario, desde `backend/`:

```powershell
node --env-file=.env --env-file=.env.docker --import tsx scripts/create-admin.ts
```

Se crea el usuario **`AngelAdmin`** y se solicita una contraseña oculta de 8–24 caracteres, con confirmación. No hay contraseña predeterminada. Si el usuario ya existe, el script no la restablece.

Después podrás entrar en **Terminal → Acceso** y crear al personal autorizado desde Administración. Los clientes se registran con un ticket pagado elegible; no existe registro público libre.

### 1.6. Autorizar ngrok (una sola vez por equipo)

Copia el authtoken desde tu cuenta de ngrok y ejecuta:

```powershell
ngrok config add-authtoken TU_AUTHTOKEN_PRIVADO
```

No compartas ese token, capturas del comando ni archivos de configuración de ngrok. Si lo expones, revócalo desde tu cuenta.

---

## 2. Arranque manual (cuatro terminales)

Úsalo para entender qué hace cada servicio o cuando necesites ver los errores por separado. Abre **cuatro terminales PowerShell** desde la raíz.

### Terminal 1 — Backend API

```powershell
cd backend
npm.cmd run db:up
node --env-file=.env.docker node_modules/prisma/build/index.js migrate deploy
node --env-file=.env --env-file=.env.docker --import tsx --watch src/server.ts
```

- API: `http://localhost:3000/api/v1/health`
- Si la API no inicia, revisa el error, las claves incompletas, las migraciones y que el puerto 3000 esté libre.

### Terminal 2 — Worker

```powershell
cd backend
node --env-file=.env --env-file=.env.docker --import tsx src/worker/main.ts
```

El worker procesa **correos en cola y expiraciones**. Mantener solo la API activa no lo sustituye: si se detiene, los mensajes quedan pendientes.

### Terminal 3 — Frontend unificado

```powershell
cd frontend/unified
npm.cmd run dev
```

Comprueba que Vite use **5173**. Si el puerto está ocupado, no levantes otra copia inadvertidamente en 5174.

### Terminal 4 — ngrok

```powershell
ngrok http 5173
```

Expón **solo 5173**, no el backend en 3000. Vite reenvía `/api/v1` a `localhost:3000`; así las cookies y CSRF se mantienen en un único origen.

### Conectar la URL pública con la app

Copia la dirección **HTTPS** que muestra `Forwarding` (por ejemplo `https://tu-demo.ngrok-free.dev`) y actualiza `backend/.env`:

```dotenv
FRONTEND_ORIGIN=http://localhost:5173
PUBLIC_FRONTEND_ORIGIN=https://tu-demo.ngrok-free.dev
```

Después **reinicia API y worker** (`Ctrl+C` y vuelve a ejecutar sus comandos). Los QR de registro y los correos nuevos usarán el origen público.

- No cambies `FRONTEND_ORIGIN` a la URL de ngrok.
- No desactives CSRF para resolver errores.
- Los enlaces ya enviados o impresos no se actualizan solos: genera enlaces nuevos o reimprime tickets si cambió la URL.

### Dominio fijo de ngrok

Si tu cuenta tiene un dominio asignado:

```powershell
ngrok http 5173 --domain=tu-demo.ngrok-free.app
```

Para que el lanzador lo use, copia `tunel-config.example.bat` a `tunel-config.bat` y configura:

```bat
set "NGROK_DOMAIN=tu-demo.ngrok-free.app"
```

El dominio va **sin `https://`**. En `PUBLIC_FRONTEND_ORIGIN` sí debe llevarlo.

---

## 3. Volver a levantarlo cada día

Cuando ya completaste la preparación inicial:

1. Abre Docker Desktop y espera a que esté listo.
2. Desde la raíz ejecuta:

```powershell
.\iniciar-demo.bat
```

También puedes hacer **doble clic** en el archivo.

El lanzador:

- Verifica y levanta PostgreSQL.
- Aplica las migraciones pendientes.
- Abre API, worker y frontend unificado en ventanas separadas.
- Intenta abrir ngrok si está instalado.

**No necesitas repetir** `npm ci`, la semilla, la creación del administrador ni la generación de claves en cada arranque.

Ten en cuenta:

- **No mezcles** el arranque automático con el manual: duplicarías procesos y puertos.
- El lanzador **no configura Brevo**, **no crea el administrador**, **no ejecuta la semilla** y **no actualiza `PUBLIC_FRONTEND_ORIGIN`**.
- Si ngrok cambia de URL, corrige `PUBLIC_FRONTEND_ORIGIN` y reinicia API y worker.
- Mantén abiertas las ventanas de los servicios mientras uses el sistema.

---

## 4. Abrir el sistema

| Uso | En la computadora anfitriona | Desde teléfono u otro equipo |
| --- | --- | --- |
| Inicio | `http://localhost:5173` | `https://TU-DOMINIO-NGROK` |
| Menú del cliente | `http://localhost:5173/cliente/menu` | `https://TU-DOMINIO-NGROK/cliente/menu` |
| Acceso de personal | `http://localhost:5173/terminal` | `https://TU-DOMINIO-NGROK/terminal` |
| Estado de la API | `http://localhost:3000/api/v1/health` | No se expone |

Sustituye `TU-DOMINIO-NGROK` por el dominio real. En el teléfono, **nunca escribas `localhost`**: apunta al propio teléfono.

- La computadora anfitriona debe seguir encendida, sin suspensión, con Docker, API, worker, frontend y ngrok activos.
- Si se cierra el túnel, el enlace externo deja de funcionar.
- Si aparece la advertencia del plan gratuito de ngrok, pulsa **Visit Site**.

### Varios usuarios en la misma computadora

Las pestañas del mismo navegador comparten cookies. Para mostrar cliente, caja, cocina y administración a la vez:

- Crea **perfiles de navegador separados**, uno por usuario.
- O usa ventanas de incógnito separadas, comprobando que no compartan sesión.
- No uses la misma sesión para cliente, caja y cocina al mismo tiempo.

### Escanear el QR desde el iPad

La cámara solo funciona en contexto seguro: `https://` o `localhost`. El túnel de ngrok proporciona HTTPS; una IP local `http://192.168...` no habilita la cámara.

1. Como cliente, crea un pedido en efectivo y conserva el QR de cobro.
2. En el iPad, entra a `/terminal` como cajero.
3. Abre el POS y el lector de QR.
4. Pulsa **Abrir cámara** y permite el acceso cuando Safari lo solicite.
5. Si la cámara falla, usa la entrada manual del código o del token.

El QR de registro del ticket solo funciona si `PUBLIC_FRONTEND_ORIGIN` es la URL pública de ngrok, nunca `localhost`.

---

## 5. Correo real con Brevo (opcional)

El catálogo y la operación local funcionan sin correo, pero la verificación y la recuperación de NIP necesitan Brevo **y el worker activo**.

1. Verifica el remitente en Brevo.
2. Crea una API key transaccional.
3. Completa en `backend/.env`:

   ```dotenv
   BREVO_API_KEY=TU_CLAVE_PRIVADA
   MAIL_FROM=remitente-verificado@ejemplo.com
   MAIL_FROM_NAME=Coffee's POS
   ```

4. Confirma que `OUTBOX_ENCRYPTION_KEY` y `OUTBOX_KEY_VERSION` estén configuradas.
5. Reinicia API y worker.
6. Desde `backend/`, prueba un envío a un buzón que controles:

   ```powershell
   npm.cmd run mail:test -- destinatario@ejemplo.com
   ```

Se usa la API HTTPS de Brevo, no SMTP comercial. Un envío aceptado no garantiza llegada inmediata: revisa buzón, spam y el panel del proveedor. Si Brevo rechaza la IP, revisa la autorización de IP en tu cuenta. Comprueba también remitente, permisos de la clave y cuota disponible.

---

## 6. Comprobar antes de presentar

- [ ] Docker, API, worker y Vite funcionan sin errores.
- [ ] La API responde en `/api/v1/health` y la aplicación carga.
- [ ] El administrador inicia sesión; hay personal preparado para caja y cocina.
- [ ] La caja del cajero está abierta antes de tomar órdenes o cobrar.
- [ ] El cliente crea una orden CASH y muestra el QR de pago.
- [ ] Caja escanea o carga ese QR y confirma el efectivo. Escanear no equivale a pagar.
- [ ] El ticket se visualiza y la impresión se probó con el equipo real.
- [ ] El QR de registro abre el origen público correcto y un ticket elegible permite el alta.
- [ ] Brevo entrega un correo real y el enlace abre desde el dispositivo de demostración.
- [ ] En el iPad se usa HTTPS y Safari tiene permiso de cámara.

Recorrido detallado de la demo: [DEMO-LOCAL.md](DEMO-LOCAL.md).

---

## 7. Apagar sin perder datos

1. Detén ngrok con `Ctrl+C`.
2. Detén frontend, worker y API con `Ctrl+C` en sus terminales.
3. Desde `backend/`, detén PostgreSQL:

   ```powershell
   npm.cmd run db:stop
   ```

Este comando **conserva el volumen de datos**.

**No uses** `docker compose down -v`, resets de Prisma ni borres `.env.docker`: podrías perder datos o las credenciales que necesita el volumen existente.

---

## 8. Problemas frecuentes

| Problema | Qué revisar |
| --- | --- |
| `npm.ps1` bloqueado | Usa `npm.cmd` como en esta guía; no relajes la política de PowerShell. |
| Docker no responde | Abre Docker Desktop, espera y comprueba `docker version`. |
| API no inicia | Revisa el error, claves incompletas, migraciones y el puerto 3000. No compartas `.env`. |
| Catálogo vacío | Comprueba que aplicaste la semilla y que API y semilla usan la misma `.env.docker`. |
| Login no disponible | Comprueba claves de auth, API activa y que el administrador exista en la base correcta. |
| Error 503 en QR o cobro de invitado | Revisa `TICKET_ENCRYPTION_KEY` y su versión; reinicia la API. |
| Correo pendiente | Revisa worker, clave de outbox, remitente, API key y entrega en Brevo. |
| ngrok dice agente obsoleto | Instala una versión actual y vuelve a abrir la terminal. |
| ngrok no encuentra el servicio | Confirma que Vite escucha en 5173, no en otro puerto. |
| iPad no abre el enlace | Mantén PC encendida, túnel activo e Internet; usa la URL HTTPS actual. |
| Vite bloquea el host | Usa un dominio ngrok permitido o define `VITE_ALLOWED_HOSTS`; no abras todos los hosts. |
| Cámara no abre | Usa HTTPS, concede permiso a Safari y verifica que otra app no ocupe la cámara. |
| QR o correo apunta a localhost | Ajusta `PUBLIC_FRONTEND_ORIGIN`, reinicia API y worker y genera un enlace nuevo. |
| Página en blanco tras editar | Revisa la consola del navegador y la terminal de Vite; reinicia Vite si retuvo módulos y recarga. |
| Orden vencida no pasa a preparación | Es esperado: no se cobra una orden vencida. Revisa su estado; no alteres fechas en la base. |

---

## 9. Pruebas de desarrollo (opcional)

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

`npm test` no ejecuta las integraciones de base de datos. El runner de integración requiere PostgreSQL local y crea bases temporales aisladas; no le proporciones una base con datos reales.

Desde `frontend/unified/`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run build
```

Para E2E, confirma que Vite esté disponible en 5173. Estas pruebas no certifican impresión térmica ni permisos reales de cámara en iPad.

---

## Seguridad y alcance

- No hagas commit de `.env`, `.env.docker`, claves de Brevo ni tokens de ngrok.
- No compartas enlaces con tokens de clientes ni capturas de sesión.
- El túnel hace accesible la app por Internet: úsalo solo durante la demostración y ciérralo al terminar.
- Esta guía describe un entorno local de desarrollo/demostración. No publica un servicio permanente ni habilita Stripe real.
- Cloudinary es opcional y requiere configuración independiente.
