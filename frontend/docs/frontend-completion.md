# Estado de completitud del frontend y límites operativos

> **Documento histórico de las apps legadas.** Este corte (2026-11-18) describe
> `frontend/clientes/` y `frontend/empleados/`. El estado vigente es
> `frontend/unified/`; consultar el [índice](README.md) y el
> [registro de unificación](specs/frontend-unification/FRONTEND-UNIFICATION-STATUS.md).

Corte al **2026-11-18** frente al contrato [OpenAPI 0.11.0](../../backend/docs/api/openapi.yaml)
(`FIN-01`) y las guías en `backend/docs/`. Este documento separa lo que ya funciona conectado a la
API real de lo que opera con respaldo local o permanece pendiente de implementación en interfaz.

## Resumen por bloque funcional

| Bloque | Aplicación | Implementado y conectado a API | Limitaciones / pendiente real |
| --- | --- | --- | --- |
| Catálogo público | Ambas | Lectura de categorías, productos y opciones (`/categories`, `/products`, `/products/{id}/options`) | Falta paginación con cursor (pide `limit=100`); `ProductModal` no bloquea envío si faltan selecciones mínimas o se excede el máximo; `OrderingWorkspace` no abre opciones al agregar al ticket POS |
| Autenticación cliente | `clientes` | Login con teléfono o número `C` + NIP (`POST /auth/login/customer`), bootstrap CSRF, consulta de perfil (`GET /customers/me`) y logout | Sin renovación silenciosa (`POST /auth/refresh`); sin flujo `mustChangePin` (`PATCH /auth/pin`); sin verificación de correo ni recuperación de NIP |
| Autenticación personal | `empleados` | Login por username/contraseña (`POST /auth/login/staff`), validaciones de longitud 8–24 y logout | Guarda contraseña en `localStorage` para auto-login en `401` en vez de usar `/auth/refresh`; `AdminAuthModal` realiza login real como admin (cambia cookie de sesión activa); falta `PATCH /auth/password` |
| Registro por QR | `clientes` | Formulario en `AuthPage.tsx` conectado a `POST /customer-registration/ticket` | Login automático inmediatamente después del registro (el backend exige login explícito, funciona al hacer segundo POST); falta lectura de QR por cámara y validación de errores por código específico |
| Órdenes móviles | `clientes` | Creación `POST /orders` para invitado y `CLIENTE`, envío de `includeCashQr` / `includeCheckoutToken`, folio y total del backend | `Idempotency-Key` se genera nuevo en cada intento (no reutiliza clave en fallo de red); `pickupType` (`aqui`/`llevar`) no existe en backend y solo queda en memoria local; cálculo visual local previo no valida tope `9999900` centavos ni 50 líneas |
| Órdenes de caja y cobro | `empleados` | `POST /cashier/orders` y `POST /payments/cash` con apertura automática de caja si falta sesión | Aplica `+16% IVA` local en pantalla distinto al total real del backend; no soporta opciones de producto en caja; no permite buscar ni asociar cliente (`POST /cashier/customers/search`, `PATCH /cashier/orders/{id}/customer`); `Tarjeta` y `Transferencia` solo guardan en `localStorage` |
| Caja y ventas | `empleados` | Apertura/cierre/consulta de caja (`ShiftWorkspace`), listado y resumen de ventas (`HistoryWorkspace`, `GET /sales`, `GET /sales/summary`) | No soporta `exceptionalCloseReason` cuando un admin cierra caja ajena; resumen de `ShiftWorkspace` falla en los campos esperados del DTO (`totalCents` vs suma real de métodos); `HistoryWorkspace` no usa paginación cursor ni selector de fechas |
| QR de efectivo (`CASH-03`) | Ambas | Solicitud `includeCashQr: true` en móvil y escaneo/cobro por token en `ScanQrModal.jsx` (`scan-cash-qr` + `/payments/cash`) | `OrderConfirmationModal` muestra el token en texto plano sin renderizar imagen QR (`cafeteria:cash:<token>`); `ScanQrModal` solo acepta pegado manual sin cámara; falta botón de emisión/reimpresión QR en caja (`POST /cashier/orders/{id}/cash-qr`) |
| Cocina / Barista (`KDS`) | `empleados` | Polling cada 8 s a `GET /preparation/orders`, consulta de ítems vía `GET /orders/{id}` y transición con `POST /orders/{id}/ready` | Lee `opt.optionName` en lugar de `opt.valueName` (las personalizaciones salen en blanco); no muestra error si falla `GET /orders/{id}`; no permite filtrar o separar pedidos de salón/para llevar desde backend |
| Tickets (`TKT-01/02`) | Ambas | Vista e impresión térmica 80mm/58mm en `ReceiptModal.jsx` | **Desajuste crítico:** `App.jsx` llama a `POST /sales/{id}/ticket-access` (`TKT-02`) en vez de `GET /sales/{id}/ticket` (`CASH-02`) para el código de registro de cliente; no existe pantalla para visualizar `GET /guest-ticket` ni botón para ver ticket propio (`GET /customers/me/orders/{id}/ticket`) |
| Clientes, favoritos y repetición | `clientes` | Edición de nombre (`PATCH /customers/me`), alta/baja de favoritos (`PUT/DELETE /customers/me/favorites/{id}`) | `OrderHistoryModal` sigue desconectado (usa `localStorage`); falta cambio de teléfono con NIP; falta UI de `repeat-preview` con advertencias; favoritos permiten clic en modo invitado sin persistir |
| Administración | `empleados` | CRUD básico de categorías y productos, toggle de disponibilidad, alta y edición/baja lógica de empleados | Falta CRUD de `option-groups`, `option-values` y `products/{id}/configuration`; falta carga firmada de imágenes Cloudinary; falta edición administrativa de clientes y reset presencial de NIP; el rol `GERENTE` existe solo en frontend |
| Stripe y correo | `clientes` | Botón selector `STRIPE` al crear orden y petición `includeCheckoutToken` para invitado | No llama a `POST /orders/{id}/checkout`, no redirige a Checkout ni maneja `/pago/retorno`; formulario de correo en confirmación es puramente cosmético |

## Reglas operativas vigentes para el frontend

1. **Stripe no está habilitado para uso operativo**: Aunque la API define `POST /orders/{id}/checkout`, el backend mantiene Stripe deshabilitado en servidor/worker (`503`) hasta completar revisión y pruebas externas. No habilitar flujo de pago real con tarjeta en producción hasta recibir confirmación de backend.
2. **Cloudinary simulado en backend**: Las rutas `/admin/products/{id}/image-upload` y `/image` devuelven `503` sin credenciales reales configuradas. La UI administrativa aún no implementa el selector de archivos ni el flujo de dos pasos.
3. **No depender de `localStorage` como fuente de verdad**: Los respaldos en `taffy_*` y `coffees_*` sirven para tolerar desarrollo sin API, pero pueden ocultar errores HTTP (por ejemplo, en `ShiftWorkspace` o `HistoryWorkspace` donde un error silencioso muestra datos vacíos o locales).

Referencias: [brechas FE-GAP-01](tasks/FE-GAP-01-integration-audit.md), [cobertura de endpoints](api/endpoints-coverage.md), [operación y límites backend](../../backend/docs/backend-completion.md).
