# Plan técnico — SPEC-FE-REDESIGN-001

- **Fecha:** 2026-12-04.
- **Estado:** **aprobado por el responsable el 2026-12-04**, mediante «aprobación de plan y spec, haz las task». Autoriza redactar [las tasks](tasks.md); **no autoriza implementar código**.
- **Fuente:** [spec.md](spec.md), aprobada el 2026-12-04.
- **Rama de trabajo obligatoria:** `feat/frontend-redesign-001`, creada desde `dev` en `0d88429`.
- **Ubicación:** `specs/frontend-redesign-001/`.
- **Entrega de este documento:** plan técnico únicamente. No se modifican componentes, estilos, backend ni pruebas en esta entrega.

## 1. Resultado esperado y límites

Rediseñar la identidad visual de `frontend/unified` con el sistema «Comanda / barra», sin sustituir la lógica existente:

- Cliente: menú de barra, móvil primero, sin depender de imágenes.
- Terminal: POS, comanda, caja, cobro, ticket, cocina, historial y administración bajo una identidad operativa coherente.
- Superficies transversales: landing, estados, 404, cambio de actor y Electron.

Se conservan contratos, guards, sesión, CSRF, idempotencia, permisos, importes exactos, CSV, impresión y flujos de resultado incierto. No se prevén cambios backend, OpenAPI, esquema, migraciones, proveedores ni endpoints.

**Regla de gobierno:** todo el trabajo se realiza en `feat/frontend-redesign-001`. No se trabaja en `dev`, `main` ni en ramas de otras specs. No se hace push, merge, rebase ni reset sin autorización explícita. Cada task se cierra con un commit atómico que referencia su ID y esta spec.

## 2. Hallazgos que guían el plan

| Fuente | Hallazgo | Consecuencia |
| --- | --- | --- |
| `src/styles/base.css` | Reglas globales genéricas y botón azul `#1d4ed8` | Sustituir por primitivas basadas en tokens; migrar por superficie |
| `src/styles/terminal/tokens.css` | Tokens Nordic Mint y familia Outfit/Inter sin carga real | Crear un sistema único de tokens; cargar fuentes locales |
| `src/styles/client/shell-auth.css` | Paleta café/crema y Plus Jakarta Sans sin carga real | Reemplazar por tokens de cliente; conservar aislamiento `.client-layout` |
| `src/styles/status-pages.css` | Tercera paleta para landing/estados | Unificar con tokens compartidos y variantes por área |
| `src/styles/terminal/admin-*.css` | Varias capas de overrides, azul brillante y sidebar oscuro | Consolidar en primitivas y estilos de sección, no en parches |
| `index.html` | Sin enlaces de fuentes ni `@font-face` | Añadir fuentes locales y verificar carga en navegador/Electron |
| `src/app/router.tsx` | Rutas y guards vigentes | No cambiar rutas, permisos ni destinos |
| `package.json` | React, Router, Vite, Vitest, Playwright, axe, Electron | Sin dependencias nuevas; gráficas SVG/CSS existentes |
| Suite visual | 19 pruebas desalineadas en una ejecución de referencia | Corregir fixtures/selectores y baselines antes de aceptar el rediseño |

Las rutas de archivos nuevas son orientativas. Las tasks fijarán cambios mínimos tras revisar los vecinos. No se autoriza refactorizar áreas ajenas para alcanzar una estructura ideal.

## 3. Estrategia general

### 3.1 Capas de estilo

Orden objetivo de carga:

1. **Tokens compartidos:** color, tipografía, espaciado, radios, sombras, foco, movimiento.
2. **Reset/base mínima:** solo box-sizing, body, tipografía base, foco y utilidades imprescindibles.
3. **Primitivas:** botón, enlace-acción, input, select, textarea, checkbox, chip, panel, tabla, alerta, diálogo, skeleton.
4. **Estilos de área:** `.terminal-layout` y `.client-layout`, con variables locales.
5. **Estilos de superficie:** POS, caja, cocina, administración, menú, cuenta.
6. **Estilos de impresión:** ticket.

No se usan reglas globales de elemento (`button`, `table`, `svg`) para la identidad. Las primitivas se aplican por clase. Se evita `!important` salvo excepción documentada.

### 3.2 Migración

