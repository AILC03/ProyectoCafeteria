# Plan 004 — Personalización de colores de Cliente y Terminal

**Estado:** APROBADO — Aprobado explícitamente por el responsable el 2026-12-10.  
**Spec de origen:** `specs/004-custom-colors/spec.md` (APROBADA 2026-12-10; contenido evaluado `f8e98fa9057d7087c5b15173755f604292fbb7f8`)

## 1. Objetivo y alcance técnico

Implementar una configuración global de apariencia que permita al ADMINISTRADOR
definir un color de marca y otro de acento para Cliente y, de forma independiente,
para Terminal. La configuración se persiste, se valida contra WCAG AA, se aplica
inmediatamente a sesiones abiertas y se puede restaurar por aplicación.

Límites derivados de la spec:

- Solo ADMINISTRADOR escribe; lectura pública solo de los cuatro colores.
- No se personalizan fondos, superficies, textos ni estados.
- No se cambia tipografía, logo, layout, horario ni reglas de pedidos.
- No se añaden preferencias por usuario, dispositivo o sucursal.

## 2. Contexto del sistema actual

Hechos observados:

- `frontend/unified/src/styles/tokens.css` define la paleta global aprobada
  (Comanda/barra). `--bar` es la marca de Cliente; `--signal` y `--signal-strong`
  son el acento y la acción principal; `--ink` es texto y superficie oscura de
  Terminal.
- `frontend/unified/src/styles/terminal/tokens.css` conserva tokens Nordic Mint,
  pero las pantallas rediseñadas usan principalmente los tokens globales.
- `frontend/unified/src/styles/client/client.css` ya declara aliases de cliente
  (`--client-ink`, `--client-accent`) pero el acento apunta a `--bar`, no a un par
  marca/acento independiente.
- No existe un proveedor de tema, almacenamiento de apariencia ni canal de
  actualización en tiempo real.
- El backend ya tiene un singleton `store_settings` y un módulo `store` con
  lectura pública de estado, configuración administrativa, validación Zod,
  auditoría, CSRF y lock de fila.
- `AdminPage` ya incorpora la sección **Horario y pedidos**; el nuevo apartado de
  apariencia puede seguir el mismo patrón de navegación y API.
- El frontend usa React 19, Vite, Vitest, Playwright y Electron. No hay librería
  de componentes ni de estado global; se reutilizan contextos existentes.

## 3. Diseño propuesto

### 3.1 Persistencia y backend

Extender el singleton `store_settings` con cuatro columnas `CHAR(7)`:

| Columna | Valor inicial | Uso |
| --- | --- | --- |
| `client_brand_color` | `#143D2E` | Marca de Cliente |
| `client_accent_color` | `#E4572E` | Acento/acción de Cliente |
| `terminal_brand_color` | `#141815` | Marca/cabecera de Terminal |
| `terminal_accent_color` | `#E4572E` | Acento/acción de Terminal |

La migración es aditiva y rellena la fila existente con los valores aprobados.
No se crea una segunda configuración ni se toca el horario.

El módulo `store` añade:

- Lógica pura de apariencia (`store.appearance.ts`): defaults, normalización HEX,
  cálculo de luminancia/contraste y validación de los dos pares.
- Lectura/escritura de las cuatro columnas en `StoreRepository` bajo el lock
  existente de `store_settings`.
- Servicios `theme()` público, `adminAppearance()` y `updateAppearance()` con
  revalidación de sesión ADMINISTRADOR y auditoría.
- Un bus en memoria de eventos de tema para SSE.

### 3.2 Contratos HTTP

Público, sin sesión ni CSRF:

- `GET /api/v1/theme` → `{ data: { client: {brand, accent}, terminal: {brand, accent} } }`.
- `GET /api/v1/theme/events` → `text/event-stream`; evento `theme` con el mismo
  DTO. Heartbeat cada 25 s; `Cache-Control: no-store`; reconexión automática del
  navegador. No expone configuración administrativa ni datos personales.

Administrativo, solo ADMINISTRADOR, Origin y CSRF:

- `GET /api/v1/admin/store/appearance` → colores vigentes y `defaults` para
  restaurar.
- `PUT /api/v1/admin/store/appearance` → cuerpo completo con los dos pares.
  Valida, persiste, audita `STORE_APPEARANCE_UPDATED` y publica el evento SSE tras
  confirmar la transacción.
