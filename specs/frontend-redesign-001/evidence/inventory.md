# RD-00A — Inventario del estado actual

- **Task:** RD-00A.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Commit base de la task:** `4f64f44`.
- **Método:** lectura estática de código, estilos, rutas, pruebas y evidencia versionada. No se ejecutaron flujos live ni se modificó código.
- **Uso:** línea base “antes” del rediseño. No es una aceptación del diseño actual.

## 1. Alcance inventariado

- `frontend/unified/src/app/router.tsx`
- `frontend/unified/src/layouts/`
- `frontend/unified/src/features/clientes/`
- `frontend/unified/src/features/terminal/`
- `frontend/unified/src/shared/`
- `frontend/unified/src/styles/`
- `frontend/unified/src/main.tsx`, `index.html`, `package.json`
- `frontend/unified/e2e/visual/`
- `frontend/docs/specs/frontend-visual-migration/evidence/`

## 2. Rutas y superficies

| Área | Ruta | Componente principal | Superficie |
| --- | --- | --- | --- |
| Global | `/` | `LandingPage` | landing |
| Global | `/cambiar-nip` | `PinChangeRequiredPage` | sesión restringida |
| Global | `*` | `NotFoundPage` | 404 |
| Cliente | `/cliente` | `ClientAuthPage` | acceso |
| Cliente | `/cliente/iniciar-sesion` | `ClientAuthPage` | acceso |
| Cliente | `/cliente/registro-ticket` | `TicketRegistrationPage` | registro |
| Cliente | `/cliente/verificar-correo` | `EmailVerificationPage` | verificación |
| Cliente | `/cliente/recuperar-nip/solicitar` | `PinRecoveryRequestPage` | recuperación |
| Cliente | `/cliente/recuperar-nip` | `PinRecoveryPage` | recuperación |
| Cliente | `/cliente/menu` | `ClientCatalogPage` | menú |
| Cliente | `/cliente/cuenta` | `ClientAccountPage` | cuenta |
| Cliente | `/cliente/pedidos` | `ClientOrdersPage` | pedidos |
| Cliente | `/cliente/favoritos` | `ClientFavoritesPage` | favoritos |
| Terminal | `/terminal` | `TerminalWelcomePage` | bienvenida |
| Terminal | `/terminal/acceso` | `TerminalAuthPage` | acceso personal |
| Terminal | `/terminal/pos` | `PosPage` | POS + comanda |
| Terminal | `/terminal/caja` | redirección a POS | legado |
| Terminal | `/terminal/cobro` | `CashPaymentPage` | cobro |
| Terminal | `/terminal/historial` | `HistoryPage` | historial |
| Terminal | `/terminal/cocina` | `KitchenPage` | cocina |
| Terminal | `/terminal/disponibilidad` | `AvailabilityPage` | disponibilidad |
| Terminal | `/terminal/administracion/*` | `AdminPage` | administración |
| Terminal | `*` | 404 de área | estado |

Las guardas separan visitante, CLIENTE, CAJERO, PREPARACION y ADMINISTRADOR. El rediseño no debe alterarlas.

## 3. Inventario de estilos

- **31 archivos CSS**, **3.746 líneas no vacías**.
- `base.css`: 344 líneas no vacías; reglas globales, botones y formularios genéricos.
- Terminal: **23 archivos**; `pos-order.css` (307), `shell-welcome.css` (319), `admin-customers.css` (325), `admin-charts.css` (291), `pos-catalog.css` (154).
- Cliente: 6 archivos; `shell-auth.css` (135), `cart-drawer.css` (174), `cart-customization.css` (74).
- Transversal: `status-pages.css` (134).
- Total: 1 base + 1 transversal + 6 cliente + 23 terminal = 31 archivos.
- No hay capa única de tokens compartidos; cada área declara sus propias variables y colores.

### 3.1 Paletas detectadas

| Fuente | Valores dominantes | Observación |
| --- | --- | --- |
| Terminal | `#0f172a`, `#2563eb`, `#64748b`, `#e2e8f0` | Nordic Mint; azul de acento |
| Cliente | `#fcf9f6`, `#0f0301`, `#974818`, `#713419` | Café/crema |
| `base.css` | `#1d4ed8`, `#1e3a8a`, `#475569`, `#cbd5e1` | Tercera paleta genérica |
| Administración | `#2563eb`, `#0b1120`, `#7dd3fc`, series variadas | Azul brillante + sidebar oscuro |

No hay una fuente única de verdad para color.

### 3.2 Tipografía

- `--term-font-family`: `'Outfit', 'Inter', -apple-system, ...`.
- Cliente y estados: `'Plus Jakarta Sans', 'Segoe UI', sans-serif`.
- **No existe `@font-face` ni enlace a Google Fonts en `index.html`.**
- Consecuencia: navegador y Electron usan Segoe UI/system-ui. La identidad tipográfica declarada no se ejecuta.
- `base.css` usa `system-ui`; los formularios administrativos usan `monospace`.

### 3.3 Radios y sombras

- Terminal: radios 8/14/20/32; tarjetas 16; botones pill en varios módulos.
- Cliente: radios 0.5–1.5rem y botones pill.
- `base.css`: radios 0.375–0.5rem.
- Sombras múltiples y no sistematizadas (`0 1px 3px`, `0 4px 18px`, `0 20px 40px`, etc.).

## 4. Evidencia visual existente

