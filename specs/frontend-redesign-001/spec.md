# SPEC-FE-REDESIGN-001 — Rediseño de identidad del frontend unificado

- **Fecha:** 2026-12-04.
- **Estado:** **aprobada por el responsable el 2026-12-04**, mediante «aprobación de plan y spec, haz las task». La aprobación incluye este documento, el [plan](plan.md) y autoriza redactar [las tasks](tasks.md); **no autoriza implementar código** ni ejecutar tareas hasta seleccionar y autorizar una task concreta.
- **Método:** SDD, spec first. Spec → plan → tasks → implementación por tareas autorizadas.
- **Ubicación:** `specs/frontend-redesign-001/`.
- **Rama de trabajo obligatoria:** `feat/frontend-redesign-001`, creada desde `dev` en `0d88429`. Todo trabajo de esta spec se realiza en esa rama. No se trabaja en `dev`, `main` ni en ramas de otras specs.
- **Antecedente:** [SPEC-FE-VIS-001](../../frontend/docs/specs/frontend-visual-migration/FRONTEND-VISUAL-MIGRATION-SPEC.md). Esta spec **sustituye únicamente el objetivo de fidelidad al diseño original** para el alcance de rediseño descrito aquí. Conserva de la spec anterior los requisitos de accesibilidad, evidencia, aislamiento de estilos, no regresión funcional y prohibición de tocar backend.
- **Decisión de gobierno:** el responsable eligió «Todo el sistema», la dirección visual «Comanda / barra» y el proceso «Nueva spec + tasks».

## 1. Problema

El frontend unificado conserva tres lenguajes visuales que no forman un sistema:

1. Cliente: café/crema (`#fcf9f6`, `#974818`) con Plus Jakarta Sans declarada.
2. Terminal: «Nordic Mint» frío (`#0f172a`, `#2563eb`) con Outfit/Inter declaradas.
3. `base.css`: botones y formularios genéricos (`#1d4ed8`) ajenos a ambas identidades.

Además:

- Las familias tipográficas declaradas **no se cargan**: no existe `@font-face` ni enlace local; el navegador y Electron caen a Segoe UI/system-ui.
- La administración mezcla azul brillante, sidebar oscuro, tarjetas blancas y controles nativos.
- El POS acumula tarjetas de cliente, QR y caja antes del catálogo; la comanda pierde jerarquía.
- Cocina y disponibilidad son funcionales pero planas para lectura a distancia.
- El menú cliente depende de imágenes ausentes y usa una rejilla de dos columnas con texto pequeño a 390 px.
- La suite visual está desalineada con la UI actual: una ejecución de referencia mostró **19 pruebas fallidas** por fixtures/selectores obsoletos y por cambios reales de pantalla.

El resultado es un producto correcto en lógica pero sin identidad propia, con superficies que parecen pertenecer a productos distintos.

## 2. Objetivo

Crear una identidad visual propia, coherente y reconocible para Coffee's POS, con dos modos de uso claramente diferenciados pero hermanados:

- **Cliente:** una experiencia de menú de barra, cálida y legible en móvil.
- **Operación:** una experiencia de comanda y *pass*, densa, rápida y precisa en tablet/escritorio/Electron.

La identidad se apoya en el objeto más característico de la operación: **la comanda / el ticket de barra**. No se propone un tema cosmético sobre la UI actual, sino un sistema de tokens, tipografía y composición que ordene todas las superficies.

### Principios

1. **La comanda es el objeto, no un adorno.** Perforación, folio, sello y monoespaciado solo aparecen donde comunican estado.
2. **Dos velocidades.** El cliente explora; el personal opera. La misma marca, distinta densidad.
3. **El estado siempre visible.** Caja, comanda, pedido y conexión se leen sin abrir nada.
4. **Denso donde se opera, aire donde se decide.**
5. **Sin imágenes inventadas.** La tipografía sostiene el menú cuando no hay foto.
6. **El movimiento confirma, no decora.**
7. **Una sola señal por pantalla.** El acento naranja se reserva a la acción o atención principal.

## 3. Base comprobada

Esta investigación es estática y de evidencia existente; no acredita pruebas live continuas.

### Código y estilos