- La restauración por aplicación se resuelve en el cliente enviando el par
  original de esa aplicación y conservando el otro par. El backend no necesita
  una ruta adicional.

Errores nuevos:

- `400 VALIDATION_ERROR` para HEX inválido.
- `400 APPEARANCE_CONTRAST` con detalle del par que no cumple contraste.
- `401/403` para sesión o rol insuficiente.
- `503 DEPENDENCY_UNAVAILABLE` si no se puede leer o persistir la configuración.

### 3.3 Validación y contraste

Se implementa una función pura compartida conceptualmente por backend y frontend
(cada lado con su copia testeada, porque no hay paquete compartido):

1. Normaliza HEX `#RRGGBB`; rechaza abreviados, nombres y valores vacíos.
2. Calcula luminancia relativa WCAG.
4. Valida los usos reales:
   - Marca contra `#FFFFFF` ≥ 4.5:1 (texto blanco sobre marca y marca como texto).
   - Acento contra `#FFFFFF` ≥ 3:1 (componente no textual).
   - Un acento derivado, oscurecido automáticamente, contra `#FFFFFF` ≥ 4.5:1 para
     botones con texto blanco y foco.
5. Rechaza el guardado completo si cualquiera de los dos pares falla; no hay
   cambios parciales. #E4572E se conserva como acento decorativo porque cumple 3.22:1
   sobre blanco; el derivado se usa donde se requiere 4.5:1.

### 3.4 Tokens y aplicación visual

Se añaden variables raíz de tema dinámico:

```text
--ui-client-brand, --ui-client-accent
--ui-terminal-brand, --ui-terminal-accent
```

`ThemeProvider` las actualiza en `document.documentElement`. Los layouts
existentes las consumen mediante aliases con alcance de área:

- `.client-layout`:
  - `--bar: var(--ui-client-brand)`
  - `--signal: var(--ui-client-accent)`
  - `--signal-strong: color-mix(in srgb, var(--ui-client-accent) 82%, #000)`
- `.terminal-layout`:
  - `--terminal-brand: var(--ui-terminal-brand)`
  - `--signal: var(--ui-terminal-accent)`
  - `--signal-strong: color-mix(in srgb, var(--ui-terminal-accent) 82%, #000)`

Mapeo de responsabilidades:

- **Cliente marca:** `--bar` (cabecera, marca, textos de marca y superficies ya
  asociadas).
- **Cliente acento:** `--signal`/`--signal-strong` (acción principal, foco,
  subrayado activo).
- **Terminal marca:** `--terminal-brand` aplicado al fondo de la barra superior
  (`terminal-shell.css`) y a la marca de cabecera. No se reemplaza `--ink` en
  textos ni bordes neutrales.
- **Terminal acento:** `--signal`/`--signal-strong` en botones primarios, foco y
  pestaña activa.
- `--ink`, `--surface`, `--canvas`, `--line`, `--success`, `--warning` y
  `--danger` permanecen intactos.

Se revisan específicamente `terminal-shell.css`, `pos.css`, `cash.css`,
`payment.css`, `history-redesign.css`, `kitchen.css`, `availability.css`,
`admin*.css` y `terminal-auth.css` para sustituir solo las declaraciones de
marca/acento, no las de texto.

### 3.5 Tema en tiempo real

`ThemeProvider` se monta una sola vez en `main.tsx`, fuera de las rutas:

1. Lee la última configuración de `localStorage` (solo colores) para pintar sin
   parpadeo y luego consulta `GET /theme`.
2. Abre `EventSource('/api/v1/theme/events')`. Al recibir `theme`, actualiza las
   variables CSS y la caché local. `EventSource` reconecta solo.
3. Si SSE falla, mantiene la caché y reintenta al volver a la pestaña
   (`visibilitychange`) consultando `GET /theme`.
4. No requiere recarga, nuevo login ni permisos adicionales.

Un guardado administrativo dispara el evento tras el commit. Las sesiones
abiertas de Cliente y Terminal reciben el nuevo par en el siguiente mensaje.

### 3.6 Administración

Nuevo apartado **Configuración → Apariencia** (`AdminAppearancePage`) con:

- Dos bloques, Cliente y Terminal, cada uno con marca y acento.
- Selector visual `<input type="color">` sincronizado con un campo HEX.
- Vista previa local con una muestra de cabecera, botón principal y foco.
- Validación inmediata de formato y contraste; el botón Guardar se deshabilita
  con valores inválidos.
