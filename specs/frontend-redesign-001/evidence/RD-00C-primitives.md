# RD-00C — Evidencia de primitivas compartidas

- **Task:** RD-00C.
- **Fecha:** 2026-12-04.
- **Rama:** `feat/frontend-redesign-001`.
- **Estado:** implementada; pendiente de revisión y aceptación.

## Cambios

- Nuevo `frontend/unified/src/styles/primitives.css` con contrato `.ui-*`.
- Importación en `main.tsx` después de `base.css`.
- La base genérica queda como compatibilidad temporal; las superficies migradas usarán las primitivas.

## Contrato

| Grupo | Clases |
| --- | --- |
| Botones | `.ui-button`, `--signal`, `--secondary`, `--ghost`, `--danger`, `--small`, `--block` |
| Campos | `.ui-field`, `.ui-label`, `.ui-hint`, `.ui-error`, `.ui-input`, `.ui-select`, `.ui-textarea`, `.ui-check` |
| Estados | `.ui-chip`, `--success`, `--warning`, `--danger`, `--ink`, `.ui-alert`, `--danger`, `--warning`, `--success`, `--info` |
| Contenedores | `.ui-panel`, `--flush`, `.ui-panel__header`, `.ui-panel__title`, `.ui-panel__body` |
| Datos | `.ui-table-wrap`, `.ui-table`, `.ui-number`, `.ui-mono`, `.ui-tabular` |
| Diálogo | `.ui-dialog-backdrop`, `.ui-dialog`, `.ui-dialog__header`, `.ui-dialog__title`, `.ui-dialog__body`, `.ui-dialog__actions` |
| Utilidades | `.ui-visually-hidden` |

## Reglas

- Objetivos táctiles de al menos 44 px en botones y campos.
- Foco visible con `--focus-ring`.
- Contraste AA en texto y estados.
- Estados nunca solo por color: las variantes acompañan texto o icono.
- `prefers-reduced-motion` desactiva transiciones de botón.
- Sin selectores globales de elemento; no se aplica automáticamente a componentes existentes.

## Verificación

- `npm.cmd run typecheck` → 0.
- `npm.cmd run lint` → 0.
- `npm.cmd run build` → correcto.
- `npm.cmd run test` → 954/954.
- `git diff --check` → sin errores.

## Límites

- Las primitivas aún no se aplican a todas las superficies; cada task de superficie las adoptará.
- No se elimina `base.css` completo en esta task; la limpieza es incremental.