- `frontend/unified/src/styles/base.css`: reglas globales genéricas; botón principal `#1d4ed8`; tablas, formularios y utilidades ajenas a los tokens de área.
- `frontend/unified/src/styles/terminal/tokens.css`: tokens Nordic Mint; `--term-font-family` declara Outfit/Inter sin carga real.
- `frontend/unified/src/styles/client/shell-auth.css`: paleta café/crema; declara Plus Jakarta Sans sin carga real.
- `frontend/unified/src/styles/status-pages.css`: tercera paleta para landing/estados; botones y tarjetas con otra escala.
- `frontend/unified/src/styles/terminal/admin-shell.css`, `admin-*.css`: sidebar oscuro, acento azul y formularios con estilos propios.
- `frontend/unified/index.html`: no contiene enlaces a fuentes ni `@font-face`.
- `frontend/unified/package.json`: React 19, React Router, Vite, Vitest, Playwright, axe, Electron. No hay biblioteca de componentes ni de gráficas.

### Rutas y superficies existentes

Rutas vigentes en `frontend/unified/src/app/router.tsx`:

| Área | Rutas |
| --- | --- |
| Cliente | `/cliente/iniciar-sesion`, `/cliente/menu`, `/cliente/cuenta`, `/cliente/pedidos`, `/cliente/favoritos`, `/cliente/registro-ticket`, `/cliente/verificar-correo`, `/cliente/recuperar-nip` |
| Terminal | `/terminal`, `/terminal/acceso`, `/terminal/pos`, `/terminal/cobro`, `/terminal/historial`, `/terminal/cocina`, `/terminal/disponibilidad`, `/terminal/administracion/*` |
| Transversal | `/`, `/cambiar-nip`, 404 global y por área |

### Evidencia visual existente

- `frontend/docs/specs/frontend-visual-migration/evidence/HYB-03/`: bienvenida, acceso y POS de terminal.
- `.../HYB-04/`: acceso, menú y personalización de cliente.
- `.../HYB-05/`: reproducción de bienvenida y Electron.

Las capturas de `test-results/` son artefactos ignorados por Git; no se consideran evidencia aprobada ni baseline.

## 4. Alcance y exclusiones

### Incluido

- Rediseñar la identidad visual de **todo el frontend unificado**.
- Tokens de color, tipografía, espaciado, radios, elevación y foco.
- Tipografía local empaquetada, sin dependencia de Google Fonts.
- Terminal: shell, bienvenida, acceso, POS, comanda, personalización, caja, cobro, ticket, historial, cocina, disponibilidad y administración.
- Cliente: shell, acceso, recuperación, menú, personalización, carrito, envío, cuenta, pedidos, favoritos y registro por ticket.
- Superficies transversales: landing, estados, 404, cambio de actor y diálogos.
- Estados de carga, vacío, error, denegación, sesión restringida, operación incierta, éxito y contenido largo.
- Responsive móvil, tablet, escritorio, Electron y 200 % de zoom.
- Impresión del ticket.
- Actualización de pruebas, fixtures y evidencia visual.
- Limpieza controlada de estilos heredados por superficie.

### Excluido

- Cambiar endpoints, contratos OpenAPI, modelos, migraciones, roles, permisos o reglas de negocio.
- Modificar cookies, CSRF, refresh, idempotencia, conciliación o persistencia.
- Añadir funcionalidades nuevas, pasos, cobros, QR, Stripe, cámaras, PWA, offline o integraciones de impresora.
- Sustituir la lógica de sesión o el wrapper de seguridad de Electron.
- Rediseñar `frontend/clientes/` o `frontend/empleados/` (aplicaciones originales).
- Introducir una biblioteca de componentes, gráficas o animación sin aprobación separada.
- Copiar datos demo, credenciales, PIN, RFC, IVA o métricas inventadas.
- Cambiar el nombre del producto o el logo sin decisión explícita.

## 5. Actores y comportamiento preservado

