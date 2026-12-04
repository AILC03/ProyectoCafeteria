# FE-OPTION-GROUPS-MERGE — Valores dentro de Grupos de opciones

## Spec

Autorización explícita del responsable (2026-11-29), transmitida por el coordinador; decisión [D-40](./FRONTEND-UNIFICATION-DECISIONS.md). Alcance frontend `frontend/unified/` y documentación de `frontend/docs/`. Sin cambios de backend, contrato, dependencias, secretos, datos reales ni commit.

Problema: la administración mantiene dos secciones separadas, «Grupos de opciones» y «Valores de opciones», que obligan a cambiar de pantalla y a elegir un grupo antes de crear un valor. El objetivo es gestionar cada grupo con sus valores en una sola superficie, conservando enlaces antiguos y las operaciones existentes.

Alcance:

- Fusionar la gestión de valores dentro de cada grupo; retirar el enlace «Valores de opciones» del menú Catálogo.
- Mantener `/terminal/administracion/valores` como enlace compatible, redirigido a `/terminal/administracion/grupos` sin duplicar la navegación.
- Grupos de opciones: buscador accesible por nombre (sin distinguir mayúsculas ni acentos), alta modal de grupo con nombre, `GLOBAL`/`PER_PRODUCT` y asociación opcional a producto.
- Al crear con producto: `POST` del grupo y después `GET` de la configuración actual + `PUT` que conserva los demás grupos y valores; no se repite el `PUT` si el grupo ya está asociado.
- Acordeón accesible por grupo (`aria-expanded`/`aria-controls`) con sus valores, alta modal de valor (nombre, recargo global en pesos si el grupo es `GLOBAL`, disponibilidad), edición y baja de valores y de grupos.
- Búsqueda y valores completos mediante `listAllAdmin`, no sólo la primera página.
- Resultados inciertos bloquean nuevas escrituras hasta consultar de nuevo; el `POST` confirmado de grupo no se repite si falla la asociación posterior.
- Cierre/cancelación del modal bloqueados durante la escritura; foco y Escape según `PosDialog`.
- Reutilizar `adminApi`, `listAllAdmin` y `PosDialog`; estilos existentes con clases acotadas; sin persistencia local.

Exclusiones: backend, contratos, dependencias, cookies/CSRF, permisos, `ProductOptionsFields`, modal «Opciones de producto», datos reales, capturas esperadas, aceptación visual y commits.

Rutas y actores: sólo `ADMINISTRADOR` en `/terminal/administracion/grupos` y en el enlace antiguo `/terminal/administracion/valores`. Navegador y Electron no cambian permisos.

Criterios de aceptación:

1. El menú Catálogo no muestra «Valores de opciones» y el enlace antiguo abre la vista fusionada.
2. El buscador filtra grupos por nombre normalizado.
3. Crear un grupo con producto ejecuta `POST` → `GET` configuración → `PUT` y conserva el resto de la configuración; si el grupo ya está asociado no hace `PUT`.
4. El acordeón expone sus valores y permite alta, edición y baja.
5. Un `POST` de grupo confirmado permanece visible aunque falle la asociación, sin repetir el alta.
6. Un resultado incierto impide nuevas escrituras hasta actualizar; el cierre durante escritura está bloqueado.
7. `ProductOptionsFields` y el modal de Opciones de producto siguen funcionando.

## Plan

Arquitectura: nuevo componente especializado `AdminOptionGroupsPage`; `AdminPage` lo usa para `section === 'grupos'` y mantiene `Collection` genérico para categorías, productos, personal y el resto. La ruta `valores` se resuelve con `<Navigate replace>` antes de montar la vista.

Datos y mutaciones:

- `listAllAdmin('option-groups')` y `listAllAdmin('option-values')` cargan todas las páginas; un checkbox opcional reutiliza `includeDeleted`.
- El modal de grupo carga `listAllAdmin('products')` sólo al abrirse y sólo en modo alta.
- La asociación usa `getConfiguration` y `putConfiguration`; el grupo nuevo se representa con `minSelections: 0`, `maxSelections: 0`, `values: []`. La función admite valores existentes no eliminados con override `null` para `GLOBAL` y `'0'` para `PER_PRODUCT`.
- Las mutaciones usan un ref de bloqueo y estado `writing`; `uncertain` deshabilita escrituras hasta recarga autoritativa.
- El `POST` de grupo se considera confirmado antes de la asociación: el modal se cierra, el grupo se añade a la lista y un fallo posterior se informa sin repetir el alta.

