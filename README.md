# Coffee's POS — Sistema de cafetería

Aplicación para pedidos de clientes y operación de una cafetería: catálogo personalizable, carrito, cobro en efectivo, tickets, preparación y administración.

## Empezar

1. Sigue la **[Guía de instalación y ejecución local](GUIA-INICIO-LOCAL.md)** para preparar el equipo desde cero.
2. Una vez configurado, ejecuta desde la raíz en PowerShell:

   ```powershell
   .\iniciar-demo.bat
   ```

3. Abre `http://localhost:5173`.

El lanzador requiere dependencias y configuración previas. No instala Node.js ni crea el primer administrador.

## Acceder desde la web o un teléfono

**No necesitas la aplicación de escritorio ni ejecutar comandos en cada dispositivo.** La computadora anfitriona mantiene los servicios encendidos; los demás usuarios solo abren un enlace en su navegador.

| Dispositivo | Cómo entrar |
| --- | --- |
| Navegador de la computadora anfitriona | Abre `http://localhost:5173` en Chrome, Edge o Firefox. |
| Teléfono, iPad u otra computadora | Abre la URL HTTPS que muestra ngrok, por ejemplo `https://tu-demo.ngrok-free.dev`, en Safari o Chrome. |
| Cliente | Añade `/cliente/menu` al origen que estés usando. |
| Personal de cafetería | Añade `/terminal`; es el área web de caja/cocina, no una consola de comandos. |

La preparación con comandos se realiza **solo en la computadora anfitriona**. Para el uso diario también puedes abrir `iniciar-demo.bat` con doble clic. En el teléfono no se instala Node.js, Docker ni ngrok.

El acceso desde Internet depende de que la computadora y el túnel sigan activos; todavía no es una web alojada permanentemente. Consulta [Acceso desde navegador y dispositivos](GUIA-INICIO-LOCAL.md#usar-el-sistema-desde-la-web-o-un-teléfono).

## Funcionalidades

- **Clientes:** menú, personalizaciones, favoritos, carrito, pedidos anteriores y repetición con precios actuales.
- **Caja:** apertura/cierre de turno, lectura del QR del cliente, cobro CASH y tickets imprimibles.
- **Preparación:** consulta de pedidos pagados y actualización a LISTO.
- **Administración:** catálogo, categorías, opciones, personal, clientes y consultas de pedidos/ventas.
- **Registro con ticket:** alta de cliente a partir de una compra de invitado pagada y elegible.
- **Correo:** verificación y recuperación de NIP mediante Brevo y un worker separado.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `backend/` | API Express/TypeScript, Prisma, migraciones y worker |
| `frontend/unified/` | Interfaz React/Vite para cliente y terminal; envoltorio Electron opcional |
| `iniciar-demo.bat` | Arranque local de PostgreSQL, API, worker, frontend y ngrok si está disponible |
| `DEMO-LOCAL.md` | Recorrido de demostración con correo, tickets, QR e iPad |
| `PRODUCTION-READINESS-SPEC/` | Investigación y documentación del despliegue futuro |

## Tecnologías y requisitos

Node.js **22.13 o posterior dentro de la rama 22**, npm, Docker Desktop con Docker Compose y navegador actualizado. PostgreSQL local se ejecuta en Docker. Brevo y ngrok requieren sus propias cuentas para correo real y acceso HTTPS desde otros dispositivos.

## Direcciones locales

| Servicio | Dirección |
| --- | --- |
| Aplicación | `http://localhost:5173` |
| Cliente | `http://localhost:5173/cliente/menu` |
| Terminal | `http://localhost:5173/terminal` |
| Estado de la API | `http://localhost:3000/api/v1/health` |
| PostgreSQL Docker | `127.0.0.1:55432` |

El frontend reenvía `/api/v1` a la API. Para acceso externo se expone **solo el puerto 5173** mediante ngrok.

## Verificación de desarrollo

Desde `backend/`: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run test:integration` y `npm.cmd run api:validate`.

Desde `frontend/unified/`: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run test:e2e`.

Consulta los requisitos de las pruebas y los comandos completos en la [guía local](GUIA-INICIO-LOCAL.md).

## Seguridad y alcance actual

- Preparado para desarrollo y demostración local con **datos sintéticos y efectivo**. No equivale a un despliegue productivo.
- Stripe real no está habilitado en el arranque actual. Cloudinary es opcional y necesita configuración independiente.
- No hay contraseñas universales. El primer administrador se crea interactivamente.
- No publiques archivos `.env`, claves de Brevo, tokens de ngrok ni enlaces con tokens de clientes.
- El túnel hace accesible la aplicación por Internet: úsalo solo durante la demostración y ciérralo al terminar.

## Documentación

- [Preparación y arranque local](GUIA-INICIO-LOCAL.md)
- [Recorrido de demostración](DEMO-LOCAL.md)
- [Integración frontend/API](backend/docs/frontend-integration.md)
- [Contrato OpenAPI](backend/docs/api/openapi.yaml)
- [Flujo de trabajo del backend](backend/docs/workflow/README.md)
