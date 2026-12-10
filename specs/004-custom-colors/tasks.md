# Tasks 004 — Personalización de colores de Cliente y Terminal

**Estado:** APROBADO — T1–T14 ejecutadas y verificadas el 2026-12-10.
**Spec:** `specs/004-custom-colors/spec.md` (APROBADA 2026-12-10; `f8e98fa9057d7087c5b15173755f604292fbb7f8`)  
**Plan:** `specs/004-custom-colors/plan.md` (APROBADO 2026-12-10)

## Resumen

14 tareas para implementar la configuración global de apariencia, SSE, tokens CSS,
editor administrativo, pruebas y evidencia. Estimación orientativa: 6–7 horas.
Ruta crítica: reglas backend → persistencia → contrato → SSE → ThemeProvider →
CSS → editor → visual/E2E → validación final.

## Orden de ejecución

- Grupo A (paralelizable): T1 reglas backend y T2 migración.
- Grupo B (secuencial): T3 persistencia, T4 contrato, T5 SSE.
- Grupo C (paralelizable tras T1): T6 reglas frontend.
- Grupo D (secuencial): T7 provider, T8 tokens, T9 API admin, T10 editor, T11 navegación.
- Grupo E: T12 evidencia visual/E2E, T13 documentación, T14 validación final.

## Tareas

### T1 — Reglas puras de apariencia y contraste
- [x] T1 completada
- **Objetivo:** Definir defaults, normalización HEX y validación WCAG AA del par
  marca/acento en backend, con pruebas unitarias.
- **RF/RNF:** RF-3, RF-4, RF-8, RNF-1, RNF-5.
- **Referencia al plan:** §3.1, §3.3, D-05, T-01.
- **Depende de:** ninguna.
- **Componentes/archivos:** `backend/src/modules/store/store.appearance.ts` (nuevo),
  `backend/tests/store-appearance.test.ts` (nuevo).
- **Estimación:** 30 min.
- **Pasos:**
  1. Escribir pruebas de HEX válido/ inválido, defaults, contraste suficiente e
     insuficiente para marca y acento; deben fallar por falta de implementación.
  2. Implementar normalización `#RRGGBB`, luminancia relativa y las reglas del plan
     (marca vs `#FFFFFF` ≥4.5; acento vs `#FFFFFF` ≥4.5; acento vs `#EEF0EA` ≥3).
  3. Ejecutar `npx vitest run tests/store-appearance.test.ts` y `npm run typecheck`.
- **Hecho cuando:** Las pruebas unitarias pasan y los mensajes identifican el par
  inválido sin exponer datos sensibles.

### T2 — Migración de columnas de apariencia
- [x] T2 completada
- **Objetivo:** Añadir las cuatro columnas de color a `store_settings` con defaults
  aprobados y sin alterar datos existentes.
- **RF/RNF:** RF-5, RF-8, RF-11, RNF-3.
- **Referencia al plan:** §3.1, §5, §8.
- **Depende de:** ninguna.
- **Componentes/archivos:** `backend/prisma/schema.prisma`,
  `backend/prisma/migrations/20261210_appearance_colors/migration.sql` (nuevos/modificados).
- **Estimación:** 20 min.
- **Pasos:**
  1. Añadir los cuatro campos `String @db.Char(7)` con defaults al modelo
     `StoreSettings`.
  2. Crear migración aditiva con `ALTER TABLE ... ADD COLUMN ... DEFAULT ... NOT NULL`
     y `UPDATE` defensivo para la fila singleton si hiciera falta.
  3. Ejecutar `npm run db:generate`, `npm run db:validate` y aplicar solo en una base
     aislada de pruebas; no resetear desarrollo.
- **Hecho cuando:** Prisma valida, la migración es aditiva y los defaults coinciden
  con la paleta actual.

### T3 — Lectura/escritura de apariencia con permisos y auditoría
- [x] T3 completada
- **Objetivo:** Exponer en repositorio/servicio la lectura pública, la lectura
  administrativa y la escritura atómica auditada.
