# RD-00A — Referencia visual e inventario

- **Task:** RD-00A (SPEC-FE-REDESIGN-001).
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Commit base de la task:** `4f64f44` (spec, plan y tasks).
- **Estado:** referencia redactada; pendiente de revisión independiente y aceptación del responsable.
- **Naturaleza:** documento de referencia. No es UI implementada ni evidencia de aceptación visual.

## 1. Dirección aprobada

**Comanda / barra.** La identidad se construye desde la comanda y el ticket de barra, no desde una plantilla de dashboard. Dos modos hermanados:

- **Cliente:** menú de barra, móvil primero, tipografía como soporte cuando no hay imagen.
- **Operación:** comanda, *pass* de cocina, caja y administración con densidad controlada.

La especificación normativa es [spec.md](../spec.md); este documento fija la referencia de composición y los criterios para comparar la implementación.

## 2. Sistema de referencia

### 2.1 Color

| Token | Hex | Rol |
| --- | --- | --- |
| `--ink` | `#141815` | Texto principal, superficies operativas oscuras |
| `--canvas` | `#EEF0EA` | Fondo de terminal y administración |
| `--surface` | `#FFFFFF` | Paneles, filas y formularios |
| `--line` | `#D8DED9` | Bordes, separadores y ejes |
| `--signal` | `#E4572E` | Acción principal, foco y atención |
| `--bar` | `#143D2E` | Identidad de cliente y cabecera de menú |
| `--honey` | `#E9B44C` | Acento secundario y estado «listo» |
| `--ticket` | `#F7F5EF` | Solo comanda, ticket e impresión |
| `--success` | `#1F7A5A` | Confirmado |
| `--warning` | `#B45309` | Pendiente o precaución |
| `--danger` | `#B42318` | Error o bloqueo |

Reglas de uso:

- Una sola señal naranja visible por pantalla.
- El verde de barra no se mezcla con naranja en la misma superficie.
- El papel cálido se reserva a comanda/ticket.
- Los estados llevan texto, icono o sello además de color.

### 2.2 Tipografía

- **Archivo variable:** interfaz y titulares; peso 800 y ancho 110 en display, 400–500 en cuerpo.
- **Spline Sans Mono:** precios, folios, tiempos, cantidades y datos tabulares.
- Carga local `.woff2`, sin Google Fonts ni CDN.
- Escala: 56/32/24/18/15/13/11 px; line-height 1.05–1.55; línea menor a 80 caracteres.
- Cifras tabulares en mono.

### 2.3 Espaciado y forma

- Base 4 px: 8, 12, 16, 24, 32, 48.
- Radios: 8 inputs, 12 filas/tarjetas, 16 paneles, 999 solo estados.
- Una elevación suave para comanda flotante y modales.
- Grid de 12 columnas; terminal 1440 px, administración 1200 px, cliente móvil 390 px.

### 2.4 Movimiento

- Un solo gesto: sello de la comanda al confirmar.
- Sin entradas fade-and-slide por sección ni hover animado en todas las tarjetas.
- `prefers-reduced-motion` elimina el sello y transiciones no esenciales.

## 3. Composiciones de referencia