| Ruta | Contenido | Estado |
| --- | --- | --- |
| `frontend/docs/specs/frontend-visual-migration/evidence/HYB-03/` | bienvenida, acceso y POS de terminal | referencia histórica aprobada según `FRONTEND-VISUAL-MIGRATION-STATUS.md` y `FRONTEND-VISUAL-MIGRATION-VALIDATION.md` |
| `.../HYB-04/` | acceso, menú y personalización de cliente | referencia histórica aprobada según los mismos registros |
| `.../HYB-05/` | bienvenida y Electron | referencia histórica aprobada según los mismos registros |
| `frontend/unified/test-results/visual/` | capturas temporales de ejecuciones | no versionada, no aprobada |

Las referencias históricas documentan la migración anterior, no el rediseño «Comanda / barra». Se usan solo como “antes”. Los `evidence.md` individuales de HYB-03/04/05 pueden indicar «pendiente»; la fuente de la aprobación es el registro de cierre (`STATUS`/`VALIDATION`), no una cabecera aislada.

## 5. Estado de la suite visual

Diagnóstico previo reportado durante la planificación del 2026-12-04, **no reproducido dentro de RD-00A** y sin artefacto versionado. Se ejecutaron cinco specs visuales (login, caja, cocina/disponibilidad, admin shell y catálogo cliente) con el comando:

```powershell
npx.cmd playwright test -c playwright.visual.config.ts `
  e2e/visual/hyb06-staff-login.visual.spec.ts `
  e2e/visual/hyb09-cash-session.visual.spec.ts `
  e2e/visual/hyb12-kitchen-availability.visual.spec.ts `
  e2e/visual/hyb14-admin-shell.visual.spec.ts `
  e2e/visual/hyb19-client-catalog.visual.spec.ts
```

Resultado reportado: **9 aprobadas, 19 fallidas**. No es el total de la suite; demuestra desalineación, no un veredicto global. Al no haberse conservado el artefacto en la rama, este dato se trata como diagnóstico de planificación y debe reproducirse antes de usarlo como línea base.

Causas observadas:

1. Fixtures/selectores esperan textos o clases que ya cambiaron:
   - dashboard esperaba «Dashboard y corte»; la UI muestra «Administración» y «Resumen del periodo».
   - disponibilidad esperaba `.availability-item` y «● Disponible».
   - cocina esperaba opciones «Grande» con un fixture distinto.
   - cliente esperaba el menú visible; el guard actual redirige al acceso.
2. Cambios reales de UI sin actualización de pruebas.
3. Peticiones no mockeadas (`/admin/cash-sessions`) en escenarios de caja.
4. Algunos fallos son de la prueba, no de la UI.

Consecuencia: **no se pueden tomar baselines nuevos hasta corregir fixtures y selectores** (RD-10A / tasks afectadas).

## 6. Inventario por superficie

| Superficie | Componentes clave | Estilos | Riesgo visual |
| --- | --- | --- | --- |
| Landing/estados | `router.tsx`, `status-pages.css` | tercera paleta | inconsistencia de marca |
| Shell terminal | `TerminalLayout` | `shell-welcome.css` | navegación pill, poca jerarquía |
| Bienvenida | `TerminalWelcomePage` | `shell-welcome.css` | tarjeta de reloj genérica |
| Acceso personal | `TerminalAuthPage` | `staff-login.css` | card centrada, tono genérico |
| POS | `PosPage`, `PosTotals`, `ProductCustomizationDialog` | `pos-catalog.css`, `pos-order.css` | tres tarjetas superiores, comanda secundaria |
| Caja | `CashSessionPanel` | `cash-session.css` | métricas y arqueo con poca jerarquía |
| Cobro/ticket | `CashPaymentPage`, `CashPaymentPanel`, `ProtectedTicket` | `cash-payment.css`, `protected-ticket.css` | total y estados mejorables |
| Historial | `HistoryPage` | `history.css` | tabla funcional, poca identidad |
| Cocina | `KitchenPage`, `KitchenHistory` | `kitchen-availability.css` | tarjetas planas, lectura a distancia |
| Disponibilidad | `AvailabilityPage` | `kitchen-availability.css` | lista simple, estados poco visibles |
| Administración | `AdminPage`, dashboard, analytics | `admin-*.css` | azul brillante, sidebar y barra duplicados |
| Cliente acceso | `ClientAuthPage`, `PinInput` | `shell-auth.css` | hero marrón + dos cards |
| Cliente menú | `ClientCatalogPage` | `catalog.css` | rejilla 2 columnas, placeholder dominante |
| Cliente carrito | `ClientCart`, `ClientCartDrawer` | `cart-*.css` | panel funcional, jerarquía mejorable |
| Cliente cuenta | `ClientAccountPage` | `account.css` | tarjetas y tablas genéricas |
| Registro | `TicketRegistrationPage` | `registration.css` | formulario básico |

## 7. Hallazgos que condicionan el rediseño

1. **No hay sistema de tokens.** Hay tres paletas y variables locales.
2. **Las fuentes no se cargan.** La identidad tipográfica es nominal.
3. **La administración es el área más divergente.** Su shell y sus formularios no comparten el lenguaje del POS.
4. **El POS prioriza la configuración sobre la comanda.** La superficie de trabajo no refleja la tarea principal.
5. **El cliente depende de imágenes ausentes.** El placeholder ocupa más que el producto.
6. **La suite visual no es confiable como baseline.** Debe repararse antes de aceptar capturas.
7. **La base de accesibilidad es aprovechable.** Skip links, foco, axe y reduced motion ya existen.
8. **El aislamiento por área es una fortaleza.** `.client-layout` y `.terminal-layout` permiten migrar sin contaminar.

## 8. Límites del inventario

- No se ejecutaron flujos con API real ni base de datos.
- No se validó Electron en esta task.
- No se midió contraste de cada combinación; se hará en las tasks visuales.
- No se afirma que la suite completa falle: solo la ejecución dirigida descrita.
- Los conteos de líneas y archivos corresponden al commit `4f64f44`.