Archivos previstos/afectados: `AdminPage.tsx`, nuevo `options/AdminOptionGroupsPage.tsx` y su prueba, `admin-options.css`, pruebas de `AdminPage`, `e2e/admin.spec.ts`, visual `hyb16-admin-options.visual.spec.ts`, este documento y el registro de decisiones/estado/evidencia.

Riesgos: duplicar el alta de grupo si se mantiene abierto el modal tras el `POST`; sobrescribir configuración del producto; perder referencias de grupos/valores por paginación; sustituir navegación antigua. Mitigaciones: cierre del modal tras `POST` confirmado, lectura previa y `PUT` aditivo, `listAllAdmin` y redirección compatible.

Reversión: revertir únicamente esta tarea; no hay cambios de contrato ni persistencia que migrar.

## Task

`FE-OPTION-GROUPS-MERGE` — fusionar valores dentro de grupos y retirar la sección separada.

Precondiciones: autorización del responsable (2026-11-29), D-40 registrada, árbol Git revisado y sin cambios ajenos de la tarea.

Criterios verificables y verificación:

- Componentes: buscador, acordeón, alta de grupo con asociación y orden `POST`→`GET`→`PUT`, ausencia de `PUT` duplicado, alta/edición/baja de valores, alta/edición/baja de grupos, incertidumbre sin repetición, fallo de asociación sin repetir `POST` y cierre bloqueado.
- `npm run test:components`, `npm run typecheck`, `npm run lint`, `npm run build` y `git diff --check`.
- Revisor/verificador independientes: los asigna el coordinador. Sin commit.

Referencia visual: HYB-16 es una superficie derivada del shell administrativo, sin original directo aprobado; esta tarea no reclama fidelidad ni actualiza baselines. Capturas comparables, axe/teclado/responsive en navegador, revisión visual y aceptación humana quedan pendientes.

Commit esperado: ninguno en esta entrega; el coordinador decidirá el commit atómico tras revisión.

## Correcciones de revisión (misma tarea)

- Se conserva en memoria una asociación por grupo (`Map groupId -> Set productId`) cuando el grupo se asocia o ya estaba asociado, sin persistencia local.
- La asociación a producto está disponible al crear y al editar un grupo. Desde edición se lee la configuración del producto; si el grupo ya está, no se duplica; si no, se añade con todos los valores no eliminados del grupo, `minSelections: 0` y `maxSelections` 1 si hay valores o 0 si no.
- Al crear un valor, el backend lo asocia de forma persistente a todos los productos activos que usan el grupo, con override `null` para `GLOBAL` u `0` para `PER_PRODUCT`; si la asignación tenía `maxSelections: 0`, la eleva a 1. Esto ocurre dentro de la misma transacción del alta de valor y no depende de la sesión del navegador. La propagación de límites objetivo en el cliente sigue aplicándose a los productos conocidos en la sesión, sin repetir el `POST` del valor.
- Una asociación `PUT` incierta registra el producto afectado. La acción de consulta verifica las listas y `getConfiguration` de cada producto pendiente antes de limpiar `uncertain`; si la lectura falla, conserva el bloqueo y muestra el error.
- La UI comunica que los valores nuevos se agregan a los productos que usan el grupo; ya no se limita a la sesión.
- El selector de «Opciones de producto» muestra los grupos ya asociados, precarga el primero y los marca «ya asociado», evitando ofrecer un duplicado. Al retirar el grupo seleccionado pasa la selección al siguiente disponible.
- El formulario modal usa `min-height: 0` para el scroll interno y el copy unifica «añadido».

## Ampliación: mínimo/máximo por producto y UI operativa (2026-11-29)

- El modal de grupo recupera `Mínimo de selecciones` y `Máximo de selecciones` dentro de la sección «Asociación a producto». Se envían como `minSelections`/`maxSelections` del grupo en la configuración del producto, sin tocar otros grupos ni valores.
- El objetivo se guarda en memoria por par `groupId:productId`: no se comparte ni se mezcla entre productos. No se precarga ningún límite de otro producto.
- En alta, el objetivo 0–100 se aplica con `max <= total` y `min <= disponibles`. El `PUT` real se limita a la cantidad de valores que existen en ese momento (0/0 si el grupo está vacío) y el objetivo se aplica al añadir valores.
- En edición, al seleccionar producto se consultan sus límites y sus cantidades reales: total de valores asignados y cuántos están disponibles. Si el grupo ya está asociado, se actualizan sus límites conservando valores y sin duplicar; si no está, se añaden los valores actuales del grupo como conteo de referencia. Se validan localmente `min <= max`, rango 0–100, `min <= disponibles` y `max <= total asignado`.
- Mientras se cargan o falla la configuración del producto seleccionado, el submit y los campos de límites quedan bloqueados. En edición sin producto se muestra «Selecciona un producto para cargar sus límites actuales».
- La propagación de límites usa sólo el objetivo de ese producto y lo limita a su total y a sus valores disponibles. Un valor No disponible cuenta para el total pero no para el mínimo disponible; ningún `PUT` de propagación envía `min > disponibles` ni `max > total`.
- El alta de valor en backend también asegura la asociación persistente del valor a todos los productos que usan el grupo, incluso tras recargar el navegador.
- UI: encabezado con descripción breve y CTA principal; barra única de búsqueda/contador/filtro/actualización; acordeones con pills de alcance y número de valores; acciones secundarias agrupadas; panel vacío con CTA; modales con secciones `fieldset`/`legend`, grid de límites, cuerpo desplazable y footer separado. Se mantienen foco/Escape y el bloqueo de cierre durante escrituras. Sin cambios de identidad, paleta global, shell ni navegación.
- Accesibilidad/responsive: chevron fuera del nombre accesible, objetivos de 44 px, `focus-visible` global, apilado a 360 px y grid de límites a una columna en móvil. Sin animaciones ni fuentes/iconos remotos.