| Actor | Superficie rediseñada | Restricción intacta |
| --- | --- | --- |
| Visitante | Landing, acceso cliente, menú invitado, registro por ticket | Sin perfil privado ni terminal operativa |
| CLIENTE | Menú, personalización, carrito, cuenta, pedidos, favoritos | Sin rutas ni datos de personal |
| CAJERO | POS, caja, cobro, ticket, historial, disponibilidad, cocina | Sin CRUD administrativo ni personal |
| PREPARACION | Cocina | Sin caja, cobros ni administración |
| ADMINISTRADOR | Todo lo anterior más administración | Conserva permisos y separación de identidad |

Guards, roles, destinos, foco, sesión, cambio de actor y bloqueos se conservan. El rediseño no puede ocultar avisos de seguridad o conciliación para mejorar una captura.

## 6. Dirección visual: «Comanda / barra»

### 6.1 Color

| Token | Hex | Uso |
| --- | --- | --- |
| `--ink` | `#141815` | Texto principal y superficies operativas oscuras |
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

Reglas:

- Una sola señal naranja visible por pantalla.
- El verde de barra pertenece al cliente; la operación vive en tinta, acero y naranja.
- El papel cálido se reserva a comanda/ticket; el fondo general es gris-verde frío.
- Los estados no dependen solo del color: llevan texto, icono o sello.

### 6.2 Tipografía

- **Archivo variable** (`wght`, `wdth`) para interfaz y titulares.
- **Spline Sans Mono** para precios, folios, tiempos, cantidades y datos tabulares.
- Empaquetadas localmente en `.woff2` con `@font-face`. Sin solicitudes a Google Fonts.
- Escala: 56/32/24/18/15/13/11 px; line-height 1.05–1.55; medida de línea menor a 80 caracteres.
- Titulares en peso 800 y ancho 110; cuerpo 400–500; datos en mono con `font-variant-numeric: tabular-nums`.

### 6.3 Espaciado, radios y elevación

- Base 4 px: 8, 12, 16, 24, 32, 48.
- Radios: 8 inputs, 12 filas/tarjetas, 16 paneles, 999 solo estados.
- Una elevación suave para comanda flotante y modales; sin sombra en cada tarjeta.
- Grid de 12 columnas; terminal hasta 1440 px, administración hasta 1200 px, cliente móvil 390 px.

### 6.4 Movimiento

- Un solo gesto orquestado: el sello de la comanda al confirmar una orden.
- Sin entradas fade-and-slide por sección ni hover animado en cada tarjeta.
- `prefers-reduced-motion` elimina el sello y las transiciones no esenciales.
- El movimiento nunca retrasa una lectura ni oculta un cambio de estado.

### 6.5 Voz y copy

- Verbos activos y consistentes: «Crear comanda» → «Comanda creada»; «Cobrar» → «Cobro registrado»; «Marcar listo» → «Pedido listo».
- Nombres por lo que el usuario entiende, no por cómo está construido.
- Errores: qué pasó y qué hacer, sin disculpas vagas.
- Vacíos: invitación a actuar, no decoración.
- Sin etiquetas en mayúsculas decorativas, meta strings con puntos medios ni flechas añadidas a enlaces.

## 7. Requisitos por superficie

### 7.1 Terminal shell y bienvenida

- Barra superior de 56–64 px: marca, navegación, estado de sesión y caja.
- La bienvenida conserva el reloj y el acceso, pero deja de ser una tarjeta genérica: composición editorial con marca, estado de la cafetería y acción «Empezar».
- El acceso de personal es una superficie única, clara, con usuario/contraseña y estados de error/sesión.
- Navegación con `aria-current`, foco visible y sin duplicar secciones.

### 7.2 POS

- Una sola superficie de trabajo: catálogo a la izquierda, comanda pegajosa a la derecha y franja superior de estado/acciones.
- Se eliminan las tres tarjetas apiladas de cliente/QR/caja; pasan a una franja compacta con acciones.
- Catálogo en filas densas: nombre, descripción breve, precio y acción de agregar. La imagen, si existe, acompaña; si no, no ocupa espacio.
- La comanda es la única superficie con papel cálido, folio mono, separadores y sello de estado.
- Estados: vacío, agotado, caja cerrada, error de catálogo y error de comanda, todos visibles sin ambigüedad.
- Personalización: conserva opciones, límites, cantidades y estimado; se adapta al lenguaje visual sin tocar la lógica compartida con cliente.

### 7.3 Caja, cobro y ticket