- Botón **Restaurar originales** por aplicación, que solo cambia ese par.
- Estados de carga, error, éxito y conflicto de sesión.

La vista previa no aplica el tema global hasta guardar. El cambio guardado se
publica por SSE y actualiza también la propia sesión administrativa.

## 4. Componentes y archivos afectados

| Componente/ruta | Estado | Responsabilidad | RF/RNF |
| --- | --- | --- | --- |
| `backend/prisma/schema.prisma` | Modificado | Cuatro columnas de apariencia en `store_settings` | RF-5, RF-11 |
| `backend/prisma/migrations/20261210_appearance_colors/migration.sql` | Nuevo | Migración aditiva con defaults aprobados | RF-8, RNF-3 |
| `backend/src/modules/store/store.appearance.ts` | Nuevo | Defaults, HEX, contraste y DTO | RF-3, RF-4, RNF-1, RNF-5 |
| `backend/src/modules/store/store.repository.ts` | Modificado | Lectura/escritura de colores bajo lock | RF-5, RF-11 |
| `backend/src/modules/store/store.service.ts` | Modificado | Servicios público/admin, auditoría y emisión | RF-5, RF-10, RF-12 |
| `backend/src/modules/store/store.routes.ts` | Modificado | Rutas de tema, SSE y administración | RF-1, RF-5, RF-14 |
| `backend/src/modules/store/theme.events.ts` | Nuevo | Bus SSE y heartbeat | RF-14, RNF-3 |
| `backend/src/app.ts` / `server.ts` | Modificado | Montaje de rutas y servicio | RF-1, RF-5 |
| `backend/docs/api/openapi.yaml` | Modificado | Contrato 0.19.0 | RF-1–RF-14 |
| `frontend/unified/src/shared/theme/theme.ts` | Nuevo | Tipos, defaults, HEX y contraste | RF-3, RF-4 |
| `frontend/unified/src/shared/theme/ThemeProvider.tsx` | Nuevo | Fetch, caché, SSE y variables CSS | RF-5, RF-7, RF-14, RNF-3 |
| `frontend/unified/src/main.tsx` | Modificado | Montar `ThemeProvider` | RF-7, RF-14 |
| `frontend/unified/src/styles/tokens.css` | Modificado | Variables dinámicas raíz | RF-6, RF-9 |
| `frontend/unified/src/styles/client/client.css` | Modificado | Aliases de marca/acento de Cliente | RF-6, RF-9 |
| `frontend/unified/src/styles/terminal/terminal-shell.css` | Modificado | Marca de cabecera de Terminal | RF-6, RF-9 |
| `frontend/unified/src/styles/terminal/*.css` | Modificado puntual | Acento en acciones/foco, sin tocar texto | RF-6, RF-9 |
| `frontend/unified/src/features/terminal/admin/store/AdminAppearancePage.tsx` | Nuevo | Editor, vista previa y restauración | RF-1–RF-5, RF-13 |
| `frontend/unified/src/features/terminal/admin/store/storeAdminApi.ts` | Modificado | GET/PUT de apariencia | RF-1, RF-5, RF-10 |
| `frontend/unified/src/features/terminal/admin/AdminPage.tsx` | Modificado | Enlace y sección Apariencia | RF-1 |
| `frontend/unified/src/styles/terminal/admin-store.css` | Modificado | Estilos del editor y vista previa | RNF-4, RNF-6 |

## 5. Modelo de datos y contratos

### Persistencia

```text
store_settings
  client_brand_color   CHAR(7) NOT NULL DEFAULT '#143D2E'
  client_accent_color  CHAR(7) NOT NULL DEFAULT '#E4572E'
  terminal_brand_color CHAR(7) NOT NULL DEFAULT '#141815'
  terminal_accent_color CHAR(7) NOT NULL DEFAULT '#E4572E'
```

Sin nuevas tablas ni relaciones. La fila única existente se actualiza.

### DTO público

```json
{
  "data": {
    "client": { "brand": "#143D2E", "accent": "#E4572E" },
    "terminal": { "brand": "#141815", "accent": "#E4572E" }
  }
}
```

### DTO administrativo

Incluye los mismos pares más `defaults` con los cuatro valores aprobados para
permitir la restauración por aplicación.

