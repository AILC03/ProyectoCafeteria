<div align="center">

# Coffee's POS

**Sistema de pedidos y punto de venta para cafeterías.**

<img src="https://img.shields.io/badge/React-087EA4?style=flat-square&logo=react&logoColor=white" alt="React">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Express-404040?style=flat-square&logo=express&logoColor=white" alt="Express">
<img src="https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma">
<img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
<img src="https://img.shields.io/badge/Demo%20local-795548?style=flat-square" alt="Demo local">

[Funcionalidades](#funcionalidades) · [Instalación](#empezar) · [Arquitectura](#estructura) · [Documentación](#documentación)

</div>

---

## Acerca del proyecto

Aplicación para pedidos de clientes y operación de una cafetería: catálogo personalizable, carrito, cobro en efectivo, tickets, preparación y administración.

> [!NOTE]
> Demostración local con datos sintéticos y pagos en efectivo. No es un despliegue productivo; Stripe real aún no está habilitado.

## Funcionalidades

- **Clientes:** menú, personalizaciones, favoritos, carrito, pedidos anteriores y repetición con precios actuales.
- **Caja:** apertura/cierre de turno, lectura del QR del cliente, cobro CASH y tickets imprimibles.
- **Preparación:** consulta de pedidos pagados y actualización a LISTO.
- **Administración:** catálogo, categorías, opciones, personal, clientes y consultas de pedidos/ventas.
- **Registro con ticket:** alta de cliente a partir de una compra de invitado pagada y elegible.
- **Correo:** verificación y recuperación de NIP mediante Brevo y un worker separado.

## Flujo de operación

```mermaid
flowchart LR
  A[Cliente: menú y carrito] --> B[Pedido y QR]
  B --> C[Caja: cobro]
  C --> D[Preparación]
  D --> E[Pedido listo]
```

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

El acceso desde Internet depende de que la computadora y el túnel sigan activos; todavía no es una web alojada permanentemente. Consulta [Abrir el sistema](GUIA-INICIO-LOCAL.md#4-abrir-el-sistema).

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
