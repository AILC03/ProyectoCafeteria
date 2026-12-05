# Validación — SPEC-FE-REDESIGN-001

- **Spec:** [spec.md](spec.md)
- **Plan:** [plan.md](plan.md)
- **Tasks:** [tasks.md](tasks.md)
- **Rama:** `feat/frontend-redesign-001`
- **Última actualización:** 2026-12-04.

## 1. Reglas de registro

- Solo se registra evidencia real ejecutada en esta rama.
- Una task no se declara terminada sin verificación aplicable, revisión independiente y aceptación cuando corresponda.
- Las capturas temporales de `test-results/` no cuentan como evidencia aprobada.
- No se registran pruebas no ejecutadas, aprobaciones inventadas ni resultados live sin entorno autorizado.

## 2. Estado del backlog

| Task | Estado | Evidencia | Revisión / aceptación |
| --- | --- | --- | --- |
| RD-00A | Aprobada con observaciones; correcciones aplicadas; pendiente aceptación | `evidence/reference.md`, `evidence/inventory.md` | Revisión independiente `frontend-reviewer`: APROBADA CON OBSERVACIONES, sin bloqueantes; observaciones corregidas |
| RD-00B | Implementada; pendiente revisión | `evidence/RD-00B-fonts.md`; pruebas de fuentes 2/2 | Pendiente revisión independiente y aceptación |
| RD-00C | Implementada; pendiente revisión | `evidence/RD-00C-primitives.md` | Pendiente revisión independiente y aceptación |
| RD-01A | Implementada; pendiente revisión | `evidence/RD-01A-shell.md`; capturas 1024/1280 | Pendiente revisión independiente y aceptación |
| RD-01B | Implementada; pendiente revisión | `evidence/RD-01B-auth.md`; capturas 1024/1280 | Pendiente revisión independiente y aceptación |
| RD-02A | Implementada; pendiente revisión | `evidence/RD-02A-pos-catalog.md`; capturas 1024/1280 | Pendiente revisión independiente y aceptación |
| RD-02B | Implementada; pendiente revisión | `evidence/RD-02B-order.md`; capturas comanda/personalización | Pendiente revisión independiente y aceptación |
| RD-03A | Implementada; pendiente revisión | `evidence/RD-03A-cash.md`; captura de cierre | Pendiente revisión independiente y aceptación |
| RD-03B | Implementada; pendiente revisión | `evidence/RD-03B-payment.md`; capturas cobro/ticket | Pendiente revisión independiente y aceptación |
| RD-03C | Implementada; pendiente revisión | `evidence/RD-03C-history.md`; capturas lista/ticket | Pendiente revisión independiente y aceptación |
| RD-04A | Implementada; pendiente revisión | `evidence/RD-04A-kitchen.md`; captura de tablero | Pendiente revisión independiente y aceptación |
| RD-04B | Implementada; pendiente revisión | `evidence/RD-04B-availability.md`; captura de disponibilidad | Pendiente revisión independiente y aceptación |
| RD-05A | Implementada; pendiente revisión | `evidence/RD-05A-admin-shell.md`; captura de dashboard | Pendiente revisión independiente y aceptación |
| RD-05B | Implementada; pendiente revisión | `evidence/RD-05B-admin-modules.md`; captura de catálogo | Pendiente revisión independiente y aceptación |
| RD-05C | Implementada; pendiente revisión | `evidence/RD-05C-admin-operations.md`; captura de Pedidos | Pendiente revisión independiente y aceptación |
| RD-06A | Implementada; pendiente revisión | `evidence/RD-06A-client-shell.md`; capturas 390/1280 | Pendiente revisión independiente y aceptación |
| RD-06B | Implementada; pendiente revisión | `evidence/RD-06B-client-recovery.md`; capturas 390/1280 | Pendiente revisión independiente y aceptación |
| RD-07A | Implementada; pendiente revisión | `evidence/RD-07A-client-menu.md`; capturas 390/1280 | Pendiente revisión independiente y aceptación |
| RD-07B | Implementada; pendiente revisión | `evidence/RD-07B-client-cart.md`; capturas personalización/carrito | Pendiente revisión independiente y aceptación |
| RD-08A | Implementada; pendiente revisión | `evidence/RD-08A-client-account.md`; captura de pedidos | Pendiente revisión independiente y aceptación |
| RD-08B | Implementada; pendiente revisión | `evidence/RD-08B-client-registration.md`; captura de formulario | Pendiente revisión independiente y aceptación |
| RD-09A | Implementada; pendiente revisión | `evidence/RD-09A-landing-status.md`; capturas landing/404 | Pendiente revisión independiente y aceptación |
| RD-09B | Implementada; pendiente revisión | `evidence/RD-09B-electron-print.md`; captura Electron | Pendiente revisión independiente y aceptación |
| RD-10A | Validación técnica completada; aceptación pendiente | `evidence/RD-10A-final.md`; suite visual 38/38 | Pendiente aceptación humana y revisión visual final |

