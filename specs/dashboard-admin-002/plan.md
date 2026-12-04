# Plan técnico — DA-002

- Fecha: 2026-11-28.
- Estado: **aprobado por el responsable en esta conversación el 2026-11-28**, mediante «aprobado ahora las task». La aceptación incluye las decisiones técnicas de la sección 12; autoriza redactar las tasks, no ejecutar código.
- Fuente: [spec.md](spec.md), aprobada explícitamente el 2026-11-28.
- Encargo vigente: registrar aprobación del plan y redactar [tasks.md](tasks.md). No implementar código.
- Las tasks quedan pendientes de aprobación propia y autorización de ejecución; no se ejecutan automáticamente por aprobar este plan.

## 1. Resultado y límites

Reorganizar el dashboard de `frontend/unified` sin sustituir sus contratos: Inicio mantiene el resumen y presenta vistas gráficas acotadas; Ventas, Productos, Categorías y Caja alojan sus detalles mediante secciones navegables.

Se conservan reglas de negocio, guardas, cliente HTTP, sesión, importes exactos, CSV y flujos de resultado incierto. No se prevén cambios backend, OpenAPI, esquema, migraciones, proveedores, dependencias o polling. Una carencia contractual real detiene solo la capacidad afectada para aprobación separada.

Las rutas de archivos nuevos de este plan son orientativas: las tasks fijarán cambios mínimos tras revisar los vecinos. No se autoriza refactorizar áreas ajenas para alcanzar la estructura propuesta.

## 2. Hallazgos que guían el diseño

| Fuente inspeccionada | Hallazgo | Consecuencia |
| --- | --- | --- |
| `src/features/terminal/admin/AdminPage.tsx` | El shell selecciona contenido según pathname; `Collection` reúne CRUD; Ventas enlaza fuera a `/terminal/historial` | Incorporar Ventas al shell y envolver CRUD con secciones; no reescribir todos los recursos |
| `dashboard/DashboardSummary.tsx` | Monta resumen, cuatro bloques analíticos, caja y últimas ventas; los paneles poseen consultas propias | Separar orquestación, resumen y visualizaciones; retirar detalles solo cuando tengan destino verificado |
| `dashboard/summaryApi.ts` y OpenAPI | Cada comparación tiene `previous`, `change`, `changePercent` | La gráfica actual/anterior no necesita endpoint nuevo ni reconstrucción de valores |
| `analytics/categoriesApi.ts` y OpenAPI | Todas las categorías con movimiento, sin paginación ni top N; denominadores y porcentajes calculados en backend | Dona y barras pueden usar la misma respuesta completa, sin N+1 ni suma de páginas |
| `analytics/rankingApi.ts` | Top 5/10/20, dirección, totales del conjunto, `truncated` y nombres por fuente | Conservar orden del servidor y distinguir top visible del conjunto completo |
| `analytics/seriesApi.ts` | Hora/Día, límites de rango/buckets y campos de cobertura parcial | Dibujar por intervalo real; distinguir DST y parcialidad, sin perfil horario agregado inventado |
| `history/HistoryPage.tsx` | Estado/filtros propios, conversión de fechas a medianoche UTC y resumen con listado | No montarlo sin adaptación dentro de Ventas; separar piezas reutilizables sin cambiar las fechas del historial operativo |
| `cash/AdminCashPage.tsx` | Selección inicial `history`; el efecto del historial se ejecuta antes del retorno de Caja del turno | Conservar Historial como entrada; separar contenidos para impedir consultas al historial oculto |
| `styles/terminal/tokens.css` | Tokens vigentes claros, acento `#2563eb`, familia Outfit/Inter con fallbacks | Reutilizar identidad vigente en vez de imponer los hex orientativos de la spec |
| `package.json` | React/TS/Router, Vitest, MSW, Playwright y axe; sin biblioteca gráfica | Proponer SVG/CSS y componentes existentes, sin instalar dependencias |

Las referencias a `src/` en este plan son relativas a `frontend/unified/`. Esta investigación es estática: no equivale a pruebas live ni a aceptación visual.

## 3. Arquitectura frontend objetivo

```text
Guarda ADMINISTRADOR existente
  AdminPage / shell (barra lateral conservada)
    Estado de navegación y filtros validados
    Inicio
      Resumen del periodo compartido
      Resumen | Ventas | Productos | Categorías
      Orquestador de datos solo de la vista activa
      Visualizaciones ejecutivas y enlaces a detalle
    Ventas
      Historial | Analítica
    Productos
      Catálogo | Ranking | Sin movimiento
    Categorías
      Catálogo | Participación
    Caja
      Historial de caja | Caja del turno
```