- **RF/RNF:** RF-1, RF-5, RF-10, RF-11, RF-12.
- **Referencia al plan:** §3.1, D-02, T-02, T-03.
- **Depende de:** T1, T2.
- **Componentes/archivos:** `backend/src/modules/store/store.repository.ts`,
  `store.service.ts`, `backend/tests/integration/orders.integration.test.ts` o
  prueba de integración del módulo `store` (nuevo).
- **Estimación:** 35 min.
- **Pasos:**
  1. Añadir pruebas de integración: admin lee/actualiza, cliente/cajero reciben 403,
     valores inválidos no persisten, defaults correctos y auditoría.
  2. Implementar métodos de repositorio bajo el lock de `store_settings` y servicios
     con revalidación de ADMINISTRADOR; emitir evento solo tras el commit.
  3. Ejecutar la prueba de integración aislada y regresión de `store`.
- **Hecho cuando:** La persistencia es atómica, solo ADMINISTRADOR escribe y queda
  auditoría de la modificación.

### T4 — Contrato HTTP público y administrativo
- [x] T4 completada
- **Objetivo:** Documentar e implementar `GET /theme`, `GET/PUT
  /admin/store/appearance` con validación estricta y errores definidos.
- **RF/RNF:** RF-1, RF-3, RF-4, RF-5, RF-12, RNF-5.
- **Referencia al plan:** §3.2, §5, D-05.
- **Depende de:** T3.
- **Componentes/archivos:** `backend/src/modules/store/store.routes.ts`,
  `backend/docs/api/openapi.yaml`, pruebas HTTP en `backend/tests/store.test.ts`
  (nuevo o existente).
- **Estimación:** 35 min.
- **Pasos:**
  1. Añadir primero pruebas HTTP de lectura pública, permisos, CSRF, HEX inválido,
     contraste insuficiente y guardado válido.
  2. Definir el contrato OpenAPI 0.19.0 con DTO, ejemplos y errores
     `VALIDATION_ERROR`/`APPEARANCE_CONTRAST`.
  3. Implementar las rutas y ejecutar `npm run api:validate`, typecheck y pruebas.
- **Hecho cuando:** Contrato y ejemplos válidos; las pruebas HTTP pasan y no se
  expone configuración privada en la lectura pública.

### T5 — SSE de actualización inmediata
- [x] T5 completada
- **Objetivo:** Publicar cambios de tema por SSE y entregar el estado inicial a
  sesiones abiertas sin recarga.
- **RF/RNF:** RF-14, RNF-3, RNF-7.
- **Referencia al plan:** §3.5, D-01, T-04, T-08.
- **Depende de:** T3, T4.
- **Componentes/archivos:** `backend/src/modules/store/theme.events.ts` (nuevo),
  `store.routes.ts`, `store.service.ts`, pruebas del bus y stream.
- **Estimación:** 30 min.
- **Pasos:**
  1. Escribir pruebas del bus: suscripción, evento único, baja al cerrar y heartbeat.
  2. Implementar `GET /theme/events` con `text/event-stream`, `no-store`, heartbeat
     de 25 s y publicación tras guardado confirmado.
  3. Verificar que un fallo de conexión no altera la persistencia.
- **Hecho cuando:** El stream emite el DTO y una sesión suscrita recibe el cambio
  inmediatamente después de un guardado válido.

### T6 — Contrato y validación de tema en frontend
- [x] T6 completada
- **Objetivo:** Tipos, defaults, parseo y validación de contraste en el frontend,
  alineados con el backend.
- **RF/RNF:** RF-3, RF-4, RF-8, RNF-1, RNF-5.
- **Referencia al plan:** §3.3, §3.4, T-01, T-05.
- **Depende de:** T1.
- **Componentes/archivos:** `frontend/unified/src/shared/theme/theme.ts` (nuevo),
  `theme.unit.test.ts` (nuevo).
