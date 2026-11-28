# Registro por QR del ticket — decisión para producción

- Fecha: 2026-11-28.
- Estado: implementado localmente y verificado en pruebas automatizadas; prueba física pendiente.
- Alcance: sustituye el contenido del QR de registro de invitado para que pueda abrirse desde un teléfono o iPad.
- No modifica las reglas de negocio: sigue siendo un alta exclusiva por compra pagada, token de un uso y 24 horas.

## Problema anterior

El ticket mostraba un QR con:

```text
cafeteria:register:<token>
```

Ese texto no es una URL. Al escanearlo, la cámara del iPad no abría el formulario `/cliente/registro-ticket`; solo permitía pegar el código manualmente.

## Comportamiento nuevo

`GET /api/v1/sales/{id}/ticket` devuelve ahora:

```json
{
  "registration": {
    "purpose": "CUSTOMER_REGISTRATION",
    "token": "<43 caracteres>",
    "qrPayload": "https://app.example.com/cliente/registro-ticket#token=<43 caracteres>",
    "expiresAt": "..."
  }
}
```

El QR contiene la URL completa. Al abrirla:

1. El frontend toma `token` del fragmento `#token=`.
2. Borra el fragmento con `history.replaceState`, sin recargar ni enviarlo al servidor.
3. El usuario completa nombre, teléfono y NIP.
4. El backend valida compra pagada, vigencia, uso único, teléfono y coherencia transaccional.

El prefijo antiguo `cafeteria:register:` se sigue aceptando al pegar manualmente para no romper tickets ya impresos. El QR nuevo no lo usa.

## Configuración

Se agregó `PUBLIC_FRONTEND_ORIGIN`:

```dotenv
# Origen para CSRF y proxy local
FRONTEND_ORIGIN=http://localhost:5173

# Origen público que aparece en QR y correos
PUBLIC_FRONTEND_ORIGIN=https://app.example.com
```

- Si `PUBLIC_FRONTEND_ORIGIN` no existe, se usa `FRONTEND_ORIGIN`.
- En producción debe ser una URL **HTTPS estable**, nunca `localhost` ni una URL temporal de túnel.
- `FRONTEND_ORIGIN` sigue validando CSRF y CORS; no debe confundirse con el origen público.
- En la demo con ngrok, `PUBLIC_FRONTEND_ORIGIN` es la URL `https://...ngrok-free.dev`; al cambiar el túnel hay que actualizarla y reiniciar backend/worker.
- El QR se genera con el origen configurado en el backend. Cambiar el dominio exige regenerar o reimprimir tickets; un ticket ya impreso conserva la URL anterior.

## Seguridad

- El token viaja en el **fragmento**, que el navegador no envía al servidor.
- El frontend lo captura, limpia la barra de direcciones y no lo guarda en `localStorage`, `sessionStorage`, logs ni analítica.
- Sigue siendo de un solo uso y vence a las 24 horas del pago.
- Solo aplica a ventas de invitado pagadas; no crea sesión automática ni acceso público al estado del pedido.
- El QR no es un QR de pago: escanearlo no cobra ni envía a preparación.
- La URL no debe incluir credenciales, query adicional ni parámetros de seguimiento.
- No registrar la URL completa ni el token en logs de acceso si se configuran logs de proxy.

## Contrato y compatibilidad

- `backend/docs/api/openapi.yaml` actualiza la descripción, el ejemplo y el patrón de `qrPayload`.
- El frontend valida que `qrPayload` sea una URL HTTP(S) con ruta `/cliente/registro-ticket`, sin query y con `#token=<token>`.
- Un cliente antiguo que espere el prefijo `cafeteria:register:` debe actualizarse; el backend ya no lo produce.
- El endpoint de alta `POST /api/v1/customer-registration/ticket` no cambia.

## Verificación esperada

- [x] Prueba unitaria de extracción de token desde URL y fragmento.
- [x] Prueba E2E de prellenado desde `#token=` y limpieza de la URL.
- [x] Pruebas de contrato frontend para una URL válida.
- [ ] Prueba física: imprimir ticket, escanear con iPad, completar el alta y comprobar que el token no queda en la URL.
- [ ] Probar ticket vencido, ya utilizado y compra no elegible.
- [ ] Verificar que reimprimir no renueva ni consume el token.

## Pendientes para producción

1. Definir el dominio HTTPS definitivo y actualizar `PUBLIC_FRONTEND_ORIGIN` antes de imprimir tickets reales.
2. Añadir la URL pública a la configuración de despliegue y al procedimiento de rotación de dominio.
3. Revisar `Referrer-Policy: no-referrer` y la política de logs del proxy para no filtrar rutas con fragmentos.
4. Probar impresión térmica y lectura con la cámara del dispositivo objetivo.
5. Documentar que un ticket impreso con un dominio antiguo debe reimprimirse tras un cambio de dominio.
6. Revisar si el frontend debe mostrar un texto alternativo con la URL corta o instrucciones de escaneo, sin exponer el token completo.