### Separación de responsabilidades

1. **Navegación:** resolver ruta, sección válida y filtros serializables; no consultar datos.
2. **Lectura de datos:** invocar adaptadores estrictos actuales con cancelación, clave de consulta y estados independientes.
3. **Presentación:** gráficas sin fetch interno, valores formateados y detalle exacto bajo demanda.
4. **Flujos existentes:** reutilizar ticket, catálogo y caja; no copiar mutaciones ni lógica de autenticación.

Propuesta de archivos/módulos:

| Ubicación | Cambio previsto |
| --- | --- |
| `admin/AdminPage.tsx` | Enlace de Ventas, selección de espacios, composición de secciones y contexto; preservar resto del menú |
| `admin/navigation/` | Lectura/escritura de query, enlaces internos y selector segmentado con semántica nativa |
| `admin/dashboard/` | Resumen extraído, filtros reutilizables, vistas ejecutivas y orquestación de recursos activos |
| `admin/charts/` | Línea, barras, dona, escalado exacto/acotado, leyendas y alternativa de datos; alcance administrativo |
| `admin/sales/` | Página administrativa de Ventas con Historial/Analítica y filtros de negocio |
| `admin/analytics/` | Separar fetch de representación donde sea necesario; conservar parsers, CSV y semántica |
| `admin/Collection` (extracción mínima, si necesaria) | Hacer reutilizable el CRUD actual sin alterar reglas de empleados/grupos/valores |
| `admin/cash/AdminCashPage.tsx` | Separar historial y turno para montar únicamente la vista activa |
| `history/HistoryPage.tsx`, `sales/`, `payment/` | Extraer piezas mínimas de tabla/ticket si reduce duplicación; conservar wrapper operativo y contratos |
| `styles/terminal/admin-shell.css` y estilos acotados nuevos | Secciones, grid gráfico y estados; no restilizar POS, cliente o Cocina |

No es necesario sustituir el router raíz: puede conservarse `administracion/*` y resolver los espacios dentro del shell. `src/app/router.tsx` solo cambia si las pruebas demuestran una necesidad concreta, sin ampliar permisos.

## 4. Navegación, URL y ciclo de vida

### Esquema propuesto

Usar enlaces con `NavLink`/`Link`, navegación nativa y `aria-current` en un selector visual segmentado. No usar roles de tabs si se implementa como navegación por URL; no exigir flechas propias de tabs a enlaces normales.

| Espacio | Ruta | Parámetro `vista` permitido | Entrada por defecto |
| --- | --- | --- | --- |
| Inicio | `/terminal/administracion` | `resumen`, `ventas`, `productos`, `categorias` | `resumen` |
| Ventas | `/terminal/administracion/ventas` | `historial`, `analitica` | `historial` |
| Productos | `/terminal/administracion/catalogo` | `catalogo`, `ranking`, `sin-movimiento` | `catalogo` |
| Categorías | `/terminal/administracion/categorias` | `catalogo`, `participacion` | `catalogo` |
| Caja | `/terminal/administracion/caja` | `historial`, `turno` | `historial`, igual que hoy |

- Mantener aliases, enlaces históricos y rutas fuera de administración. No redirigir `/terminal/historial` al espacio administrativo.
- Parámetros analíticos propuestos: `from`, `to` UTC canónicos; `method=CASH|STRIPE` (omitir para todos); `metric`, `top`, `direction`, `granularity` solo donde correspondan. `vista` no colisiona con pathname.
- Validar mediante allowlists y utilidades de periodos vigentes, sin enviar parámetros de UI al backend. URL inválida muestra error recuperable sin consulta incompatible; sección desconocida vuelve a la sección por defecto mediante reemplazo, no bucle de historial.
- Persistir en URL solo filtros no sensibles. No serializar ventas, IDs de clientes, tickets, NIP, contraseñas ni cursores opacos de datos privados.
- Al aplicar filtros o cambiar sección usar navegación que permita Atrás/Adelante; normalizaciones usan replace. Escribir en campos no consulta hasta aplicar.
- URL explícita prevalece sobre memoria. Una ruta sin filtros restaura el contexto compatible de la sesión activa; sin contexto usa Hoy/Todos. Catálogo y Caja del turno ignoran filtros de ventas.
- El contexto se limita a filtros, selección y, si hace falta, índice/cadena de cursores en memoria para regresar al historial. No mantener payloads de ventas/tickets al cambiar de actor.
- En recarga restaurar filtros/sección desde URL; el historial paginado puede reiniciar en primera página porque el cursor no se persiste.
- Al salir de una sección con formulario sensible o resultado incierto, respetar el bloqueo/reconciliación existente. Nunca desmontarlo para eludir una escritura pendiente; no persistir borradores con secretos para recuperarlos luego.
- El foco sigue el patrón de navegación: encabezado de espacio al cambiar de módulo; no forzar foco en cada refresco ni perderlo por remount del selector.