- Caja como libro de turno: fondo inicial, ventas, esperado, contado y diferencia; la diferencia es el dato protagonista.
- Cobro: total como héroe real de la tarea; efectivo recibido, cambio confirmado por API y estados inciertos.
- Ticket: papel cálido, mono, QR, sello de estado e impresión sin navegación ni controles.
- Historial: filtros, tabla y reimpresión con jerarquía clara y acciones nombradas.

### 7.4 Cocina y disponibilidad

- Cocina como tablero *pass*: columnas por estado, tickets grandes, tiempo transcurrido y umbrales de color.
- Disponibilidad: toggles grandes por producto, categoría y opción; sin formularios administrativos.
- La actualización manual existente se comunica como tal; no se añade polling.

### 7.5 Administración

- Un solo rail lateral oscuro; se elimina la duplicación con la barra superior de secciones.
- Cabecera con título y periodo; resumen en franja de métricas, no cuatro tarjetas idénticas.
- Tablas, gráficas, filtros y formularios comparten tinta, línea y un único acento.
- Formularios con ancho controlado, ayudas visibles y acciones primarias naranja.
- Se conservan todas las secciones, CRUD, CSV, paginación y estados de error.

### 7.6 Cliente

- Shell: cabecera con marca, estado de la cafetería y acceso; barra inferior «Tu comanda» en móvil.
- Acceso: dos pestañas «Cuenta» e «Invitado» en una sola superficie; en escritorio, dos columnas.
- Menú: filas tipográficas grandes por categoría, precio mono y acción de agregar; sin depender de imágenes.
- Personalización: panel inferior en móvil y modal centrado en escritorio; conserva foco, límites y estimado.
- Carrito y envío: comanda clara, total confirmado por servidor, estados de pendiente/incierto/confirmado.
- Cuenta, pedidos y favoritos: lenguaje de ticket, sin tarjetas genéricas; repetición de pedido sin cobro.
- Registro por ticket: formulario sobrio, token solo en memoria y login explícito posterior.

### 7.7 Superficies transversales

- Landing: dos accesos claros, sin competir con la marca.
- 404, denegación y sesión restringida: mismo sistema, copy directo, acción de salida.
- Diálogo de cambio de actor: coherente con el área de origen, foco devuelto y Escape.
- Electron: sin desbordes, sin fuentes externas y con la misma identidad.

## 8. Layouts de referencia

### POS 1280×800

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

### Cliente 390×844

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

### Cocina 1280×800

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

Estos wireframes son referencias de composición, no medidas pixel-perfect. El plan y las tasks fijan los breakpoints y la implementación.

## 9. Responsive, accesibilidad e impresión

### Viewports obligatorios

| Superficie | Viewports |
| --- | --- |
| Cliente | 390×844 y 1280×800; reflow a 320 px y zoom 200 % |
| Terminal | 1024×768 y 1280×800 |
| Administración | 1024×768 y 1280×800; tablas con scroll interno |
| Electron | ventana mínima soportada y maximizada |

### Requisitos

- Contraste AA en texto normal y grande; estados nunca solo por color.
- Objetivos táctiles de al menos 44×44 px en acciones principales.
- Foco visible y navegación completa por teclado.
- `prefers-reduced-motion` respetado.
- Sin scroll horizontal de página completa; tablas y paneles pueden desplazarse dentro de su contenedor.
- Textos largos, precios grandes, productos sin imagen y categorías extensas deben reflow sin recortes.
- Impresión: solo ticket, sin navegación, controles ni secretos; QR válido y ancho estable.
- Axe sin violaciones en las superficies cubiertas.

## 10. Reglas de implementación

### Rama obligatoria

- Rama: `feat/frontend-redesign-001`.
- Base: `dev` en `0d88429`.
- **Todo** cambio de esta spec se realiza en esa rama.
- No se trabaja directamente en `dev` ni `main`.
- No se hace push, merge, rebase ni reset sin autorización explícita.
- Cada task produce un commit atómico con su ID y referencia a esta spec.
- Si la rama base cambia, se informa antes de integrar; no se reescribe historia ajena.

### Límites técnicos