- **Estimación:** 30 min.
- **Pasos:**
  1. Escribir pruebas de defaults, HEX inválido, contraste y restauración por par.
  2. Implementar tipos, parser, contraste y mensajes de error en español.
  3. Ejecutar Vitest y typecheck del frontend.
- **Hecho cuando:** Las pruebas pasan y el frontend rechaza los mismos valores que
  el backend.

### T7 — ThemeProvider, caché y aplicación de variables CSS
- [x] T7 completada
- **Objetivo:** Cargar el tema, aplicar variables globales, escuchar SSE y conservar
  el último tema para evitar parpadeo.
- **RF/RNF:** RF-5, RF-6, RF-7, RF-9, RF-10, RF-11, RF-14, RNF-2, RNF-3.
- **Referencia al plan:** §3.4, §3.5, D-03, D-07, T-05, T-08.
- **Depende de:** T4, T5, T6.
- **Componentes/archivos:** `frontend/unified/src/shared/theme/ThemeProvider.tsx`
  (nuevo), `frontend/unified/src/main.tsx`, `themeProvider.component.test.tsx`.
- **Estimación:** 35 min.
- **Pasos:**
  1. Probar con MSW/EventSource simulado: carga inicial, evento SSE, reconexión y
     fallo de red; verificar variables CSS.
  2. Implementar caché local solo de colores, fetch inicial, `EventSource`, fallback
     al volver a la pestaña y limpieza al desmontar.
  3. Ejecutar pruebas de componentes y typecheck.
- **Hecho cuando:** Cliente y Terminal reciben sus pares sin recargar y un error de
  red conserva la última configuración.

### T8 — Mapeo de tokens CSS de Cliente y Terminal
- [x] T8 completada
- **Objetivo:** Conectar las variables del tema con los tokens visuales existentes
  sin alterar fondos, textos ni estados.
- **RF/RNF:** RF-6, RF-9, RNF-1, RNF-6.
- **Referencia al plan:** §3.4, D-03, D-04.
- **Depende de:** T7.
- **Componentes/archivos:** `frontend/unified/src/styles/tokens.css`,
  `styles/client/client.css`, `styles/terminal/terminal-shell.css` y hojas
  terminales que usan `--signal`/`--signal-strong` para acciones.
- **Estimación:** 35 min.
- **Pasos:**
  1. Añadir variables raíz y aliases por layout; definir `--terminal-brand` solo
     para cabecera/marca.
  2. Reemplazar únicamente las declaraciones de marca/acento, revisar que `--ink` y
     tokens de estado no cambien.
  3. Verificar en navegador con temas extremos y comprobar que no hay desbordes.
- **Hecho cuando:** Los dos temas se aplican por separado y el diff no modifica
  tokens protegidos.

### T9 — Cliente API administrativo de apariencia
- [x] T9 completada
- **Objetivo:** Añadir al frontend la lectura/escritura del tema con parseo estricto.
- **RF/RNF:** RF-1, RF-5, RF-10, RF-11, RNF-5.
- **Referencia al plan:** §4, §5, T-02, T-10.
- **Depende de:** T4, T6.
- **Componentes/archivos:** `frontend/unified/src/features/terminal/admin/store/storeAdminApi.ts`,
  pruebas unitarias/componentes.
- **Estimación:** 25 min.
- **Pasos:**
  1. Escribir pruebas de respuesta válida, DTO inesperado y error de red.
  2. Implementar `getAdminAppearance` y `putAdminAppearance` con `apiFetch`,
     validación de campos y normalización.
  3. Ejecutar Vitest y typecheck.
- **Hecho cuando:** La API se consume con DTO verificado y los errores se traducen a
  mensajes de UI.

### T10 — Pantalla administrativa Apariencia
- [x] T10 completada
- **Objetivo:** Construir el editor con selector, HEX, vista previa, validación y
  restauración por aplicación.