## 5. Datos, consultas y actualización

### Matriz de recursos activos en Inicio

| Vista | Consultas necesarias, además del resumen compartido |
| --- | --- |
| Resumen | Series; ranking top 5/unidades; categorías/importe. La dona de pagos reutiliza summary |
| Ventas | Series para tendencia; series horarias para actividad si están permitidas. Compartir respuesta si filtros/granularidad coinciden. Comparación reutiliza summary |
| Productos | Ranking top y ranking bottom con misma métrica/top N; son dos consultas distintas justificadas |
| Categorías | Una participación por métrica compartida por dona y barras |

- Resumen del periodo permanece montado al cambiar la vista gráfica; no se vuelve a pedir summary solo por cambiar `vista`.
- Series de tendencia: Hora para Hoy cuando sea válida; Día para periodos mayores por defecto. En Ventas detalladas se permite Hora/Día según contrato.
- Actividad por intervalo: Hora hasta el máximo vigente de 31 días/744 horas, respetando máximo real de buckets; Día si no es válida. Reutilizar validadores actuales en vez de duplicar límites.
- En módulos consultar únicamente el contenido montado: Catálogo no carga ranking; Ranking no carga Sin movimiento; Caja del turno no carga historial.

### Orquestación propuesta sin biblioteca nueva

- Un propietario de cada recurso por vista activa; los componentes gráficos reciben el DTO validado. Dos gráficas del mismo recurso no hacen fetch por separado.
- Clave estable por recurso, periodo, método, granularidad, métrica, dirección y top N aplicables; excluir parámetros irrelevantes.
- `AbortController` y protección por clave/versión de solicitud; el desmontaje cancela y una respuesta atrasada nunca reemplaza la consulta vigente. Soportar errores síncronos de los builders.
- No añadir caché global de datos privados. Compartir en el propietario común mientras la sección está activa; remontar puede consultar de nuevo. Sin prefetch de pestañas ocultas.
- «Actualizar resumen» refresca summary y recursos gráficos de la vista activa. Cada panel conserva error y timestamp propios; no exigir éxito conjunto mediante `Promise.all` que borre datos independientes.
- En módulos, actualizar invalida solo la sección visible; cambios en filtros reinician cursor y cierran detalle de ticket incompatible.
- No nuevos timers, actualización por foco ni polling. No prometer un snapshot atómico entre endpoints; las conciliaciones se hacen sobre dataset estable.

### Fuente exacta por visualización

Prefijo de API: `/api/v1`. Conservar parámetros/errores/roles definidos en OpenAPI y lectores existentes.

| Visualización | Fuente | Campos principales / precaución |
| --- | --- | --- |
| Línea de evolución | `/admin/dashboard/sales-series` | `buckets[].totalCents`, `ticketCount` o `unitsSold`; `start/end/localStart`, cobertura efectiva y parcialidad |
| Actividad | La misma serie con granularidad correspondiente | `ticketCount` por intervalo; no agrupar horas de distintos días ni llamar a esto afluencia |
| Dona de pagos | `/admin/dashboard/summary` | `paymentMix.cashCents`, `stripeCents`; importes exactos, sin porcentaje contable calculado con floats |
| Actual/anterior | Summary | Valor actual y `comparison.<métrica>.previous`; usar cambio/porcentaje del servidor en etiquetas |
| Más/menos vendidos | `/admin/dashboard/product-ranking` | `items`, `matchedTotals`, `matchedProductCount`, `truncated`; orden backend, ceros fuera de bottom |
| Dona/barras categorías | `/admin/dashboard/category-participation` | Todas las `items`, `denominator`, `sharePercent`; clasificación vigente, no top inventado |
| Sin movimiento | `/admin/dashboard/no-movement-products` | Lista y `totalNoMovementProducts`; disponibilidad no es inventario; conservar cursor y universo |
| Historial Ventas | `/sales`, ticket/orden autorizados existentes | `order=desc`, filtros de negocio, cursor opaco; no sumar filas para producir totales |
| Caja actual/historial | Flujos y lectores de caja existentes | Turno independiente de filtros; sin gráficas agregadas desde sesiones paginadas |