- **No big-bang.** Se migra por superficie con aceptación por bloque.
- Primero se introducen tokens y primitivas sin cambiar la apariencia; después se sustituyen estilos heredados superficie por superficie.
- Al cerrar cada superficie se eliminan los overrides que ya no se usan y se comprueba que cliente/terminal no se contaminan.
- `base.css` se reduce de forma incremental; no se elimina de golpe hasta que todas las superficies usen primitivas.

### 3.3 Fuentes locales

- Archivo variable y Spline Sans Mono, licencia OFL, archivos `.woff2` versionados en `src/assets/fonts/` o `public/fonts/`.
- `@font-face` con `font-display: swap`, `font-weight` y `font-stretch` correctos.
- Fallback: `system-ui, -apple-system, 'Segoe UI', sans-serif` y `ui-monospace, 'Cascadia Mono', monospace`.
- Verificación: `document.fonts.check('16px Archivo')`, `document.fonts.check('16px "Spline Sans Mono"')`, captura con red bloqueada y Electron.
- No se solicita ninguna fuente a Google Fonts ni a un CDN.

## 4. Arquitectura de estilos propuesta

```text
src/styles/
  tokens.css                 # sistema único compartido
  base.css                   # reset mínimo + tipografía + foco
  primitives.css             # botones, inputs, chips, paneles, tablas, alertas
  terminal/
    terminal.css             # shell y composición general
    pos.css                  # catálogo + comanda + personalización
    cash.css                 # caja, cobro, ticket, historial
    kitchen.css              # cocina y disponibilidad
    admin.css                # shell, dashboard, catálogo, personal, etc.
  client/
    client.css               # shell, acceso, menú, carrito, cuenta
  print.css                  # ticket
```

Los archivos actuales se conservan hasta que su superficie se migre. Las tasks pueden fusionar o renombrar archivos si el cambio reduce duplicación sin ampliar el alcance.

## 5. Mapa de superficies y prioridad

| Fase | Superficie | Archivos principales | Dependencia |
| --- | --- | --- | --- |
| RD-00 | Tokens, fuentes, primitivas, base | `styles/tokens.css`, `styles/base.css`, `styles/primitives.css`, `assets/fonts/*` | Ninguna |
| RD-01 | Terminal shell, bienvenida, acceso | `layouts/TerminalLayout.tsx`, `TerminalWelcomePage.tsx`, `TerminalAuthPage.tsx`, `styles/terminal/terminal.css` | RD-00 |
| RD-02 | POS, comanda, personalización | `PosPage.tsx`, `ProductCustomizationDialog.tsx`, `styles/terminal/pos.css` | RD-01 |
| RD-03 | Caja, cobro, ticket, historial | `CashSessionPanel.tsx`, `CashPaymentPage.tsx`, `ProtectedTicket.tsx`, `HistoryPage.tsx`, `styles/terminal/cash.css` | RD-02 |
| RD-04 | Cocina y disponibilidad | `KitchenPage.tsx`, `AvailabilityPage.tsx`, `styles/terminal/kitchen.css` | RD-01 |
| RD-05 | Administración | `AdminPage.tsx`, `admin/**`, `styles/terminal/admin.css` | RD-01, RD-03 |
| RD-06 | Cliente shell, acceso, recuperación | `ClientLayout.tsx`, `ClientAuthPage.tsx`, `PinInput.tsx`, `PinRecovery*`, `styles/client/client.css` | RD-00 |
| RD-07 | Menú, personalización, carrito, envío | `ClientCatalogPage.tsx`, `ClientCart.tsx`, `ClientCartDrawer.tsx`, `styles/client/client.css` | RD-06 |
| RD-08 | Cuenta, pedidos, favoritos, registro | `ClientAccountPage.tsx`, `ClientOrdersPage.tsx`, `ClientFavoritesPage.tsx`, `TicketRegistrationPage.tsx`, `styles/client/client.css` | RD-06, RD-07 |
| RD-09 | Landing, estados, diálogos, Electron, impresión | `router.tsx` (solo presentación), `status-pages.css`, `ActorChangeDialog.tsx`, `styles/print.css` | RD-01, RD-06 |
| RD-10 | Evidencia, pruebas, baselines, aceptación | `specs/frontend-redesign-001/evidence/**`, `e2e/**` | Todas |

## 6. Fases detalladas

### RD-00 — Fundación visual

**Objetivo:** introducir el sistema sin cambiar todavía la composición de las pantallas.