### 3.1 POS 1280×800

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ COFFEE'S POS   ● Caja abierta · C0001    Cliente: —    [Cobrar $0]  Sesión│
├──────────────────────────────────────────────────────────────────────────┤
│ Buscar producto…            Todas  Café  Frías  Panadería        [QR]     │
├───────────────────────────────────────────────┬──────────────────────────┤
│  Americano                          $45.00  + │  COMANDA #A000012        │
│  Espresso doble con agua caliente.            │ ──────────────────────   │
│  ───────────────────────────────────────────  │  2 × Latte chico 130.00  │
│  Latte frío                         $65.00  + │  1 × Croissant    52.00  │
│  Espresso sobre hielo con leche.              │ ──────────────────────   │
│  ───────────────────────────────────────────  │  Total          $182.00  │
│  Croissant de mantequilla           $52.00  + │  [Cliente] [Efectivo]    │
│                                               │  [Crear comanda]         │
└───────────────────────────────────────────────┴──────────────────────────┘
```

Criterios de comparación:

- Una sola superficie de trabajo, no tres tarjetas superiores.
- Catálogo en filas; imagen opcional, nunca placeholder dominante.
- Comanda pegajosa, papel cálido, folio mono y estado visible.
- Acción principal cambia con el estado real.

### 3.2 Cliente 390×844

```text
┌──────────────────────────────┐
│ COFFEE'S POS      ● Abierto  │
│ Recoge en barra · 10–15 min  │
├──────────────────────────────┤
│ Menú                         │
│ [Todas] [Café] [Frías] [Pan] │
├──────────────────────────────┤
│ CAFÉ CALIENTE                │
│ Americano            $45.00  │
│ Espresso doble…         [+]  │
│ ───────────────────────────  │
│ Latte frío           $65.00  │
│ Espresso sobre hielo…   [+]  │
├──────────────────────────────┤
│ 🧾 2 productos   Ver comanda │
└──────────────────────────────┘
```

Criterios de comparación:

- Categoría como estructura, no etiqueta decorativa.
- Filas legibles a 390 px; sin rejilla de dos columnas con texto pequeño.
- Barra inferior «Tu comanda».
- Producto sin imagen resuelto por tipografía.

### 3.3 Cocina 1280×800

```text
┌──────────────────────────────────────────────────────────────┐
│ COCINA   Pendientes 4   En preparación 2        [Actualizar] │
├───────────────────┬───────────────────┬──────────────────────┤
│ PENDIENTES        │ EN PREPARACIÓN    │ LISTAS               │
│ ┌───────────────┐ │ ┌───────────────┐ │ ┌──────────────────┐ │
│ │ A000012  04:12│ │ │ A000009  01:40│ │ │ A000007  listo   │ │
│ │ 2 Latte       │ │ │ 1 Americano   │ │ │ ...              │ │
│ │ 1 Croissant   │ │ │ ...           │ │ │                  │ │
│ │ [Empezar]     │ │ │ [Marcar listo]│ │ │                  │ │
│ └───────────────┘ │ └───────────────┘ │ └──────────────────┘ │
└───────────────────┴───────────────────┴──────────────────────┘
```

Criterios: columnas por estado, tickets grandes, tiempo mono, umbrales y actualización manual explícita.

### 3.4 Administración

- Rail lateral único; sin duplicar la barra superior de secciones.
- Cabecera con título y periodo; métricas en franja, no cuatro tarjetas idénticas.
- Tablas con scroll interno; gráficas con tinta, línea y un solo acento.
- Formularios de ancho controlado y acciones primarias naranja.

### 3.5 Caja, cobro y ticket

- Caja como libro de turno; diferencia como dato principal.
- Cobro con total protagonista y cambio confirmado por API.
- Ticket cálido, mono, QR y sello; impresión sin navegación.

## 4. Matriz de estados

| Superficie | Estados mínimos |
| --- | --- |
| Terminal shell | visitante, sesión activa, sesión restringida, logout fallido |
| Bienvenida | carga, listo, error recuperable |
| Acceso personal | anónimo, enviando, inválido, sesión activa |
| POS | catálogo cargando/vacío/error, agotado, caja cerrada, comanda vacía/con líneas, personalización |
| Caja | cerrada, abierta propia, abierta ajena, cierre confirmado, error, resultado incierto |
| Cobro | pendiente, pagado con ticket, ticket fallido, resultado incierto, caja ajena |
| Ticket | CASH, STRIPE, QR válido/vencido/ausente, impresión |
| Historial | lista, vacío, error, filtros, paginación, reimpresión |
| Cocina | cola, vacío, error, transición permitida |
| Disponibilidad | disponible, agotado, confirmación, error, permisos |
| Administración | dashboard, carga/error, denegación, CRUD, CSV, paginación, resultado incierto |
| Cliente | acceso, invitado, sesión, menú vacío/error, agotado, sin imagen, nombre largo, carrito vacío/lleno, envío incierto/confirmado |
| Cuenta | perfil, historial vacío/lleno, detalle, favoritos, repetición |
| Registro ticket | formulario, usado, vencido, éxito, error |
| Transversales | landing, 404 global/área, denegación, sesión restringida, cambio de actor, Escape/foco |

## 4.1 Matriz de roles

| Rol | Superficies permitidas | Restricción que no cambia el diseño |
| --- | --- | --- |
| Visitante | landing, acceso cliente, invitado, menú, registro por ticket | sin perfil privado ni terminal operativa |
| CLIENTE | menú, personalización, carrito, cuenta, pedidos, favoritos | sin rutas ni datos de personal |
| CAJERO | POS, caja, cobro, ticket, historial, disponibilidad, cocina | sin CRUD administrativo ni personal |
| PREPARACION | cocina | sin caja, cobros ni administración |
| ADMINISTRADOR | superficies de cajero + administración | conserva permisos y separación de identidad |

La autoridad de permisos sigue siendo el backend y las guardas existentes; esta matriz es una referencia visual, no una fuente de autorización.

## 5. Matriz de evidencia

| Superficie | Viewports | Evidencia requerida |
| --- | --- | --- |
| Cliente | 390×844, 1280×800; 320 px y zoom 200 % | capturas antes/después por estado; axe; teclado |
| Terminal | 1024×768, 1280×800 | capturas por estado; axe; foco |
| Administración | 1024×768, 1280×800 | capturas por sección/estado; tablas con scroll; CSV |
| Electron | mínima y maximizada | captura; sin fuentes externas; sin overflow |
| Impresión | ancho de ticket | PDF; QR y totales; sin navegación |

Datos sintéticos obligatorios. No se usan credenciales, PIN, tokens, RFC, IVA ni datos operativos reales.

## 6. Reglas de comparación

1. No se compara una captura implementada contra un wireframe como si fuera pixel-perfect.
2. La referencia fija jerarquía, composición, tokens y comportamiento visual; las medidas exactas se validan en la implementación.
3. Una diferencia de composición debe registrarse y aprobarse; no se oculta actualizando baselines.
4. La referencia no autoriza funcionalidad nueva.
5. La referencia no sustituye la aceptación humana de la UI real.

## 7. Aceptación de RD-00A

- [x] Inventario de rutas, estilos, tokens y evidencia existente.
- [x] Dirección visual y wireframes de POS, cliente y cocina.
- [x] Matriz de estados y evidencia.
- [x] Deriva de la suite visual registrada.
- [ ] Revisión independiente.
- [ ] Aceptación del responsable.

La referencia queda lista para alimentar RD-00B, pero no se declara aceptada hasta completar las dos casillas pendientes.
