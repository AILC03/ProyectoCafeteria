# Tasks — SPEC-FE-REDESIGN-001

- **Fecha:** 2026-12-04.
- **Estado:** **backlog aprobado y ejecución iniciada por RD-00A el 2026-12-04**, a solicitud del responsable («haz commit de estos cambios y empieza con las task»). La ejecución continúa una task a la vez y requiere selección expresa de la siguiente.
- **Fuente:** [spec.md](spec.md) y [plan.md](plan.md), aprobados el 2026-12-04.
- **Rama de trabajo obligatoria:** `feat/frontend-redesign-001`, creada desde `dev` en `0d88429`.
- **Ubicación:** `specs/frontend-redesign-001/`.
- **Entrega de este documento:** tasks únicamente. No se modifica código, no se ejecutan verificaciones de runtime y no se crean commits.

## 1. Reglas de ejecución

1. **Rama obligatoria.** Antes de cualquier cambio: `git branch --show-current` debe devolver `feat/frontend-redesign-001`. Si no es así, se detiene la tarea y se informa. No se trabaja en `dev`, `main` ni en ramas de otras specs.
2. **Una tarea a la vez.** Aprobar el backlog y seleccionar una task concreta. La aprobación documental no autoriza ejecutar el bloque completo ni encadenar tareas automáticamente.
3. **Sin cambios de comportamiento.** Se conservan contratos, guards, sesión, CSRF, idempotencia, permisos, importes, CSV, impresión y flujos inciertos. El rediseño es presentacional salvo ajustes mínimos de markup accesible documentados en la task.
4. **Sin backend ni dependencias nuevas.** No se tocan `backend/`, OpenAPI, Prisma, migraciones, worker, `frontend/clientes/` ni `frontend/empleados/`. Las fuentes locales son la única incorporación de recursos, con licencia OFL verificada.
5. **Revisar Git antes de editar.** Conservar cambios ajenos. Archivos esperados son orientativos; no autorizan refactorizaciones generales.
6. **Revisión independiente.** Cada task de código requiere revisión técnica; las tareas visuales requieren además revisión visual y aceptación humana del bloque. No se inventan aprobaciones.
7. **Evidencia real.** Capturas, comandos y resultados se registran en `validation.md` al ejecutar. Las capturas temporales de `test-results/` no son evidencia aprobada.
8. **Sin push, merge, rebase, reset ni despliegue** sin autorización explícita. Los mensajes de commit son propuestas futuras.

## 2. Verificación común

Rutas `src/`, `e2e/` y `e2e-live/` relativas a `frontend/unified/`. Node >=22.13 y <23.

### V-BRANCH — rama y alcance

```powershell
git branch --show-current
git status --short
git diff --check
```

- Confirmar `feat/frontend-redesign-001`.
- Revisar archivos nuevos/no rastreados explícitamente; `git diff` no los incluye.
- Confirmar que no se tocaron backend, originales ni contratos.

### V-DOC — documentación y trazabilidad

- Revisar enlaces, IDs de task, criterios y evidencia.
- Registrar qué se ejecutó, qué se omitió y por qué.
- No declarar una aceptación visual sin revisión humana.

### V-FE — cambios de código