- Crear tokens compartidos y variantes de área.
- Empaquetar Archivo y Spline Sans Mono; verificar licencia y carga.
- Crear primitivas accesibles: botón primario/secundario/peligro, input, select, textarea, checkbox, chip, panel, tabla, alerta, diálogo.
- Reducir `base.css` a reset mínimo y reglas de foco.
- Definir utilidades de foco, `visually-hidden`, `skip-link` y `prefers-reduced-motion`.

**Aceptación:** una página de muestra interna o la pantalla de bienvenida usa las primitivas sin regresiones; axe 0; fuentes cargan sin red; no se contamina cliente/terminal.

### RD-01 — Shell, bienvenida y acceso de terminal

- Barra superior compacta con marca, navegación, sesión y estado de caja.
- Bienvenida con reloj, estado de cafetería y acción «Empezar».
- Acceso de personal con formulario único, errores y estados de sesión.
- Navegación con `aria-current`, foco y responsive 1024/1280.

**Aceptación:** capturas 1024/1280, Electron, teclado, axe; guards y destinos intactos.

### RD-02 — POS y comanda

- Franja superior de estado/acciones; catálogo en filas; comanda pegajosa.
- Estados de catálogo vacío/error/agotado; caja cerrada; comanda vacía/con líneas.
- Personalización adaptada a POS sin tocar la lógica compartida con cliente.
- Copy y nombres accesibles actualizados; pruebas de componentes/E2E ajustadas.

**Aceptación:** capturas 1024/1280, axe, sin scroll horizontal, flujo de agregar/editar/eliminar, foco y Electron.

### RD-03 — Caja, cobro, ticket e historial

- Caja como libro de turno; diferencia protagonista.
- Cobro con total, efectivo, cambio confirmado por API y estados inciertos.
- Ticket cálido, mono, QR y sello; impresión aislada.
- Historial con filtros, tabla, paginación y reimpresión.

**Aceptación:** estados propia/ajena, abierta/cerrada, incierta, ticket válido/vencido, impresión, axe, Electron.

### RD-04 — Cocina y disponibilidad

- Tablero *pass* con columnas, tiempos y umbrales.
- Disponibilidad con toggles grandes por producto/categoría/opción.
- Estados vacío, error, conflicto y actualización manual.

**Aceptación:** capturas 1024/1280, legibilidad a distancia, axe, teclado.

### RD-05 — Administración

- Rail lateral único; eliminar duplicación con la barra superior de secciones.
- Dashboard con franja de métricas y gráficas coherentes.
- Catálogo, opciones, personal, clientes, pedidos, ventas, caja, analítica y configuración.
- Conservar CSV, filtros, paginación, validaciones y bloqueos.

**Aceptación:** todas las secciones, denegación CAJERO, tablas con scroll interno, axe, 1024/1280, Electron.

### RD-06 — Cliente: shell, acceso y recuperación

- Cabecera de marca con estado de cafetería; barra inferior «Tu comanda» en móvil.
- Acceso con pestañas Cuenta/Invitado; PIN tipo píldora; recuperación y verificación.
- Aislamiento estricto de estilos de cliente.

**Aceptación:** 390/1280, axe, teclado, logo local, reflow 320, sin contaminación de terminal.

### RD-07 — Menú, personalización, carrito y envío

- Menú por categorías con filas tipográficas, precios mono y acción de agregar.
- Personalización en panel inferior/modal; foco y límites.
- Carrito y envío con estados pendiente/incierto/confirmado; sin cobro.
- Favoritos y repetición sin alterar precios actuales.

**Aceptación:** 390/1280, productos sin imagen/agotados/nombres largos, axe, teclado, capturas de carrito vacío/lleno/error.

### RD-08 — Cuenta, pedidos, favoritos y registro

- Cuenta como página, no modal; perfil, favoritos, historial y detalle.
- Paginación por cursor y confirmación explícita intactas.
- Registro por ticket sobrio, token solo en memoria.

**Aceptación:** 390/1280, axe, estados vacío/lleno/error, sin datos demo.

### RD-09 — Transversales, Electron e impresión

- Landing con dos accesos.
- 404, denegación, sesión restringida y cambio de actor.
- Electron: ventana mínima y maximizada, sin recursos externos.
- Impresión: solo ticket.

**Aceptación:** capturas, axe, teclado, Escape, foco devuelto, impresión a PDF.

### RD-10 — Evidencia y aceptación final

- Regenerar capturas aprobadas por superficie y estado.
- Actualizar fixtures, selectores y baselines visuales.
- Ejecutar suite completa: lint, typecheck, unit, componentes, E2E, visual, axe, build.
- Revisión independiente técnica y visual.
- Aceptación humana por bloque y registro en `VALIDATION.md`.

