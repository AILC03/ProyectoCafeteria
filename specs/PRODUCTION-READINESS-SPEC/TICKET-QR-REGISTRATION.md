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
3. Llama a `POST /api/v1/customer-registration/ticket/validate` para que el backend confirme que el ticket sigue vigente y elegible.
4. Solo si la validación responde `200`, muestra el formulario de nombre, teléfono y NIP. El token no aparece en ningún campo.
5. Al registrar, redirige a `/cliente/menu` con un aviso de éxito o de fallo; el token se elimina de la memoria al completar el alta.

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

## Reimpresión administrativa

- `GET /api/v1/admin/orders/{id}/ticket` resuelve la venta de una orden y exige ADMINISTRADOR.
- La respuesta reutiliza el ticket protegido, pero fuerza `registration: null`: no expone QR ni token de alta en Administración.
- El detalle de Administración → Pedidos permite **Ver ticket** y **Imprimir ticket** sin cobrar ni modificar estados.
- El ticket se obtiene en una llamada de solo lectura; no reemite tokens ni cambia el registro del cliente.

## Confirmación de venta en POS

Transcurrido el cobro, el POS muestra un modal breve:

- “Compra confirmada”.
- Total y cambio.
- Botón **Ver ticket**, que abre el comprobante completo con su QR.
- Dentro del ticket, **Imprimir ticket**.
- Botón **Aceptar**, único camino que cierra el modal y limpia la orden y el borrador local.

El modal no se cierra con Escape ni pulsando fuera, para evitar perder el ticket por un toque accidental en móvil. Aceptar es obligatorio para liberar la orden.

## Contrato y compatibilidad

- `backend/docs/api/openapi.yaml` actualiza la descripción, el ejemplo y el patrón de `qrPayload`.
- Agrega `POST /api/v1/customer-registration/ticket/validate`: valida sin consumir el token y sin crear cuenta.
- El frontend no muestra campo de token; solo recibe acceso al formulario después de la validación del backend.
- Al confirmar el alta, redirige a `/cliente/menu` con el resultado; un fallo también muestra el mensaje del backend.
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