Desde `frontend/unified/`:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:e2e
npm.cmd run build
```

- Las pruebas dirigidas se añaden, no sustituyen la matriz.
- Vitest dirigido: `npm.cmd run test -- <ruta>`.
- Playwright dirigido: `npm.cmd run test:e2e -- <archivo.spec.ts>`.
- Verificar el número real de tests; el script E2E permite cero tests y eso no acredita cobertura.

### V-VIS — tareas visuales

- Capturas antes/después en los viewports de la superficie.
- Estados reales: carga, vacío, error, denegación, éxito e incertidumbre cuando aplique.
- axe WCAG A/AA, teclado, foco, contraste, zoom 200 %, movimiento reducido y ausencia de overflow global.
- Datos sintéticos identificados, sin secretos ni datos operativos reales.
- Revisión visual independiente y aceptación humana; no se actualizan baselines para ocultar diferencias.

### V-FONTS — fuentes locales

- `document.fonts.check('16px Archivo')` y `document.fonts.check('16px "Spline Sans Mono"')`.
- Captura con red bloqueada y en Electron.
- Verificar que no hay solicitudes a Google Fonts, CDN ni dominios externos.
- Confirmar licencia OFL y archivos `.woff2` versionados.

### V-ELECTRON — escritorio

- Ventana mínima soportada y maximizada.
- Sin errores de recursos, sin fuentes externas y sin scroll horizontal.
- Navegación, foco y sesión intactos.

### V-PRINT — impresión

- Solo ticket: sin navegación, controles ni secretos.
- QR válido, totales y caracteres legibles.
- Impresión a PDF como evidencia; no se afirma compatibilidad con impresora física.

## 3. Backlog y dependencias

| ID | Resultado | Depende de |
| --- | --- | --- |
| RD-00A | Referencia visual, inventario y matriz de evidencia | Aprobación del backlog y task |
| RD-00B | Tokens, fuentes locales y base mínima | 00A |
| RD-00C | Primitivas compartidas y limpieza controlada de base | 00B |
| RD-01A | Shell y navegación de terminal | 00C |
| RD-01B | Bienvenida y acceso de personal | 01A |
| RD-02A | POS: franja de estado y catálogo | 01A |
| RD-02B | POS: comanda y personalización | 02A |
| RD-03A | Caja del turno | 02A |
| RD-03B | Cobro y ticket | 03A |
| RD-03C | Historial y reimpresión | 03B |
| RD-04A | Cocina | 01A |
| RD-04B | Disponibilidad | 04A |
| RD-05A | Shell administrativo y dashboard | 01A, 03A |
| RD-05B | Administración: catálogo, categorías, opciones y personal | 05A |
| RD-05C | Administración: clientes, pedidos, ventas, caja, analítica y configuración | 05B, 03C |
| RD-06A | Cliente: shell, acceso y PIN | 00C |
| RD-06B | Cliente: recuperación y verificación | 06A |
| RD-07A | Cliente: menú | 06A |
| RD-07B | Cliente: personalización, carrito y envío | 07A |
| RD-08A | Cliente: cuenta, pedidos y favoritos | 07B |
| RD-08B | Cliente: registro por ticket | 06B, 08A |
| RD-09A | Landing, estados, 404 y diálogos | 05C, 08B |
| RD-09B | Electron e impresión | 09A |
| RD-10A | Regresión integral, evidencia y aceptación final | 09B |

Orden sugerido: **00A → 00B → 00C → 01A → 01B → 02A → 02B → 03A → 03B → 03C → 04A → 04B → 05A → 05B → 05C → 06A → 06B → 07A → 07B → 08A → 08B → 09A → 09B → 10A**.

Las dependencias no autorizan trabajo paralelo ni ejecución automática de la siguiente task.

---

## RD-00A — Referencia visual, inventario y matriz de evidencia

- **Objetivo:** fijar la referencia del rediseño «Comanda / barra» y el estado actual verificable antes de cambiar código.
- **Precondiciones:** backlog aprobado y task seleccionada; autor y revisor visual confirmados.
- **Alcance:** inventariar superficies, rutas, estilos, tokens y capturas existentes; documentar viewports, estados, roles y fixtures; registrar la deriva de la suite visual; anotar wireframes de POS, cliente y cocina; definir la matriz de evidencia.
- **Exclusiones:** no modificar componentes, estilos, pruebas ni baselines; no crear capturas que se presenten como UI implementada.
- **Archivos esperados:** `specs/frontend-redesign-001/evidence/reference.md`, `specs/frontend-redesign-001/evidence/inventory.md`, `validation.md` (registro inicial).
- **Criterios:** commit base real, rama, rutas y archivos citados; superficies y estados cubiertos; evidencia existente separada de artefactos temporales; riesgos de la suite visual registrados; wireframes y decisiones de densidad explícitos.
- **Verificación:** V-BRANCH + V-DOC; inspección de código y evidencia existente.
- **Revisor / aceptación:** visual independiente; responsable aprueba referencia y cualquier variante ambigua.
- **Commit esperado, no autorizado:** `docs(frontend-redesign): define visual reference and evidence matrix`.

## RD-00B — Tokens, fuentes locales y base mínima

- **Objetivo:** introducir el sistema de tokens y las fuentes sin cambiar todavía la composición de las pantallas.
- **Precondiciones:** 00A cerrada; task seleccionada; licencia de fuentes verificada.
- **Alcance:** crear tokens compartidos y variantes de área; empaquetar Archivo variable y Spline Sans Mono; añadir `@font-face`; reducir `base.css` a reset mínimo, tipografía, foco y utilidades; importar en `main.tsx`.
- **Exclusiones:** no rediseñar superficies; no eliminar estilos de features todavía en uso; no añadir CDN ni dependencias.
- **Archivos esperados:** `src/styles/tokens.css`, `src/styles/base.css`, `src/assets/fonts/*`, `src/main.tsx`, pruebas de carga si aplica.
- **Criterios:** tokens de color, tipografía, espaciado, radios, sombras y foco; fuentes cargan offline; fallback correcto; no contaminación cliente/terminal; botones genéricos de `base.css` dejan de imponer identidad; `prefers-reduced-motion` y foco visible conservados.
- **Verificación:** V-BRANCH + V-FE + V-FONTS; captura de una pantalla existente sin red.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana de tokens y fuentes.
- **Commit esperado:** `feat(frontend-redesign): add design tokens and local fonts`.

## RD-00C — Primitivas compartidas y limpieza controlada de base

- **Objetivo:** crear el vocabulario visual reutilizable de botones, campos, chips, paneles, tablas, alertas y diálogos.
- **Precondiciones:** 00B cerrada; task seleccionada; tokens aprobados.
- **Alcance:** crear `primitives.css` y, si reduce duplicación, componentes mínimos en `shared/ui`; documentar clases y estados; migrar solo las superficies necesarias para validar.
- **Exclusiones:** no refactorizar todas las páginas; no introducir una librería de componentes; no cambiar contratos de formularios.
- **Archivos esperados:** `src/styles/primitives.css`, `src/shared/ui/*` si aplica, `src/styles/base.css`, pruebas de componentes.
- **Criterios:** variantes primaria/secundaria/peligro; inputs/select/textarea/checkbox; chips; panel; tabla; alerta; diálogo; foco, disabled, error, loading; sin selectores globales de elemento; contraste AA; 44 px en acciones táctiles.
- **Verificación:** V-BRANCH + V-FE + V-VIS de una página de validación; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): add shared visual primitives`.

## RD-01A — Shell y navegación de terminal

- **Objetivo:** sustituir el shell Nordic por la barra operativa compacta de «Comanda / barra».
- **Precondiciones:** 00C cerrada; task seleccionada.
- **Alcance:** actualizar `TerminalLayout`, navegación, sesión y estilos; conservar roles, rutas, `aria-current`, logout y enlace de cliente según Electron.
- **Exclusiones:** no cambiar guards, router, permisos ni lógica de sesión; no rediseñar aún bienvenida/acceso.
- **Archivos esperados:** `src/layouts/TerminalLayout.tsx`, `src/styles/terminal/terminal.css` (o equivalente), pruebas de componentes.
- **Criterios:** barra de 56–64 px; navegación legible; sesión y estado visibles; responsive 1024/1280; foco; sin duplicar secciones; no contaminación de cliente.
- **Verificación:** V-BRANCH + V-FE + V-VIS; capturas 1024/1280; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign terminal shell and navigation`.

## RD-01B — Bienvenida y acceso de personal

- **Objetivo:** aplicar la identidad al inicio de turno y al acceso de personal.
- **Precondiciones:** 01A cerrada; task seleccionada.
- **Alcance:** rediseñar `TerminalWelcomePage` y `TerminalAuthPage`; conservar reloj, estados de sesión, formulario único y mensajes.
- **Exclusiones:** no añadir selección de rol, PIN demo, credenciales ni pasos nuevos.
- **Archivos esperados:** `TerminalWelcomePage.tsx`, `TerminalAuthPage.tsx`, estilos de terminal, pruebas.
- **Criterios:** composición editorial con marca y estado; CTA claro; formulario legible; estados loading/error/sesión; foco; responsive; Electron.
- **Verificación:** V-BRANCH + V-FE + V-VIS + V-ELECTRON.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign terminal welcome and staff access`.

## RD-02A — POS: franja de estado y catálogo

- **Objetivo:** convertir el POS en una superficie de trabajo con franja de estado y catálogo denso.
- **Precondiciones:** 01A cerrada; task seleccionada.
- **Alcance:** reemplazar las tarjetas superiores por una franja de estado/acciones; catálogo en filas; estados vacío/error/agotado/caja cerrada; conservar búsqueda, categorías, precios y disponibilidad de API.
- **Exclusiones:** no cambiar creación de orden, cobro, QR, asociación de cliente ni comanda todavía (RD-02B).
- **Archivos esperados:** `PosPage.tsx`, `styles/terminal/pos.css`, pruebas de componentes/E2E.
- **Criterios:** jerarquía clara; sin placeholders de imagen dominantes; acciones visibles; nombres accesibles; sin overflow; foco; 1024/1280.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign POS status strip and catalog`.

## RD-02B — POS: comanda y personalización

- **Objetivo:** dar a la comanda el protagonismo visual y adaptar la personalización al POS.
- **Precondiciones:** 02A cerrada; task seleccionada.
- **Alcance:** rediseñar panel de orden, totales, líneas, asociación de cliente y `ProductCustomizationDialog` en presentación POS; conservar idempotencia, opciones, límites y estimado.
- **Exclusiones:** no cambiar lógica compartida con cliente; no añadir cobro ni pasos.
- **Archivos esperados:** `PosPage.tsx`, `PosTotals.tsx`, `ProductCustomizationDialog.tsx`, `styles/terminal/pos.css`, pruebas.
- **Criterios:** comanda pegajosa; folio/estado mono; líneas legibles; estados vacío/error; foco en diálogo; responsive; no contaminación cliente.
- **Verificación:** V-BRANCH + V-FE + V-VIS + V-ELECTRON.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign POS order ticket and customization`.

## RD-03A — Caja del turno

- **Objetivo:** presentar la caja como libro de turno con la diferencia como dato principal.
- **Precondiciones:** 02A cerrada; task seleccionada.
- **Alcance:** rediseñar `CashSessionPanel`; conservar apertura/cierre, caja ajena, motivo, estados inciertos y permisos.
- **Exclusiones:** no añadir apertura automática, métricas demo, exportaciones ni gráficas históricas.
- **Archivos esperados:** `CashSessionPanel.tsx`, `styles/terminal/cash.css`, pruebas.
- **Criterios:** fondo inicial, ventas, esperado, contado y diferencia; responsable; error no se muestra como caja cerrada; diferencia no se inventa; foco; responsive.
- **Verificación:** V-BRANCH + V-FE + V-VIS; estados propia/ajena/abierta/cerrada/incierta; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign cash session ledger`.

## RD-03B — Cobro y ticket

- **Objetivo:** rediseñar el cobro y el ticket con el total y el estado como protagonistas.
- **Precondiciones:** 03A cerrada; task seleccionada.
- **Alcance:** `CashPaymentPage`, `CashPaymentPanel`, `ProtectedTicket`, `SaleCompletedDialog`; conservar efectivo, cambio confirmado por API, reintentos, QR y estados.
- **Exclusiones:** no añadir Stripe, billetes rápidos, prellenados ni nuevos cobros; no alterar conciliación.
- **Archivos esperados:** `CashPaymentPage.tsx`, `CashPaymentPanel.tsx`, `ProtectedTicket.tsx`, `SaleCompletedDialog.tsx`, estilos, pruebas.
- **Criterios:** total claro; cambio solo desde API; estados pendiente/incierto/éxito; ticket cálido mono; impresión aislada; QR condicionado; foco.
- **Verificación:** V-BRANCH + V-FE + V-VIS + V-PRINT.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign cash payment and ticket`.

## RD-03C — Historial y reimpresión

- **Objetivo:** alinear historial con el sistema operativo sin perder filtros, tabla ni reimpresión.
- **Precondiciones:** 03B cerrada; task seleccionada.
- **Alcance:** `HistoryPage`, tabla, filtros, paginación y acción de ticket; conservar GET protegido y foco de regreso.
- **Exclusiones:** no añadir búsqueda local, cobro, QR nuevo ni datos demo.
- **Archivos esperados:** `HistoryPage.tsx`, `styles/terminal/cash.css`, pruebas.
- **Criterios:** jerarquía de filtros/tabla; acciones nombradas; estados vacío/error; responsive; paginación clara; sin overflow global.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign sales history and reprint`.

## RD-04A — Cocina

- **Objetivo:** convertir cocina en un tablero *pass* legible a distancia.
- **Precondiciones:** 01A cerrada; task seleccionada.
- **Alcance:** `KitchenPage`, `KitchenHistory`, tarjetas/tickets, tiempos y estados; conservar transiciones y permisos.
- **Exclusiones:** no añadir polling, CRUD administrativo ni estados locales.
- **Archivos esperados:** `KitchenPage.tsx`, `KitchenHistory.tsx`, `styles/terminal/kitchen.css`, pruebas.
- **Criterios:** columnas por estado; tickets grandes; tiempo mono; umbrales; estados vacío/error; actualización manual comunicada; 1024/1280.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign kitchen pass board`.

## RD-04B — Disponibilidad

- **Objetivo:** hacer la disponibilidad operable con toggles grandes y claros.
- **Precondiciones:** 04A cerrada; task seleccionada.
- **Alcance:** `AvailabilityPage`; productos, categorías y opciones; estados de confirmación/error; conservar API y permisos.
- **Exclusiones:** no añadir CRUD ni simulación local.
- **Archivos esperados:** `AvailabilityPage.tsx`, `styles/terminal/kitchen.css`, pruebas.
- **Criterios:** controles de 44 px; estado visible; confirmación; error recuperable; sin tablas densas; responsive.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign availability controls`.

## RD-05A — Shell administrativo y dashboard

- **Objetivo:** unificar administración con un rail único y un dashboard ejecutivo coherente.
- **Precondiciones:** 01A y 03A cerradas; task seleccionada.
- **Alcance:** `AdminPage` shell/navegación, `DashboardSummary`, `SummaryCards`, `ChartFrame` y estilos; conservar secciones, permisos y datos.
- **Exclusiones:** no rediseñar aún catálogo/opciones/personal ni cambiar contratos.
- **Archivos esperados:** `AdminPage.tsx`, `dashboard/*`, `styles/terminal/admin.css`, pruebas.
- **Criterios:** un solo rail; sin duplicar barra superior; franja de métricas; gráficas legibles; estados error/carga; foco; 1024/1280.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign admin shell and dashboard`.

## RD-05B — Administración: catálogo, categorías, opciones y personal

- **Objetivo:** aplicar el sistema a los módulos de gestión de menú y equipo.
- **Precondiciones:** 05A cerrada; task seleccionada.
- **Alcance:** `AdminProductsPage`, `AdminCategoriesPage`, `AdminOptionGroupsPage`, `ProductOptionsFields`, `SessionSettings`, personal; conservar CRUD, validaciones y bloqueos.
- **Exclusiones:** no cambiar reglas de opciones, roles, contraseñas ni paginación.
- **Archivos esperados:** páginas y estilos administrativos, pruebas.
- **Criterios:** tablas/formularios legibles; acciones claras; estados vacío/error/incierto; checkbox junto a etiqueta; foco; responsive.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign admin catalog and staff surfaces`.

## RD-05C — Administración: clientes, pedidos, ventas, caja, analítica y configuración

- **Objetivo:** completar la coherencia del área administrativa.
- **Precondiciones:** 05B y 03C cerradas; task seleccionada.
- **Alcance:** `AdminCustomersPage`, `AdminOrdersPage`, `AdminSalesPage`, `AdminCashPage`, analítica, configuración; conservar CSV, filtros, paginación y gráficas.
- **Exclusiones:** no añadir endpoints, métricas nuevas ni cambiar semántica de datos.
- **Archivos esperados:** páginas, componentes de gráficas/tablas y estilos administrativos, pruebas.
- **Criterios:** tablas con scroll interno; CSV accesible; filtros claros; estados de error independientes; gráficas accesibles; responsive.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign admin operations and analytics`.

## RD-06A — Cliente: shell, acceso y PIN

- **Objetivo:** introducir el modo cliente de la identidad y simplificar el acceso.
- **Precondiciones:** 00C cerrada; task seleccionada.
- **Alcance:** `ClientLayout`, `ClientAuthPage`, `PinInput`, cabecera, menú lateral y barra de comanda; conservar login, invitado, logout y cambio de actor.
- **Exclusiones:** no cambiar el flujo de autenticación ni añadir registro automático.
- **Archivos esperados:** `ClientLayout.tsx`, `ClientAuthPage.tsx`, `PinInput.tsx`, `styles/client/client.css`, pruebas.
- **Criterios:** marca y estado; pestañas Cuenta/Invitado; PIN legible; 44 px; foco; 390/1280; sin contaminación terminal.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign client shell and access`.

## RD-06B — Cliente: recuperación y verificación

- **Objetivo:** alinear recuperación de NIP y verificación de correo con el nuevo sistema.
- **Precondiciones:** 06A cerrada; task seleccionada.
- **Alcance:** `PinRecoveryRequestPage`, `PinRecoveryPage`, `EmailVerificationPage`, enlaces de recuperación; conservar tokens, estados y mensajes.
- **Exclusiones:** no cambiar contratos, correos ni seguridad.
- **Archivos esperados:** páginas, estilos cliente, pruebas.
- **Criterios:** formularios legibles; estados éxito/error; copy directo; foco; responsive; sin secretos en URL o capturas.
- **Verificación:** V-BRANCH + V-FE + V-VIS; axe.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign client recovery surfaces`.

## RD-07A — Cliente: menú

- **Objetivo:** convertir el menú en una experiencia de barra legible, sin depender de imágenes.
- **Precondiciones:** 06A cerrada; task seleccionada.
- **Alcance:** `ClientCatalogPage`, categorías, filas de producto, disponibilidad, favoritos y barra de comanda; conservar API y guards.
- **Exclusiones:** no inventar productos, fotos ni precios; no cambiar el flujo de pedido.
- **Archivos esperados:** `ClientCatalogPage.tsx`, `styles/client/client.css`, pruebas.
- **Criterios:** filas tipográficas; precio mono; agregar claro; nombres largos; sin imagen/agotado; 390/1280; reflow 320; axe.
- **Verificación:** V-BRANCH + V-FE + V-VIS.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign client menu board`.

## RD-07B — Cliente: personalización, carrito y envío

- **Objetivo:** aplicar el sistema al momento de configurar y enviar la comanda.
- **Precondiciones:** 07A cerrada; task seleccionada.
- **Alcance:** `ProductCustomizationDialog` en modo cliente, `ClientCart`, `ClientCartDrawer`, totales y estados de envío; conservar opciones, límites, idempotencia y confirmación.
- **Exclusiones:** no añadir checkout, cobro, QR ni pasos nuevos.
- **Archivos esperados:** componentes de carrito/personalización, estilos cliente, pruebas.
- **Criterios:** panel inferior móvil/modal escritorio; foco; totales; estados pendiente/incierto/confirmado; sin scroll bloqueado; axe.
- **Verificación:** V-BRANCH + V-FE + V-VIS; 390/1280.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign client cart and order send`.

## RD-08A — Cliente: cuenta, pedidos y favoritos

- **Objetivo:** dar coherencia al área privada del cliente sin convertirla en modal.
- **Precondiciones:** 07B cerrada; task seleccionada.
- **Alcance:** `ClientAccountPage`, `ClientOrdersPage`, `ClientFavoritesPage`, detalle de orden, perfil y repetición; conservar cursor, confirmaciones y perfil.
- **Exclusiones:** no cambiar contratos de cuenta, favoritos ni repetición con cobro.
- **Archivos esperados:** páginas, estilos cliente, pruebas.
- **Criterios:** cuenta como página; tarjetas/tickets legibles; estados vacío/error; paginación; acciones claras; 390/1280; axe.
- **Verificación:** V-BRANCH + V-FE + V-VIS.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign client account and orders`.

## RD-08B — Cliente: registro por ticket

- **Objetivo:** integrar el registro por ticket con el sistema sin alterar su seguridad.
- **Precondiciones:** 06B y 08A cerradas; task seleccionada.
- **Alcance:** `TicketRegistrationPage`, formulario y estados; conservar token en memoria y login explícito.
- **Exclusiones:** no añadir registro abierto ni persistir tokens.
- **Archivos esperados:** `TicketRegistrationPage.tsx`, estilos, pruebas.
- **Criterios:** formulario sobrio; estados usado/vencido/éxito/error; copy claro; foco; 390/1280; axe.
- **Verificación:** V-BRANCH + V-FE + V-VIS.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): redesign ticket registration`.

## RD-09A — Landing, estados, 404 y diálogos

- **Objetivo:** unificar las superficies transversales con la identidad aprobada.
- **Precondiciones:** 05C y 08B cerradas; task seleccionada.
- **Alcance:** landing, 404 global/por área, denegación, sesión restringida, `ActorChangeDialog` y estilos de estado; conservar destinos y lógica de guards.
- **Exclusiones:** no cambiar router, guards, sesión ni permisos; solo presentación y markup accesible.
- **Archivos esperados:** `router.tsx` (presentación), `status-pages.css`, `ActorChangeDialog.tsx`, pruebas.
- **Criterios:** dos accesos claros; copy directo; foco/Escape; responsive; axe; sin contaminar áreas.
- **Verificación:** V-BRANCH + V-FE + V-VIS.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): unify landing and status surfaces`.

## RD-09B — Electron e impresión

- **Objetivo:** verificar y ajustar la experiencia de escritorio y la impresión del ticket.
- **Precondiciones:** 09A cerrada; task seleccionada.
- **Alcance:** ajustes presentacionales de Electron, recursos locales, ventana mínima/maximizada y `print.css`; conservar wrapper de seguridad y URL remota.
- **Exclusiones:** no cambiar el wrapper de seguridad, empaquetado, resolución HTTPS ni impresora física.
- **Archivos esperados:** estilos de impresión, ajustes mínimos de Electron/presentación, pruebas.
- **Criterios:** fuentes locales; sin overflow; ticket sin navegación; QR/totales; impresión a PDF; ventana mínima/maximizada.
- **Verificación:** V-BRANCH + V-FE + V-ELECTRON + V-PRINT.
- **Revisor / aceptación:** técnico y visual independientes; aceptación humana.
- **Commit esperado:** `feat(frontend-redesign): refine Electron and print surfaces`.

## RD-10A — Regresión integral, evidencia y aceptación final

- **Objetivo:** cerrar el rediseño con evidencia completa y sin regresiones.
- **Precondiciones:** 09B cerrada; task seleccionada; revisores confirmados.
- **Alcance:** ejecutar matriz completa; corregir fixtures/selectores; regenerar capturas aprobadas; actualizar `validation.md`; revisión técnica y visual final.
- **Exclusiones:** no introducir funcionalidad nueva ni ocultar diferencias actualizando baselines sin revisión.
- **Archivos esperados:** `specs/frontend-redesign-001/validation.md`, `evidence/**`, pruebas y baselines actualizados.
- **Criterios:** lint, typecheck, unit, componentes, E2E, visual, axe, build; fuentes offline; Electron; impresión; 320/390/1024/1280 y zoom 200 %; sin cambios backend; rama correcta; aceptación humana.
- **Verificación:** V-BRANCH + V-DOC + V-FE + V-VIS + V-FONTS + V-ELECTRON + V-PRINT.
- **Revisor / aceptación:** revisión independiente técnica y visual; aceptación final del responsable.
- **Commit esperado:** `docs(frontend-redesign): record final validation and evidence`.

---

## 4. Cierre de una task

1. Confirmar rama y estado Git.
2. Ejecutar la verificación aplicable y registrar resultados reales.
3. Revisar alcance: no archivos ajenos, no backend, no originales.
4. Obtener revisión técnica/visual cuando corresponda.
5. Registrar evidencia y aceptación en `validation.md`.
6. Crear el commit atómico propuesto solo si el responsable lo autoriza.
7. Informar hash real; no declarar push/merge sin ejecutarlos.

## 5. Aprobación

- **Backlog:** aprobado el 2026-12-04 al autorizar el inicio de las tasks.
- **Ejecución:** iniciada por RD-00A; cada task siguiente requiere selección expresa.
- **Rama:** `feat/frontend-redesign-001`; cualquier trabajo fuera de ella se detiene.