- No cambios en `backend/`, OpenAPI, Prisma, migraciones ni worker.
- No cambios en `frontend/clientes/` ni `frontend/empleados/`.
- No nuevas dependencias de UI, gráficas o animación sin aprobación separada.
- Las fuentes locales son la única incorporación de recursos prevista; requieren licencia OFL verificada y archivos `.woff2` versionados.
- Los estilos nuevos se aíslan por área (`.client-layout`, `.terminal-layout`) y se construyen sobre tokens.
- Se elimina `base.css` genérico de forma incremental, sin romper formularios existentes.
- No se usa `!important` para ganar especificidad salvo caso documentado y aprobado.
- No se copian datos demo, credenciales, PIN, RFC, IVA ni métricas inventadas.

### Orden de trabajo

1. Tokens y fuentes.
2. Primitivas compartidas y limpieza de base.
3. Terminal: shell, acceso, POS.
4. Caja, cobro, ticket, historial.
5. Cocina y disponibilidad.
6. Administración.
7. Cliente: shell, acceso, menú, carrito.
8. Cuenta, pedidos, favoritos y registro.
9. Transversales, Electron e impresión.
10. Evidencia, pruebas y aceptación.

## 11. Evidencia y aceptación

Cada bloque de trabajo entrega:

- Capturas antes/después en los viewports de su superficie.
- Estados reales: carga, vacío, error, denegación, éxito e incertidumbre cuando aplique.
- Resultado de axe, teclado, zoom 200 % y reduced motion.
- Pruebas unitarias/componentes/E2E actualizadas.
- Confirmación de que no se tocaron backend, contratos ni originales.
- `git diff --check` sin errores.
- Aceptación humana explícita del bloque.

La evidencia se versiona en `specs/frontend-redesign-001/evidence/<task>/` o en la ruta que fije el plan. Las capturas temporales de `test-results/` no cuentan como evidencia aprobada.

## 12. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Fuentes locales con licencia o carga incorrecta | Verificar OFL, versionar `.woff2`, probar `document.fonts.check` y Electron offline |
| Suite visual obsoleta | Corregir fixtures/selectores antes de tomar baselines; no aprobar capturas rotas |
| CSS heredado con alta especificidad | Migrar por superficie, eliminar overrides al cerrar cada bloque |
| Regresiones funcionales por cambios de markup | Conservar contratos, pruebas y revisión independiente por task |
| Alcance grande | Fases con aceptación separada; no iniciar una fase sin cerrar la anterior |
| Administración densa | Rediseñar sin perder tablas, filtros, paginación, CSV ni estados de error |
| Electron sin red | Fuentes y recursos locales; sin CDN |
| Identidad cliente/terminal contaminada | Tokens y selectores aislados; pruebas de no contaminación |

## 13. Criterios de terminado

La spec se considera terminada cuando:

1. Todas las superficies del alcance usan el sistema de tokens y tipografía aprobado.
2. No quedan colores heredados de las tres paletas anteriores fuera de tokens semánticos justificados.
3. Las fuentes cargan localmente en navegador y Electron.
4. Los viewports, zoom, teclado, axe y reduced motion están verificados.
5. La suite visual está actualizada y sus baselines aprobados.
6. La impresión del ticket funciona sin navegación ni controles.
7. No se modificó backend, contratos, permisos ni originales.
8. Cada fase tiene evidencia y aceptación humana registrada.

## 14. Relación con otras specs

- **Sustituye:** objetivo de fidelidad al original de `SPEC-FE-VIS-001` para este alcance. No deroga sus reglas de accesibilidad, evidencia, aislamiento ni no regresión.
- **No modifica:** `SPEC-FE-VIS-001` en su registro histórico; la nueva spec se documenta como decisión posterior.
- **No modifica:** specs de dashboard, producción o backend.
- **Depende de:** contratos y comportamiento existentes del frontend unificado; no crea contratos nuevos.

## 15. Aprobación

- Responsable: responsable del proyecto.
- Aprobación de esta spec y del [plan](plan.md): 2026-12-04, mediante «aprobación de plan y spec, haz las task».
- Autoriza: redactar [las tasks](tasks.md).
- No autoriza: implementar código, ejecutar tasks, hacer push, merge o rebase.
- Próxima puerta: aprobación del backlog y selección expresa de una task.