La disponibilidad de todas las categorías y de `previous` está confirmada estáticamente en OpenAPI. No se identifica una necesidad de contrato nuevo para la matriz aprobada.

## 6. Gráficas, precisión y accesibilidad

### Tecnología propuesta

Reutilizar representaciones existentes y extraer primitivas SVG/CSS donde aporte valor: línea, barras horizontales/verticales y dona. Sin Recharts, D3, Canvas ni otra dependencia añadida. Las primitivas reciben datos y manejan únicamente presentación/interacción, no cálculos de negocio.

- Escalar con enteros/BigInt: calcular ratios acotados antes de convertir coordenadas a `Number`; nunca convertir importes completos, conteos grandes o IDs. Probar máximo cero, grandes magnitudes y valores muy dispares.
- Labels, alternativa exacta, CSV y tooltips toman las cadenas originales y formateadores actuales. El redondeo geométrico no altera valores contables ni rankings.
- Donas usan magnitudes completas para ángulos; porcentajes de categorías conservan `sharePercent` del servidor. No forzar suma de porcentajes redondeados a 100.
- Base cero: estado vacío/sin base, sin una dona que sugiera distribución. Una sola muestra se representa con punto visible, no con línea artificial.
- Intervalos parciales se diferencian por etiqueta/patrón. Horas repetidas indican fecha y offset. No interpolar ventas ausentes ni omitir buckets de cero válidos.
- Barras parten de cero; etiquetas largas se adaptan sin perder el nombre completo accesible. No reordenar categorías en frontend.
- Muchas categorías: conservar segmentos y datos completos; leyenda paginada localmente y detalle exacto bajo demanda. No ocultar silenciosamente categorías ni inventar «Otros».
- Cada gráfica tiene nombre/descripción y alternativa accesible con los mismos datos. Usar `details/summary` o control equivalente para «Ver datos» sin consulta adicional.
- No hacer enfocables cientos de segmentos si la tabla exacta proporciona navegación completa. Si hay tooltip interactivo, ofrecer apertura/foco, cierre con Escape y contenido equivalente sin hover.
- Color nunca único indicador: leyenda, etiquetas, trazos/patrones. Preferir quietud; cualquier transición respeta `prefers-reduced-motion`.

## 7. Diseño con frontend-design y referencia previa

### Tokens y alcance CSS

Heredar `--term-bg-primary`, `--term-bg-secondary`, `--term-text-main`, `--term-border-light`, `--term-color-accent` y `--term-font-family`. Los hex de la spec eran orientativos: no sustituir los tokens vigentes ni cargar fuentes nuevas. Añadir solo colores de series locales que superen contraste y no parezcan estados de éxito/error.

Usar selectores acotados al dashboard/espacios afectados; no reglas globales `svg`, `table` o `button`. Revisar orden de importación y especificidad frente a `base.css` y `styles/terminal/`.

### Dos pasadas de diseño

1. Preparar composición anotada y referencia accesible con las tres imágenes, identidad vigente, estado/fixture/reloj/commit y viewports. Mostrar Resumen y al menos una sección detallada; revisar legibilidad y altura total real del shell antes de codificar la composición final.
2. Aplicar `frontend-design`, criticar densidad/repetición y validar que la gráfica principal tenga mayor jerarquía, sin tarjetas clonadas ni copia del tema oscuro. Obtener aprobación de la composición cuando exista ambigüedad; al cierre, comparación y aceptación humana de la UI real.

No generar imágenes de inspiración sin petición adicional. La referencia puede ser composición documentada/capturas del entorno de prueba, no requiere una herramienta de generación.

### Layout