## 7. Estrategia de pruebas

### Pruebas existentes

- `npm.cmd run lint`
- `npm.cmd run typecheck`
- `npm.cmd run test`
- `npm.cmd run test:components`
- `npm.cmd run test:e2e`
- `npx.cmd playwright test -c playwright.visual.config.ts`
- `npm.cmd run build`

### Pruebas a añadir o actualizar

- Carga local de fuentes: `document.fonts.check` y captura con red bloqueada.
- No contaminación: estilos de cliente no alteran terminal y viceversa.
- Responsive: 320/390/1024/1280, zoom 200 %, sin scroll horizontal.
- Accesibilidad: axe en cada superficie y estado; foco, teclado, Escape, `aria-current`.
- Estados reales: carga, vacío, error, denegación, incierto, éxito, contenido largo.
- Impresión: ticket sin navegación, QR y totales.
- Electron: ventana mínima y maximizada.

### Suite visual

Antes de tomar baselines:

1. Corregir fixtures y selectores desalineados.
2. Verificar que cada spec reproduce el estado actual.
3. Separar capturas de referencia y capturas de resultado.
4. Aprobar baselines por superficie con el responsable.
5. Versionar evidencia en `specs/frontend-redesign-001/evidence/`.

No se aceptan capturas rotas, con datos demo no autorizados o con recursos externos.

## 8. Flujo de rama y commits

### Rama

- `feat/frontend-redesign-001`.
- Creada desde `dev` en `0d88429`.
- Todo cambio de esta spec se realiza en esa rama.
- No se trabaja en `dev`, `main` ni en ramas de otras specs.
- No se hace push, merge, rebase ni reset sin autorización explícita.

### Commits

- Un commit atómico por task.
- Mensaje: `feat(frontend-redesign): <task-id> <resumen>`.
- Incluye solo archivos de la task.
- No incluye artefactos de `test-results/`, capturas temporales ni secretos.
- Referencia la spec en el cuerpo del commit.

### Verificación antes de cerrar una task

```powershell
git branch --show-current   # debe ser feat/frontend-redesign-001
git status --short
git diff --check
```

Si la rama no es la correcta, se detiene la task y se informa. No se "arregla" cambiando de rama sin autorización.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Fuentes con licencia o carga incorrecta | Verificar OFL, versionar `.woff2`, probar offline y Electron |
| Suite visual obsoleta | Corregir fixtures/selectores antes de baselines |
| CSS heredado con alta especificidad | Migración por superficie; eliminar overrides al cerrar |
| Regresiones por markup | Conservar contratos y pruebas; revisión independiente |
| Alcance grande | Fases con aceptación separada |
| Administración densa | No perder tablas, filtros, paginación, CSV ni estados |
| Electron sin red | Recursos locales, sin CDN |
| Contaminación cliente/terminal | Selectores aislados y pruebas de no contaminación |
| Cambios de rama accidental | Verificación obligatoria antes de cada task/commit |

## 10. Puertas de aprobación

1. **Aprobación de esta spec y plan:** 2026-12-04, ya otorgada.
2. **Aprobación de tasks:** [backlog redactado](tasks.md); sin aprobación del backlog y selección expresa de una task no se implementa.
3. **Aprobación por fase:** al cerrar RD-00, RD-01, RD-02, RD-03, RD-04, RD-05, RD-06, RD-07, RD-08 y RD-09.
4. **Aceptación final:** RD-10, con evidencia completa y revisión independiente.

Ninguna aprobación documental autoriza por sí sola un push, merge o despliegue.

## 11. Criterios de terminado del plan

- Todas las fases cerradas con evidencia y aceptación.
- Sistema de tokens aplicado en todas las superficies.
- Fuentes locales operativas en navegador y Electron.
- Suite funcional y visual actualizada y aprobada.
- Axe, teclado, zoom, reduced motion y responsive verificados.
- Impresión de ticket verificada.
- Sin cambios en backend, contratos, permisos ni originales.
- Rama `feat/frontend-redesign-001` con commits atómicos y trazables.

## 12. Próximo paso

[Las tasks](tasks.md) ya están redactadas con tareas atómicas por fase, archivos previstos, criterios de aceptación, comandos y evidencia. Quedan pendientes de aprobación propia y de autorización de ejecución; no se inicia implementación por aprobar documentación.