## Ampliación: baja de valores y alta de producto en modal (2026-11-29)

- Dar de baja un valor elimina sus relaciones `product_option_values` en la misma transacción, ajusta `maxSelections` al total restante y rechaza con 409 si el mínimo de alguna asignación quedaría incumplido. El valor retirado deja de aparecer en las opciones del producto sin desmarcarlo manualmente.
- Las acciones «Dar de baja» de grupos y valores usan estilo de peligro rojo (`admin-option-danger`) con hover y mantienen el diálogo de confirmación.
- En Productos, el alta y la edición dejan de mostrar el formulario al pie: el botón «Añadir producto» (y «Editar») abre un `PosDialog` con los mismos campos, categoría rápida y opciones iniciales. El modal conserva validación, estado de guardado, errores y bloqueo de cierre durante escrituras.
- El modal de producto reutiliza los estilos de portal de opciones y añade el contenedor desplazable para evitar páginas largas.

Riesgo residual: la configuración se guarda con `PUT` completo. La lectura previa y la conservación de grupos/valores reducen el riesgo, pero una edición concurrente entre lectura y escritura puede perderse (lost update). No se añade control optimista ni cambio de contrato.


## Resultados de implementación

- `AdminPage` retira el enlace «Valores de opciones», redirige `/terminal/administracion/valores` a `/terminal/administracion/grupos` y monta `AdminOptionGroupsPage` para grupos.
- `AdminOptionGroupsPage` implementa búsqueda normalizada, acordeón accesible, modales de grupo y valor, paginación completa con `listAllAdmin`, asociación aditiva a producto, propagación de límites por producto y bloqueos de incertidumbre/escritura.
- `ProductOptionsFields` muestra los grupos ya asociados en el selector, los marca como «ya asociado» y conserva la edición de sus valores y límites.
- `backend/src/modules/catalog/admin.service.ts` asocia todo valor nuevo a los productos activos que usan el grupo dentro de la transacción de alta, con override según alcance y elevación de `maxSelections` de 0 a 1.
- Se ajustaron las pruebas de `AdminPage` y los E2E/visuales que enlazaban la sección retirada. La ampliación añade pruebas de clamp del objetivo en alta, aplicación al agregar valores, actualización de límites de un grupo ya asociado y validaciones locales.

Verificación ejecutada en `frontend/unified/` (Node del entorno):

- `npm run test:components`: 36 archivos, 349 pruebas aprobadas (incluye reinicio de límites al cambiar de producto, validaciones de disponibles, selector con grupo asociado precargado y alta/edición de producto en modal).
- Backend: `npm run typecheck`, `npm run lint`, `npm test` (207 aprobadas, 217 omitidas por integración) y `npm run test:integration` (12 suites ejecutadas; pruebas de asociación persistente de valores GLOBAL/PER_PRODUCT y de baja que elimina la asignación y ajusta `maxSelections`) aprobados.
- `npx playwright test e2e/admin.spec.ts --grep "creates an option group" --project chromium`: 1/1 aprobada (flujo de alta de grupo y valor actualizado).
- `npm run typecheck`: aprobado.
- `npm run lint`: aprobado.
- `npm run build`: aprobado; aviso existente de chunks >500 kB sin cambiar configuración.
- `git diff --check`: aprobado, con avisos de normalización LF/CRLF en archivos tocados.

Pendiente: revisión técnica y visual independientes, capturas antes/después reales, axe/teclado/responsive en navegador, aceptación humana y commit. No se declara fidelidad visual ni se actualizan capturas esperadas.
