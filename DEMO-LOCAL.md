# Demo local — Brevo, ngrok e iPad

Esta guía sustituye temporalmente la publicación remota. El objetivo es mostrar el sistema desde una computadora y probar la cámara desde un iPad mediante HTTPS.

## 1. Requisitos

- Node.js 22 (`>=22.13 <23`).
- Docker Desktop y PostgreSQL local.
- Cuenta gratuita de Brevo con un remitente verificado.
- ngrok instalado y una cuenta gratuita para el túnel HTTPS.
- iPad con Safari en la misma red o con acceso a Internet.

## 2. Configurar Brevo

1. Crea una cuenta en Brevo y verifica el correo que usarás como remitente.
2. En Brevo, crea una **API key** transaccional.
3. En `backend/.env`, configura sin subir el archivo al repositorio:

```dotenv
BREVO_API_KEY=tu-api-key
MAIL_FROM=tu-correo-verificado@ejemplo.com
MAIL_FROM_NAME=Coffee's POS
```

4. Genera una clave exclusiva para la cola de correo. En PowerShell:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLower()
```

Copia el resultado en:

```dotenv
OUTBOX_ENCRYPTION_KEY=la-clave-generada
OUTBOX_KEY_VERSION=v1
```

5. Si aún no existen las claves de autenticación, desde `backend/`:

```powershell
npm.cmd run auth:setup
```

6. Verifica el envío real:

```powershell
cd backend
npm.cmd run mail:test -- tu-correo@ejemplo.com
```

El comando no imprime la API key. Si Brevo rechaza el envío, revisa que el remitente esté verificado y que la API key tenga permisos transaccionales. La API devuelve `503` en las solicitudes de correo mientras falten `OUTBOX_ENCRYPTION_KEY` o `MAIL_FROM`.

## 3. Arrancar la demo

Desde la raíz:

```bat
iniciar-demo.bat
```

El lanzador prepara PostgreSQL, aplica migraciones, inicia backend, worker y frontend unificado. También abre ngrok si está instalado.

Arranque manual equivalente:

```powershell
cd backend
npm.cmd run db:up
npx.cmd prisma migrate deploy
npm.cmd run dev
```

En otra terminal:

```powershell
cd backend
npm.cmd run worker
```

En otra:

```powershell
cd frontend/unified
npm.cmd run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:3000/api/v1/health`

El worker es necesario para que se envíen los correos y expiren pedidos. Si se detiene, los mensajes quedan en cola.

## 4. Túnel HTTPS para iPad

Con ngrok instalado:

```powershell
ngrok config add-authtoken TU_TOKEN
ngrok http 5173
```

Copia la URL `https://...` que muestra ngrok y ábrela en Safari del iPad.

También puedes usar un dominio fijo gratuito de ngrok. Crea `tunel-config.bat` en la raíz a partir de `tunel-config.example.bat`:

```bat
set "NGROK_DOMAIN=tu-demo.ngrok-free.app"
```

El lanzador lo usará automáticamente.

### Por qué se expone solo el puerto 5173

Vite reenvía `/api/v1` al backend local en `http://localhost:3000`. El navegador y el iPad solo hablan con el origen HTTPS de ngrok; así las cookies y CSRF se mantienen en el mismo origen. No expongas el puerto 3000 por separado.

La configuración de Vite ya permite los dominios `*.ngrok-free.app` y `*.ngrok.app`. Si usas otro dominio, define:

```dotenv
VITE_ALLOWED_HOSTS=tu-dominio.example.com
```

### Enlaces de correo desde iPad

Los correos se construyen con `FRONTEND_ORIGIN`. Si vas a abrir el enlace desde el iPad, ese valor debe ser la URL de ngrok, no `localhost`. Con un dominio fijo de ngrok:

`backend/.env`:

```dotenv
FRONTEND_ORIGIN=https://tu-demo.ngrok-free.app
```

`frontend/unified/.env.local`:

```dotenv
VITE_API_PROXY_ORIGIN=https://tu-demo.ngrok-free.app
VITE_API_PROXY_REFERER=https://tu-demo.ngrok-free.app/
```

Reinicia backend y Vite después de cambiarlos. El proxy sigue enviando `/api/v1` al backend local, pero conserva el origen HTTPS correcto para CSRF y para los enlaces. Si solo probarás el correo en la computadora, puedes dejar `http://localhost:5173`.

## 5. Demostrar el flujo de correo

1. Inicia sesión como cliente.
2. Entra a **Cuenta → Correo de recuperación**.
3. Escribe el correo verificado en Brevo y guarda.
4. Abre el enlace recibido; se abre `/cliente/verificar-correo` y el token se borra de la barra de direcciones.
5. Cierra sesión y entra a **Recuperar NIP**.
6. Solicita el enlace con el teléfono o número de cliente.
7. Abre el correo, define un NIP nuevo y confirma.

El enlace es de un solo uso y vence en 30 minutos. No compartas ni reenvíes los correos de prueba.

## 6. Demostrar la cámara en iPad

1. Como cliente, crea un pedido en efectivo y conserva el QR de cobro.
2. En el iPad, entra a la terminal como cajero.
3. Abre el POS y el lector de QR.
4. Pulsa **Abrir cámara** y permite el acceso cuando Safari lo solicite.
5. Apunta al QR del pedido.
6. Si la cámara no está disponible, usa la entrada manual con el código completo o el token de 43 caracteres.

La cámara solo funciona en contexto seguro: `https://` o `localhost`. El túnel de ngrok proporciona HTTPS; la IP local `http://192.168...` no habilita la cámara.

## 7. Varios usuarios en la misma computadora

Las pestañas del mismo navegador comparten cookies. Para mostrar cliente, caja, cocina y administración a la vez:

- Crea **perfiles separados de Chrome/Edge**, uno por usuario.
- O usa ventanas de incógnito separadas, comprobando que no compartan sesión.
- Electron puede usarse como una sesión de terminal adicional.

## 8. Problemas frecuentes

| Síntoma | Comprobación |
| --- | --- |
| El correo no llega | Ejecuta `npm run mail:test`, revisa spam, remitente verificado y cuota de 300/día. |
| El enlace dice vencido | Solicita uno nuevo; los tokens son de un uso y 30 minutos. |
| El iPad no abre la URL | Confirma que ngrok sigue activo y que copiaste la URL HTTPS completa. |
| ngrok muestra una advertencia | Es la página intermedia del plan gratuito; pulsa «Visit Site». |
| Vite bloquea el host | Define `VITE_ALLOWED_HOSTS` o usa un dominio `*.ngrok-free.app`. |
| La cámara no abre | Usa HTTPS, concede permiso a Safari y revisa que no esté bloqueada por el dispositivo. |
| El cajero no puede cobrar | Verifica que su caja esté abierta y que el worker/backend estén activos. |

## 9. Seguridad y cierre

- No versionar `backend/.env`, claves de Brevo, tokens de ngrok ni capturas con sesión.
- La URL de ngrok es temporal; ciérrala al terminar.
- Los datos de la demo son sintéticos.
- No usar esta configuración para ventas reales ni exponerla de forma permanente.