- **RF/RNF:** RF-1–RF-5, RF-13, RNF-2, RNF-4.
- **Referencia al plan:** §3.6, T-07, T-10.
- **Depende de:** T6, T9.
- **Componentes/archivos:** `frontend/unified/src/features/terminal/admin/store/AdminAppearancePage.tsx`
  (nuevo), `styles/terminal/admin-store.css`, pruebas de componente.
- **Estimación:** 40 min.
- **Pasos:**
  1. Escribir pruebas: carga de valores, HEX inválido, contraste insuficiente,
     guardado y restauración de una aplicación conservando la otra.
  2. Implementar dos bloques, `input[type=color]` sincronizado con HEX, vista previa
     local, estados de carga/error/éxito y restauración.
  3. Ejecutar Testing Library, typecheck y lint.
- **Hecho cuando:** El editor impide guardar valores inválidos, conserva el otro par
  al restaurar y muestra confirmación verificable.

### T11 — Navegación y sección Apariencia
- [x] T11 completada
- **Objetivo:** Integrar Apariencia en Configuración sin romper secciones existentes.
- **RF/RNF:** RF-1, RF-7.
- **Referencia al plan:** §3.6, §4, T-02.
- **Depende de:** T10.
- **Componentes/archivos:** `frontend/unified/src/features/terminal/admin/AdminPage.tsx`,
  pruebas de `AdminPage`.
- **Estimación:** 20 min.
- **Pasos:**
  1. Añadir prueba de navegación a Apariencia y renderizado del editor.
  2. Agregar enlace y rama de renderizado; conservar Horario y demás secciones.
  3. Ejecutar pruebas de `AdminPage` y typecheck.
- **Hecho cuando:** El administrador llega a Apariencia y las secciones previas
  siguen funcionando.

### T12 — Evidencia visual, accesibilidad y SSE real
- [x] T12 completada
- **Objetivo:** Demostrar aplicación visual, contraste, responsive y actualización
  inmediata en escenarios reales simulados.
- **RF/RNF:** RF-6, RF-9, RF-14, RNF-1, RNF-4, RNF-6, RNF-7.
- **Referencia al plan:** T-08, T-09, T-11.
- **Depende de:** T8, T11.
- **Componentes/archivos:** `frontend/unified/e2e/visual/store-appearance.visual.spec.ts`
  (nuevo), fixtures de tema.
- **Estimación:** 40 min.
- **Pasos:**
  1. Mockear tema y guardado; capturar Cliente y Terminal con colores distintos,
     editor de Apariencia y viewport móvil/escritorio.
  2. Ejecutar axe sobre las superficies afectadas y comprobar 200 % de zoom sin
     desbordes.
  3. Verificar en Playwright que un evento SSE cambia la UI sin recargar.
- **Hecho cuando:** Capturas comparables, axe sin violaciones y actualización sin
  recarga demostrada.

### T13 — Contrato, documentación y guía operativa
- [x] T13 completada
- **Objetivo:** Actualizar OpenAPI, documentación de integración y estado del
  proyecto con el nuevo flujo.
- **RF/RNF:** RF-1–RF-14, RNF-1–RNF-7 (soporte).
- **Referencia al plan:** §5, §8, §11.
- **Depende de:** T4, T5, T10.
- **Componentes/archivos:** `backend/docs/api/openapi.yaml`,
  `backend/docs/frontend-integration.md`, `backend/docs/README.md`,
  `specs/004-custom-colors/` y guía local si corresponde.
- **Estimación:** 25 min.
- **Pasos:**
  1. Actualizar contrato 0.19.0, ejemplos y descripción de errores.
  2. Documentar permisos, SSE, restauración y límites; enlazar plan/tasks.
  3. Ejecutar `npm run api:validate` y revisar enlaces.
- **Hecho cuando:** Contrato y documentación describen exactamente lo implementado,
  sin declarar pruebas no ejecutadas.