### Evento SSE

```text
event: theme
data: {"client":{"brand":"#...","accent":"#..."},"terminal":{"brand":"#...","accent":"#..."}}
```

## 6. Decisiones técnicas

| ID | Decisión propuesta | Justificación | Alternativa descartada | Impacto/RF |
| --- | --- | --- | --- | --- |
| D-01 | SSE público para actualización inmediata | Un solo sentido, sin dependencia nueva, reconexión nativa y compatible con Electron/navegador | Polling (no inmediato), WebSocket (mayor complejidad y estado) | RF-14, RNF-3 |
| D-02 | Extender `store_settings` | Reutiliza singleton, lock, auditoría y endpoints administrativos existentes | Tabla nueva (duplica singleton y migración) | RF-5, RF-11 |
| D-03 | Variables CSS dinámicas con alcance por layout | Permite pares distintos sin duplicar hojas ni reescribir toda la UI | Recompilar CSS o duplicar archivos por tema | RF-6, RF-9 |
| D-04 | Marca de Terminal limitada a cabecera/superficies de marca | Evita tocar `--ink`, que también es texto, y conserva legibilidad | Reemplazar `--ink` global (rompe texto y estados) | RF-9, RNF-1 |
| D-05 | Validación de contraste por usos reales en backend y frontend | La marca sostiene texto blanco; el acento decorativo requiere 3:1 y se deriva un tono oscuro para botones/foco con 4.5:1 | Exigir 4.5:1 al acento crudo (rechaza la paleta aprobada) o validar solo en cliente | RF-4, RNF-1 |
| D-06 | Restauración por aplicación mediante PUT completo | Mantiene una sola operación atómica y conserva el otro par | Ruta adicional de reset (más superficie y tests) | RF-13 |
| D-07 | Caché local de colores solo para pintar | Evita parpadeo inicial; no almacena datos sensibles | Esperar siempre la API (flash de tema por defecto) | RNF-2 |

## 7. Seguridad, integridad y casos límite

- `PUT` exige ADMINISTRADOR, sesión vigente, Origin exacto y CSRF; se revalida
  dentro de la transacción como en `store`.
- HEX se valida con expresión regular cerrada y se persiste normalizado; nunca se
  inyecta como CSS sin pasar por el DTO.
- La lectura pública y SSE solo exponen cuatro colores; no incluyen horario,
  pausa, auditoría ni datos personales.
- El lock de `store_settings` serializa guardados y restauración; el SSE se emite
  después del commit para no publicar un estado no persistido.
- Un fallo de SSE no impide operar: se conserva la última caché y se reintenta al
  volver a la pestaña.
- Si dos administradores guardan, la última transacción confirmada es la vigente;
  cada uno recibe el evento final.
- La restauración de una aplicación no altera el par de la otra.
- Los colores de estado, texto, foco de seguridad y superficies permanecen
  protegidos; el contraste se valida antes de guardar.

## 8. Migraciones, despliegue y reversión

- Migración aditiva `20261210_appearance_colors`; añade columnas con defaults a la
  fila existente. No borra ni reescribe datos.
- Despliegue compatible: el frontend anterior ignora las columnas; el nuevo
  backend puede servirlas sin reiniciar sesiones.
- Rollback: desplegar código anterior y, si se requiere, eliminar las columnas en
  una migración correctiva; no ejecutar `reset` ni borrar `store_settings`.
- No hay secretos, dependencias nuevas ni cambios de infraestructura.

## 9. Estrategia de pruebas

