# RD-00B — Evidencia de tokens y fuentes

- **Task:** RD-00B.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión independiente y aceptación.

## Cambios

- `frontend/unified/src/styles/tokens.css`: tokens compartidos, `--signal-strong` para fondos con texto blanco AA y `@font-face` de Archivo y Spline Sans Mono.
- `frontend/unified/src/assets/fonts/`: cuatro `.woff2` (latin y latin-ext) y licencias OFL.
- `frontend/unified/src/main.tsx`: importación de tokens antes de `base.css`.
- `frontend/unified/src/styles/base.css`: familia base desde `--font-ui` con fallback; foco tokenizado; botón genérico neutral en tinta, sin azul heredado; secundario en superficie/tinta.
- `frontend/unified/src/styles/terminal/tokens.css`: `--term-font-family` desde `--font-ui`.
- `frontend/unified/src/styles/client/shell-auth.css` y `status-pages.css`: familia desde `--font-ui`.
- `frontend/unified/e2e/visual/foundation-fonts.visual.spec.ts`: verificación de carga local, bloqueo de hosts externos y captura en navegador y Electron.

## Fuentes

| Familia | Archivos | Licencia |
| --- | --- | --- |
| Archivo | `archivo-latin.woff2`, `archivo-latin-ext.woff2` | OFL 1.1 (`OFL-Archivo.txt`) |
| Spline Sans Mono | `spline-sans-mono-latin.woff2`, `spline-sans-mono-latin-ext.woff2` | OFL 1.1 (`OFL-Spline-Sans-Mono.txt`) |

Procedencia: Google Fonts. No se añadió ninguna solicitud de red en runtime.

## Verificación

| Comprobación | Resultado |
| --- | --- |
| `npm.cmd run typecheck` | 0 diagnósticos |
| `npm.cmd run lint` | 0 errores/warnings |
| `npm.cmd run test` | 954/954 |
| `npm.cmd run build` | correcto; fuentes emitidas en `dist/assets/` |
| `foundation-fonts.visual.spec.ts` | 2/2 (Chromium y Electron) |
| `document.fonts.check('16px Archivo')` | `true` |
| `document.fonts.check('16px "Spline Sans Mono"')` | `true` |
| Solicitudes externas | bloqueadas y registradas; lista vacía |
| Captura Chromium | [RD-00B/fonts-chromium-1280x800.png](RD-00B/fonts-chromium-1280x800.png) |
| Captura Electron | [RD-00B/fonts-electron-1280x800.png](RD-00B/fonts-electron-1280x800.png) |
| `npm.cmd run test:e2e` | 105/124; 19 fallos preexistentes de suite desalineada, ajenos a fuentes |

## Nota sobre E2E

Los 19 fallos de la suite funcional corresponden a expectativas desactualizadas de pedidos, cocina, cobro, registro por ticket y cliente; no a la carga de fuentes. Se registran para RD-10A. La verificación específica de RD-00B (fuentes en navegador y Electron, con hosts externos bloqueados) pasa.

## Observaciones de revisión resueltas

- **M1:** el botón genérico de `base.css` ya no usa azul; usa tinta y superficie con tokens. La limpieza restante de `base.css` sigue en RD-00C.
- **M2:** la prueba bloquea todo host no local y falla si aparece cualquier solicitud externa; incluye captura en Chromium y Electron.
- **m1:** `base.css` incluye fallback tipográfico.
- **m2:** el foco usa `--focus-ring` y `--focus-offset`.
- **m3:** se añadió `--signal-strong` para fondos con texto blanco; `--signal` queda para foco/UI y acentos donde el contraste de 3:1 es suficiente.

## Límites

- No se tomaron capturas de todas las superficies; solo la verificación de fuentes.
- No se modificaron todavía los colores de área; el sistema de color se aplicará por superficie en las tasks siguientes.
- No se redujo `base.css` a reset completo; la limpieza incremental corresponde a RD-00C y a las tasks de superficie.