### T14 — Validación final
- [x] T14 completada
- **Objetivo:** Ejecutar la matriz completa y recorrer RF/RNF antes de declarar la
  entrega.
- **RF/RNF:** Todos.
- **Referencia al plan:** §9, §10, §13.
- **Depende de:** T1–T13.
- **Componentes/archivos:** sin cambios de producto; evidencia en el reporte de
  entrega.
- **Estimación:** 30 min.
- **Pasos:**
  1. Backend: `typecheck`, `lint`, `test`, `api:validate`, `format:check`,
     `build` e integración aislada.
  2. Frontend: `typecheck`, `lint`, `test`, `build` y visual/E2E.
  3. Revisar RF/RNF uno por uno, `git diff --check`, archivos ajenos y pendientes;
     registrar fallos u omisiones reales.
- **Hecho cuando:** Todos los requisitos aplicables tienen evidencia, no hay fallos
  bloqueantes y el reporte distingue implementado, verificado y pendiente.

## Matriz de cobertura

| RF/RNF | Tareas | Verificación prevista |
| --- | --- | --- |
| RF-1 | T3, T4, T10, T11 | HTTP admin + navegación |
| RF-2 | T10 | Prueba de editor/vista previa |
| RF-3 | T1, T4, T6, T10 | Unitarias y HTTP |
| RF-4 | T1, T4, T6, T10 | Contraste backend/frontend |
| RF-5 | T3, T4, T5, T7, T9, T10 | Integración, SSE y componente |
| RF-6 | T7, T8, T12 | Tokens por layout + visual |
| RF-7 | T7, T11, T12 | Provider y navegación |
| RF-8 | T1, T2, T6 | Defaults y migración |
| RF-9 | T7, T8, T12 | Tokens protegidos + axe |
| RF-10 | T3, T7, T9, T10 | Red/errores y persistencia anterior |
| RF-11 | T2, T3, T7, T9 | Relectura y segundo dispositivo |
| RF-12 | T3, T4 | Permisos 401/403 |
| RF-13 | T10, T12 | Restauración por app |
| RF-14 | T5, T7, T12 | SSE y cambio sin recarga |
| RNF-1 | T1, T4, T6, T12 | Contraste y axe |
| RNF-2 | T7, T10 | Vista previa sin recarga |
| RNF-3 | T5, T7, T12 | SSE, caché y persistencia |
| RNF-4 | T10, T12 | Teclado, etiquetas y axe |
| RNF-5 | T1, T4, T6, T9 | HEX y DTO estricto |
| RNF-6 | T8, T12 | Responsive y 200 % zoom |
| RNF-7 | T5, T10, T12 | Restauración inmediata |

## Bloqueos y pendientes

Ninguno. La spec y el plan están aprobados; la decisión D-01 (SSE) fue aprobada.
La implementación de cada tarea requiere autorización independiente.

## Criterios de aprobación

- [x] Tareas atómicas y dependencias válidas.
- [x] Cobertura completa de la spec y del plan.
- [x] Criterios de finalización verificables.
- [x] Sin bloqueos pendientes.
- [x] Aprobación explícita del usuario: 2026-12-10; se autoriza la ejecución de
  T1–T14.

## Evidencia de ejecución

- Backend: typecheck, lint, build, OpenAPI 0.19.0 y formato correctos.
- Backend unitarias: 234 aprobadas; 234 integraciones omitidas por `npm test`.
- Integración aislada: 233 pruebas aprobadas, incluida apariencia, permisos,
  contraste y persistencia.
- Frontend: typecheck, lint (solo aviso previo en `reportesConfig.ts`), 958 pruebas
  y build correctos.
- Visual: `store-appearance` y `store-hours` aprobados; axe sin violaciones y
  capturas en escritorio/móvil.
- Migración `20261210_store_hours_appearance` aplicada a la base local; sin reset.