- Resumen conservado arriba, no sticky. Debajo selector de Inicio y grid: tendencia ancha + pagos; productos + categorías.
- A 1440×900, objetivo de hasta cuatro gráficas visibles junto al resumen mediante altura contenida, no texto diminuto. No garantizar que todos los casos de etiquetas/datos quepan sin scroll.
- A 1280×800 admitir scroll moderado; a 768×1024 ajustar columnas; a 390×844 una columna sin overflow de página. A 200 % de zoom priorizar reflow y acceso, no el objetivo de cero scroll.
- Los datos exactos no quedan desplegados por defecto; el selector permanece identificable y solo existe una sección activa.
- El bloque de filtros no se multiplica dentro de cada panel: uno por contexto analítico; controles específicos junto a su gráfica o sección.

## 8. Integración y migración incremental

Estas son fases de trabajo, **no tasks ejecutables ni autorización de secuencia**. Cada fase se descompondrá posteriormente en unidades atómicas verificables.

| Fase | Resultado | Dependencia / puerta |
| --- | --- | --- |
| A — Referencia y base | Baseline, fixtures, composición aprobable y contrato de navegación/filtros | Plan aprobado y tasks autorizadas; sin capacidades ficticias |
| B — Secciones y contexto | Selector por URL, ciclo de vida y pruebas de rutas/estado | A; formularios con resultado incierto no pierden protección |
| C — Destinos de detalle | Ventas/Productos/Categorías/Caja integrados con sus secciones y CSV | B; verificar cada destino antes de retirar su bloque de Inicio |
| D — Presentaciones gráficas | Primitivas/adaptadores puros y mejoras de series, ranking/categorías con datos exactos bajo demanda | A; pruebas de precisión/accesibilidad; integración sobre destinos de C |
| E — Inicio ejecutivo | Resumen conservado y cuatro vistas con recursos activos deduplicados | B, C y D; retirar caja/tablas operativas de Inicio en esta entrega |
| F — Aceptación | Conciliación live, regresión, axe/teclado, capturas y Electron | Integración completa; revisión independiente y aceptación humana |

### Detalles de migración

- **Ventas:** reutilizar cliente/listado/ticket y extraer presentación mínima del historial si procede. Wrapper administrativo usa fechas de Tijuana y periodo validado; el historial operativo conserva sus filtros UTC actuales y rutas. Cubrir ambos en regresión, sin ampliar la corrección a todo el historial legado.
- **Productos/Categorías:** envolver `Collection` en secciones; evitar que las consultas del CRUD sigan activas en Ranking o Participación. Conservar creación rápida de referencias, configuración de opciones e imágenes.
- **Caja:** aislar el efecto de historial en un componente montado solo en Historial. Caja del turno reutiliza `CashSessionPanel` sin otro formulario/consulta paralelo; conservar responsable/fondo/efectivo/esperado.
- **Inicio:** extraer resumen y filtros antes de sustituir la composición. Reutilizar DTOs para vistas compactas, no renderizar los componentes completos de detalle con tablas ocultas por CSS.
- **Flujos sensibles:** no duplicar POST de cobro, generación de accesos o apertura/cierre; consultar ticket conserva la lectura protegida existente.

## 9. Estrategia de verificación y trazabilidad

| Criterios de la spec | Evidencia prevista |
| --- | --- |
| CA-01 / RF-01,09,15 | Componentes de resumen y filtros; mocks de respuesta tardía; conciliación de summary y comparación en entorno estable |
| CA-02 / RF-02,03,04 | E2E de cada vista de Inicio; comprobación de presencia/ausencia de paneles y capturas |
| CA-03 / RF-05–08,12 | E2E por módulo; regresión CRUD, ticket/orden, caja y las cinco exportaciones CSV |
| CA-04 / RF-09,10,14 | Contadores de llamadas MSW/Playwright por sección; cancelación, desmontaje, clave y errores síncronos |
| CA-05 / RF-13 | Deep links, recarga, cambio de vista, filtros transferidos, Atrás/Adelante y limpieza de sesión |
| CA-06 | Unitarias de escalado/periodos; DTO inválido, cero, base cero, límites, DST, grandes enteros y 401/403/429 |
| CA-07 / RF-11 | axe, teclado, foco, alternativa exacta, contraste y movimiento reducido; no solo inspección SVG |
| CA-08 | Capturas comparables y revisión a cuatro viewports, zoom 200 %, labels largos, muchas categorías y cero ventas |
| CA-09 | API de ensayo autorizada y dataset estable: cifras exactas/CSV y recursos compartidos conciliados; registrar timestamps |
| CA-10 | Rutas por rol, sesiones y navegador/Electron; comprobar historial de cajero no modificado semánticamente |
| CA-11 | Revisión técnica/visual independiente y aceptación humana, con bloqueantes documentados |