| Escenario ID | RF/RNF | Nivel | Condición y resultado esperado | Verificación prevista |
| --- | --- | --- | --- | --- |
| T-01 | RF-3, RF-4, RNF-1 | Unitaria backend | HEX válido/ inválido y pares con/sin contraste | `npm test` |
| T-02 | RF-1, RF-5, RF-12 | Integración backend | Admin lee/guarda; cliente y cajero reciben 403; CSRF obligatorio | `npm run test:integration` |
| T-03 | RF-5, RF-11 | Integración backend | Persistencia tras releer y defaults correctos | Integración aislada |
| T-04 | RF-5, RF-14 | Integración/SSE | Un guardado publica evento con los cuatro colores después del commit | Test de bus + ruta SSE |
| T-05 | RF-6, RF-9 | Unitaria frontend | ThemeProvider aplica variables por layout sin tocar tokens protegidos | `npm test` |
| T-06 | RF-13 | Unitaria frontend | Restaurar Cliente conserva Terminal y viceversa | `npm test` |
| T-07 | RF-4, RNF-4 | Componente | HEX inválido y contraste insuficiente bloquean guardado con mensaje | Testing Library |
| T-08 | RF-14, RNF-3 | Componente | Evento SSE actualiza la vista sin recargar; fallback al volver a pestaña | Mock de EventSource |
| T-09 | RF-6, RF-9, RNF-6 | Visual/E2E | Cliente y Terminal con tema personalizado, 390/1280 px y 200 % zoom, axe sin violaciones | Playwright + axe |
| T-10 | RF-10 | Componente | Error de red conserva configuración anterior | Testing Library |
| T-11 | RF-11 | Manual/E2E | Recarga y segundo dispositivo muestran la última configuración | Playwright con contexto aislado |

## 10. Matriz de trazabilidad

| RF/RNF | Componente o decisión | Escenario |
| --- | --- | --- |
| RF-1 | AdminAppearancePage, rutas admin | T-02, T-07 |
| RF-2 | Editor + vista previa | T-07 |
| RF-3 | `store.appearance.ts`, `theme.ts` | T-01, T-07 |
| RF-4 | Contraste backend/frontend | T-01, T-02, T-07 |
| RF-5 | StoreService/PUT + ThemeProvider | T-02, T-03, T-04, T-08 |
| RF-6 | Aliases CSS por layout | T-05, T-09 |
| RF-7 | ThemeProvider/main | T-05, T-08 |
| RF-8 | Defaults y migración | T-01, T-03 |
| RF-9 | Tokens protegidos | T-05, T-09 |
| RF-10 | Manejo de errores API | T-10 |
| RF-11 | Persistencia y caché | T-03, T-11 |
| RF-12 | Permisos admin | T-02 |
| RF-13 | Restauración por app | T-06 |
| RF-14 | SSE | T-04, T-08 |
| RNF-1 | Contraste WCAG AA | T-01, T-09 |
| RNF-2 | Vista previa sin recarga | T-07 |
| RNF-3 | Persistencia + SSE | T-04, T-08, T-11 |
| RNF-4 | Accesibilidad del editor | T-07, T-09 |
| RNF-5 | Validación HEX | T-01, T-02 |
| RNF-6 | Responsive/zoom | T-09 |
| RNF-7 | Restauración inmediata | T-06, T-08 |

## 11. Riesgos y dependencias

- **R-01:** el reemplazo de tokens de acento en Terminal puede tocar estilos
  neutrales. Mitigación: sustituir solo `--signal`/`--signal-strong` en acciones,
  foco y pestaña activa; revisar diff y pruebas visuales.
- **R-02:** SSE añade una conexión por pestaña. Mitigación: heartbeat, cierre al
  desmontar, reconexión nativa y alcance de una sola cafetería.
- **R-03:** el tema por defecto puede parpadear en la primera carga. Mitigación:
  caché local solo de colores y aplicación en el primer render.
- **R-04:** contraste estricto puede rechazar marcas claras. Es intencional para
  cumplir RNF-1; el editor explicará el motivo y permitirá corregir.
- **R-05:** el backend actual no tiene bus de eventos persistente. Si en el futuro
  hay múltiples instancias, SSE requerirá un bus compartido; fuera de alcance.
- **Dependencia:** OpenAPI 0.19.0 y la actualización de `storeAdminApi` deben
  coordinarse antes de integrar frontend y backend.

## 12. Dudas y decisiones pendientes

No hay dudas bloqueantes. Las decisiones de contraste, restauración y aplicación
inmediata ya fueron aprobadas en la spec. La elección SSE se propone como decisión
técnica D-01 y queda sujeta a aprobación del plan.

## 13. Criterios de aprobación del plan

- [x] Todos los RF/RNF tienen cobertura técnica y verificación prevista.
- [x] No se amplía el alcance ni se contradice la spec aprobada.
- [x] Riesgos y dependencias relevantes identificados.
- [x] Sin decisiones bloqueantes pendientes.
- [x] Aprobación explícita del usuario: 2026-12-10. Se aprueba también la
  decisión técnica D-01 (SSE) y el paso a tareas.