## 3. RD-00A — Referencia visual e inventario

### Alcance ejecutado

- Inventario de rutas, componentes, estilos, tokens, evidencia visual y suite de pruebas.
- Referencia «Comanda / barra» con tokens, tipografía, composiciones y matriz de estados.
- Registro de la deriva de la suite visual.

### Archivos

- `specs/frontend-redesign-001/evidence/reference.md`
- `specs/frontend-redesign-001/evidence/inventory.md`
- `specs/frontend-redesign-001/validation.md`

### Verificación ejecutada

- `git branch --show-current` → `feat/frontend-redesign-001`.
- `git status --short` → solo documentos de la spec.
- `git diff --check` → sin errores.
- Lectura estática de `frontend/unified/src`, `src/styles`, `e2e/visual`, `package.json`, `index.html`.
- Conteo de estilos: 31 archivos CSS, 3.746 líneas.

### Evidencia

- Inventario: [evidence/inventory.md](evidence/inventory.md).
- Referencia: [evidence/reference.md](evidence/reference.md).

### Autorización y trazabilidad

- El responsable aprobó spec y plan el 2026-12-04 y autorizó iniciar la ejecución con «haz commit de estos cambios y empieza con las task».
- RD-00A es la primera task del orden sugerido. El commit documental previo es `4f64f44`.

### Límites

- No se ejecutaron flujos live.
- No se validó Electron en esta task.
- No se tomaron capturas aprobadas.
- La ejecución dirigida de la suite visual (9 aprobadas / 19 fallidas) fue un diagnóstico de planificación, no reproducido dentro de RD-00A ni respaldado por un artefacto versionado. Debe reproducirse antes de usarse como línea base.

### Revisión

- Revisión independiente `frontend-reviewer` (2026-12-04): **APROBADA CON OBSERVACIONES**, sin bloqueantes.
- Observaciones corregidas: conteo de 23 archivos CSS de terminal, aclaración de líneas no vacías, fuente de aprobación HYB, matriz de roles y trazabilidad del diagnóstico visual.
- Aceptación del responsable: pendiente.

### Criterio de cierre

La task se cerrará como terminada cuando el responsable acepte la referencia. Hasta entonces permanece aprobada con observaciones corregidas, no cerrada.

## 4. RD-00B — Tokens, fuentes locales y base mínima

### Alcance ejecutado

- Tokens compartidos de color, tipografía, espaciado, radios, sombras, foco y movimiento.
- Fuentes locales Archivo y Spline Sans Mono con licencia OFL.
- Familia base y familias de terminal/cliente/estados desde `--font-ui`.
- Prueba visual de carga local en Chromium y Electron.

### Archivos

- `frontend/unified/src/styles/tokens.css`
- `frontend/unified/src/assets/fonts/*`
- `frontend/unified/src/main.tsx`
- `frontend/unified/src/styles/base.css`
- `frontend/unified/src/styles/terminal/tokens.css`
- `frontend/unified/src/styles/client/shell-auth.css`
- `frontend/unified/src/styles/status-pages.css`
- `frontend/unified/e2e/visual/foundation-fonts.visual.spec.ts`
- [evidence/RD-00B-fonts.md](evidence/RD-00B-fonts.md)

### Verificación ejecutada