### Comandos previstos, no ejecutados en esta entrega

Desde `frontend/unified/`, con Node compatible con `package.json` (>=22.13 y <23):

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:e2e
npm.cmd run build
```

Las tasks concretarán pruebas dirigidas junto a componentes y utilidades, y suites E2E existentes `dashboard-*` que deban adaptarse. Actualizar expectativas por traslado de bloques, no quitar aserciones para ocultar regresiones. `test:e2e` acepta cero tests por su script: verificar el número y descubrimiento real; cero no acredita cobertura.

Solo con API de ensayo y dataset autorizados:

```powershell
npm.cmd run test:e2e:live
```

La configuración live desactiva traces, vídeo, HAR y capturas por credenciales: conservar esa protección. La evidencia visual se genera con fixtures simuladas sin secretos y se distingue de las conciliaciones live. No ejecutar migraciones, resets ni pruebas contra datos reales de negocio.

Verificar Electron con el wrapper vigente (`npm.cmd run electron:dev`) en entorno autorizado y origen permitido; probar rutas y aislamiento, no declarar distribución/HTTPS por un build local. No ejecutar empaquetado o despliegue automáticamente.

No se prevén verificaciones backend por cambios de runtime en esta evolución frontend. Si una task requiere tocar contrato/backend, se separa y aplica su workflow y matriz completa tras autorización.

## 10. Evidencia, revisión y cierre

- Proponer `specs/dashboard-admin-002/validation.md` para decisiones, RF/CA, comandos/resultados, revisiones y pendientes; crearlo al ejecutar las tasks, no inventar evidencia ahora.
- Referencias y capturas comparables bajo `specs/dashboard-admin-002/evidence/` o ubicación de artefactos aprobada, sin versionar secretos ni payloads privados. Fijar commit, tema, rol, fixture, reloj, viewport y estado.
- Vincular la evolución desde los registros DA-001 al implementarla, sin cambiar sus cierres históricos ni mezclar estas tasks con el STATUS de unificación.
- Revisor técnico independiente del autor; revisión de fidelidad/accesibilidad y aceptación visual del responsable. Nombres/asignaciones se confirman en las tasks; no se han delegado agentes en este encargo.
- No cerrar como aceptado si faltan la conciliación live, Electron, referencia o aprobación humana requeridos: registrar como pendiente/bloqueado, no sustituir por mocks.
- Commits, push, merge y despliegue requieren encargo propio; este plan no los autoriza.

## 11. Reversión y control de alcance

- Entregar cambios pequeños por módulo, sin migraciones ni flags persistentes nuevos; mantener siempre accesibles rutas y flujos existentes durante la transición.
- Antes de retirar un bloque de Inicio, verificar su destino y conservar un cambio aislado revisable; no borrar parsers/CSV reutilizados.
- Ante regresión, detener la fase afectada y corregir dentro de su alcance. La reversión se hará sobre cambios identificados propios y con autorización; no usar reset/checkout destructivo ni descartar trabajo ajeno.
- En el árbol actual hay traslados/eliminaciones documentales ajenos a este plan; no se restauran, limpian ni incluyen en futuros commits de DA-002 por inferencia.

## 12. Decisiones propuestas y siguiente puerta

Decisiones aceptadas con la aprobación explícita del plan (no equivalen a aceptación visual de una UI todavía no implementada):

1. Selector de secciones como enlaces nativos segmentados, estado en `vista` y rutas propuestas.
2. Estado de filtros en URL/memoria de sesión; payloads privados no persistentes.
3. SVG/CSS sin dependencia nueva y recursos compartidos por propietario de la vista activa.
4. Reutilización de tokens/fuentes actuales, composición previa y revisión visual humana.
5. Migración destinos primero, Inicio después; Caja sigue abriendo en Historial.
6. Separación del historial operativo UTC y el contexto administrativo Tijuana.
7. Matriz de pruebas, privacidad live, evidencia y registro propios de DA-002.

**Siguiente paso:** revisar y aprobar `tasks.md`, y seleccionar explícitamente una tarea para ejecución. La aprobación de spec/plan no aprueba contratos nuevos, dependencias ni la ejecución automática de las tareas futuras.