- `npm.cmd run typecheck` → 0 diagnósticos.
- `npm.cmd run lint` → 0 errores/warnings.
- `npm.cmd run test` → 954/954.
- `npm.cmd run build` → correcto; fuentes emitidas en `dist/assets/`.
- `npx.cmd playwright test -c playwright.visual.config.ts e2e/visual/foundation-fonts.visual.spec.ts` → 2/2.
- `npm.cmd run test:e2e` → 105/124; 19 fallos preexistentes de suite desalineada, ajenos a fuentes.
- `git diff --check` → sin errores.

### Evidencia visual

- [fonts-chromium-1280x800.png](evidence/RD-00B/fonts-chromium-1280x800.png)
- [fonts-electron-1280x800.png](evidence/RD-00B/fonts-electron-1280x800.png)

### Límites

- No se aplicaron todavía los colores de área; eso corresponde a las tasks de superficie.
- `base.css` no se redujo a reset completo; la limpieza incremental continúa en RD-00C.
- La suite funcional conserva fallos preexistentes que atenderá RD-10A.

### Revisión

- Revisión independiente `frontend-reviewer` (2026-12-04): **APROBADA CON OBSERVACIONES**, sin bloqueantes.
- Observaciones resueltas: botón genérico sin azul, prueba con bloqueo de hosts externos, fallback tipográfico, foco tokenizado y `--signal-strong` para contraste AA.
- Aceptación del responsable: pendiente.

### Criterio de cierre

La task se cerrará como terminada cuando el responsable acepte la base tipográfica y visual.

## 5. RD-00C — Primitivas compartidas y limpieza controlada

### Alcance ejecutado

- Contrato `.ui-*` para botones, campos, chips, paneles, tablas, alertas, diálogos y utilidades.
- Importación después de `base.css`.
- Sin aplicación automática a componentes existentes.

### Archivos

- `frontend/unified/src/styles/primitives.css`
- `frontend/unified/src/main.tsx`
- [evidence/RD-00C-primitives.md](evidence/RD-00C-primitives.md)

### Verificación ejecutada

- `npm.cmd run typecheck` → 0.
- `npm.cmd run lint` → 0.
- `npm.cmd run build` → correcto.
- `npm.cmd run test` → 954/954.
- `git diff --check` → sin errores.

### Revisión

- Revisión independiente: pendiente.
- Aceptación del responsable: pendiente.

### Criterio de cierre

La task se cerrará cuando la revisión no encuentre bloqueantes y el responsable acepte el contrato de primitivas.

## 10. RD-10A — Validación integral

### Alcance ejecutado

- Suite unitaria/componentes completa.
- Suite visual vigente (foundation, harness y RD-01…RD-09).
- Electron e impresión.
- Separación de la suite histórica `hyb*` de `SPEC-FE-VIS-001`.

### Verificación ejecutada

- `npm.cmd run typecheck` → 0.
- `npm.cmd run lint` → 0.
- `npm.cmd run test` → 954/954.
- `npm.cmd run build` → correcto.
- `npm.cmd run test:e2e` → 105/124; 19 fallos heredados documentados.
- `npx.cmd playwright test -c playwright.visual.config.ts` → **38/38**.
- `npx.cmd playwright test e2e/electron.spec.ts e2e/history.spec.ts` → 11/11.

### Evidencia

- [evidence/RD-10A-final.md](evidence/RD-10A-final.md)

### Límites

- La aceptación humana y la revisión visual final siguen pendientes.
- Los 19 fallos funcionales heredados no se declaran resueltos.
- La suite HYB histórica se conserva con `VISUAL_INCLUDE_LEGACY=1` y no forma parte de la aceptación actual.

### Decisión de suite

La suite `hyb*` se excluye por defecto de `playwright.visual.config.ts` porque documenta la fidelidad de `SPEC-FE-VIS-001`, sustituida por `SPEC-FE-REDESIGN-001`. Se conserva ejecutable de forma explícita para consulta histórica.

### Criterio de cierre

RD-10A se cerrará cuando el responsable acepte las capturas por bloque, se decida el tratamiento de los 19 fallos funcionales heredados y la revisión visual independiente no encuentre bloqueantes.
