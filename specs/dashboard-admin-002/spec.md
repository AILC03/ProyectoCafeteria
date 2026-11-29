# DA-002 — Dashboard administrativo gráfico y navegación por secciones

- Fecha: 2026-11-28.
- Estado: **aprobada por el responsable en esta conversación el 2026-11-28**, mediante «aprueba spec haz el plan». La aprobación incluye la distribución de secciones, gráficas y ruta administrativa de Ventas; autoriza redactar el plan, no implementar código ni ejecutar tasks.
- Método: SDD, spec first. Primero se aprueba esta spec; después se redacta y aprueba el plan; al final se redactan y aprueban las tasks. No se inicia implementación por aprobar documentación.
- Ubicación vigente: `specs/dashboard-admin-002/`, bajo la raíz del proyecto. La entrega inicial creó solo la spec. El responsable aprobó posteriormente [el plan](plan.md) y solicitó redactar [las tasks](tasks.md), pendientes de aprobación propia. No se autorizan cambios de código por esta aceptación documental.
- Antecedente: [DA-001](../../frontend/docs/specs/dashboard-admin/spec.md). Esta especificación es una evolución, no una sustitución de sus reglas de negocio, seguridad, precisión ni contratos aceptados.

## 1. Problema y objetivo

Inicio concentra resumen, series, ranking, productos sin movimiento, categorías, caja actual y últimas ventas en una página larga. La consulta requiere recorrer bloques que pertenecen a módulos distintos y la información gráfica tiene poca jerarquía.

El objetivo es convertir Inicio en una vista ejecutiva gráfica de la cafetería y distribuir el detalle operativo y analítico en el módulo correspondiente. Cada módulo tendrá secciones seleccionables, inspiradas en el selector «En preparación / Pedidos anteriores» de Cocina, en lugar de mostrar todo simultáneamente.

«Todo lo que pueda convertirse en gráfica» significa visualizar las métricas verificables que aporten una comparación útil. No significa convertir identificadores, formularios, fechas de alta o datos personales en gráficas, ni habilitar estadísticas sin fuente agregada completa.

## 2. Referencias y jerarquía de diseño

Las tres imágenes adjuntas por el responsable son las referencias de este encargo:

1. **Resumen del periodo:** conservar en Inicio el bloque de filtros, actualización, cuatro indicadores, comparaciones y mezcla por importe. Conservar contenido y capacidades; se permite ajustar espaciado y composición responsive, no eliminar información.
2. **CAFÉ POS:** inspirarse en la distribución de gráficas de línea, dona y barras, su jerarquía y lectura conjunta. **No copiar la paleta oscura/café**, las cifras de ejemplo, estados de operación ni opciones de menú no solicitadas.
3. **Cocina:** adoptar el patrón de secciones con selección visible y un solo contenido activo.

Aplicar `frontend-design` durante el diseño y la implementación. La identidad vigente y las instrucciones del responsable prevalecen sobre preferencias genéricas de la skill. Las imágenes están en la conversación, no como archivos versionados: antes de implementar se debe fijar una referencia accesible y trazable o una composición aprobada basada en ellas.

## 3. Base comprobada en el repositorio

Fuentes de esta propuesta:

- `frontend/unified/src/features/terminal/admin/AdminPage.tsx`: navegación administrativa; Ventas apunta actualmente a `/terminal/historial`; Productos usa `/terminal/administracion/catalogo` y Categorías usa `/terminal/administracion/categorias`.
- `frontend/unified/src/features/terminal/admin/dashboard/DashboardSummary.tsx`: resumen, filtros, series, ranking, sin movimiento, categorías, caja actual y cinco últimas ventas montados en Inicio.
- `frontend/unified/src/features/terminal/admin/analytics/`: lectores y componentes de series, ranking, sin movimiento y categorías, con CSV existentes.
- `frontend/unified/src/features/terminal/admin/cash/AdminCashPage.tsx`: Caja ya tiene «Historial de caja / Caja del turno»; se debe integrar y no duplicar ese flujo.
- `frontend/unified/src/features/terminal/admin/orders/AdminOrdersPage.tsx` y `customers/AdminCustomersPage.tsx`: existen pantallas específicas. No se tratarán como capacidades inexistentes por el estado histórico de documentos anteriores.
- `frontend/docs/specs/dashboard-admin/contracts/` y `backend/docs/api/openapi.yaml`: fuentes de los contratos y sus límites; validar su vigencia al preparar el plan.

Esta inspección es estática. No acredita ejecución actual de API, base de datos, navegador ni Electron. Si hay discrepancias entre documentación histórica y código, el plan debe conciliarlas explícitamente antes de implementar la parte afectada.

## 4. Alcance y exclusiones

### Incluido

- Conservar el resumen de Inicio y añadir vistas gráficas ejecutivas.
- Trasladar series de ventas y últimas ventas a Ventas.
- Trasladar ranking y activos sin movimiento a Productos.
- Trasladar participación por categorías a Categorías.
- Trasladar caja actual a Caja, integrada con las secciones existentes.
- Introducir navegación interna por secciones en los módulos afectados.
- Mantener detalle, CRUD, filtros, ticket y CSV disponibles en su nuevo contexto.
- Mejorar la presentación de las series y la coordinación de filtros/actualización.
- Incorporar pruebas de navegación, gráficas, accesibilidad y regresión.

### Excluido

- Reescribir POS, Cocina, disponibilidad, portal cliente o autenticación.
- Rediseñar globalmente Pedidos, Clientes, Empleados, grupos y valores de opciones o Configuración. Sus enlaces y funciones se conservan.
- Crear analítica de clientes/empleados, inventario, rentabilidad, costos, devoluciones netas, objetivos o predicciones.
- Añadir conteos globales de estados de órdenes o gráficas históricas de caja calculadas desde páginas parciales.
- Añadir roles, proveedores, migraciones, polling, dependencias gráficas o endpoints automáticamente.
- Exportaciones de imágenes, PDF o XLSX; se conserva CSV.
- Copiar la paleta de la imagen 2 o cambiar la identidad visual de otras áreas.

## 5. Arquitectura de información propuesta

La barra lateral conserva sus grupos y opciones actuales. Ventas pasa a un espacio administrativo propio para no sacar al administrador del shell; el historial operativo sigue disponible para sus actores actuales.

| Opción lateral | Secciones seleccionables | Contenido |
| --- | --- | --- |
| Inicio | Resumen · Ventas · Productos · Categorías | Resumen persistente y una selección acotada de gráficas ejecutivas por sección |
| Ventas | Historial · Analítica | Historial con últimas ventas primero, detalle/ticket y CSV; series completas con métricas y granularidad |
| Productos | Catálogo · Ranking · Sin movimiento | CRUD existente; más/menos vendidos y gráfica; activos sin ventas y listado paginado |
| Categorías | Catálogo · Participación | CRUD existente; gráfica, métricas y desglose por categoría |
| Caja | Caja del turno · Historial de caja | Caja actual y flujos autorizados existentes; historial existente separado |

Inicio abre en Resumen; Ventas en Historial; Productos y Categorías en Catálogo. Caja conserva su selección inicial vigente, que deberá verificarse en el plan. No se cambia su comportamiento por inferencia.

Las secciones de Inicio son resúmenes gráficos, no copias completas de los módulos. Las tablas extensas, formularios CRUD, paginación analítica y controles avanzados pertenecen al módulo detallado.

### Rutas y contexto

- Mantener `/terminal/administracion` para Inicio y las rutas actuales de Productos, Categorías y Caja.
- Proponer `/terminal/administracion/ventas` para Ventas; su adopción se confirma al aprobar esta spec.
- Conservar `/terminal/historial` y sus permisos; no redirigir indiscriminadamente a cajeros a administración.
- Representar la sección activa en una ruta o parámetro de URL no sensible, con enlaces directos, recarga y Atrás/Adelante funcionales. La estrategia concreta se define en el plan.
- Los enlaces «Ver detalle» desde Inicio abren la sección correcta del módulo y transfieren periodo, método y métrica compatibles, sin datos privados en URL.
- Al volver, conservar filtros y sección dentro de la sesión activa. Limpiar contexto privado al salir o cambiar de actor; no usar almacenamiento persistente para payloads operativos.
- Los filtros de analítica no deben filtrar silenciosamente los catálogos CRUD ni la caja actual.

## 6. Inicio: resumen conservado y catálogo de gráficas

El bloque de la imagen 1 se conserva en todas las secciones de Inicio: periodo, rango, método, actualización, ventas registradas, tickets, promedio, unidades, comparaciones y mezcla por importe. No será una cabecera fija que ocupe permanentemente el viewport al desplazarse.

Las pestañas controlan **solo el área gráfica inferior**. Cada sección presenta entre dos y cuatro gráficas; no todas las gráficas del dashboard a la vez.

| Sección | Gráfica | Representación y fuente |
| --- | --- | --- |
| Resumen | Comportamiento de ventas | Línea de importe por intervalo; `/admin/dashboard/sales-series` |
| Resumen | Métodos de pago | Dona efectivo/tarjeta por importe, con leyenda e importes exactos; `/admin/dashboard/summary` |
| Resumen | Productos más vendidos | Barras horizontales, top 5 por unidades; `/admin/dashboard/product-ranking` |
| Resumen | Participación por categorías | Barras horizontales por importe; `/admin/dashboard/category-participation` |
| Ventas | Ventas a lo largo del periodo | Línea por importe, conmutador de métrica a tickets o unidades; series existentes |
| Ventas | Actividad por intervalo | Barras de tickets pagados por hora cuando el rango lo permite; por día en rangos mayores |
| Ventas | Comparación del periodo | Barras agrupadas actual/anterior para una métrica seleccionada: importe, tickets, promedio o unidades; summary existente |
| Productos | Más vendidos | Barras por unidades o importe, top 5/10/20; ranking existente |
| Productos | Menos vendidos con movimiento | Barras separadas, excluyendo ceros; ranking existente |
| Categorías | Distribución por categoría | Dona por unidades o importe con leyenda accesible y denominador explícito |
| Categorías | Comparación de categorías | Barras por unidades o importe, con valores exactos en alternativa tabular |

Las rutas de la tabla tienen prefijo `/api/v1`. Representar un mismo dataset con dos formas distintas no autoriza duplicar consultas idénticas.

### Reglas de interpretación

- No mezclar MXN, tickets y unidades en un mismo eje. Cada métrica tiene etiqueta y unidad inequívocas.
- Comparación actual/anterior usa los valores entregados por backend: el DTO vigente expone `comparison.<métrica>.previous`, además del valor actual, variación y porcentaje. No reconstruir el anterior a partir de porcentajes ni recalcular la comparación en frontend.
- «Actividad por intervalo» no significa órdenes pendientes, afluencia de clientes ni promedio por hora del día. No agrupar múltiples días en un supuesto perfil de demanda sin una definición y contrato aprobados.
- Mantener distinción entre cero real, intervalo parcial y dato ausente; respetar DST y horas repetidas con offset/etiqueta distinguible.
- No graficar productos sin movimiento como barras de valor cero sin utilidad: permanecen en su sección como conteo y lista verificables. Una proporción vendidos/no vendidos requeriría un denominador completo no demostrado y no forma parte de esta spec.
- Categorías usan la clasificación vigente y su advertencia de posible reclasificación histórica.
- Para muchas categorías, barras desplazables dentro del panel y leyenda paginada o presentación equivalente. No truncar ni agrupar en «Otros» sin que el remanente sea exacto y se identifique; el detalle completo sigue disponible.
- No añadir minigráficas de tendencia al ticket promedio: actualmente el promedio global no demuestra una serie temporal de promedios.
- Con cero ventas, mostrar estado vacío y valores cero reales; no una dona rellena que sugiera participación.

## 7. Integración por módulo

### Ventas

- El módulo reúne Historial y Analítica en el shell administrativo.
- Historial abre con ventas más recientes primero; satisface el acceso a «últimas ventas» sin duplicar una segunda tabla de cinco filas y otra de historial.
- Mantener filtros, cursor opaco, detalle de orden, ticket protegido y exportación completa CSV, no solo filas visibles.
- Analítica integra las series actuales, con selección explícita de importe/tickets/unidades, Hora/Día según límites y presentación gráfica legible.
- Los datos exactos de la serie se muestran mediante «Ver datos» o sección secundaria, no como una tabla larga siempre expandida bajo la gráfica.
- Un cambio de filtros reinicia cursor y descarta respuestas anteriores. Actualizar refresca los datos de la sección activa; no añade polling.

### Productos

- Catálogo conserva CRUD, imágenes, opciones y restricciones existentes.
- Ranking conserva más/menos vendidos con movimiento, métrica, top N, desempates del servidor y CSV.
- Sin movimiento conserva productos activos, disponibilidad, categoría, alta, paginación y CSV; no confunde disponibilidad con existencia de inventario.

### Categorías

- Catálogo conserva altas, cambios y restricciones de baja de categorías asociadas.
- Participación integra gráfica, métrica, denominadores, desglose exacto y CSV existentes.

### Caja

- Caja actual desaparece de Inicio como panel operativo y se integra en Caja del turno.
- Reutilizar el panel existente sin duplicar otra consulta o formulario de apertura/cierre.
- Distinguir responsable, fondo inicial, ventas en efectivo y efectivo esperado. No llamar «saldo disponible» al esperado.
- Caja del turno no recibe filtros de ventas del dashboard. Historial mantiene sus propios filtros.
- No se añaden gráficas históricas a partir de una página de sesiones ni operaciones sobre caja ajena no autorizadas.

## 8. Dirección visual con frontend-design

### Sistema compacto propuesto

Mantener la familia visual clara y azul de la interfaz mostrada, sin convertir el dashboard en una plantilla oscura. Los siguientes valores son una propuesta para esta superficie; el plan debe contrastarlos con los tokens y temas vigentes, sin introducir un tema global nuevo:

| Token | Valor orientativo | Uso |
| --- | --- | --- |
| Superficie | `#FFFFFF` | Paneles y lectura de datos |
| Fondo | `#F3F6FA` | Separación de áreas |
| Texto principal | `#14263D` | Títulos, cifras y etiquetas |
| Acción / serie principal | `#2450DB` | Selección, línea de ventas, foco según contraste |
| Serie secundaria | `#087E8B` | Contraste entre datasets, no significado automático de éxito |
| División | `#CBD5E1` | Bordes y ejes discretos |

- Tipografía: heredar la familia vigente; cifras tabulares y jerarquía de pesos/tamaños. No descargar fuentes ni rediseñar la tipografía global.
- Composición: alinear títulos, ejes y cifras a la izquierda; una gráfica de tendencia dominante y paneles secundarios de tamaño según contenido, no una cuadrícula de tarjetas idénticas.
- Densidad: conservar cifras legibles y controles compactos, sin textos técnicos extensos permanentemente desplegados.
- Secciones: selector segmentado reconocible como el de Cocina, con selección visible y foco; no simular pestañas mediante encabezados que solo hacen scroll.
- Gráficas: sin 3D, degradados decorativos, ejes engañosos ni animaciones automáticas que retrasen la lectura. Barras parten de cero; cualquier dominio de línea no cero debe ser evidente.
- No depender solo de color: leyendas, etiquetas, trazos/patrones o marcadores cuando proceda.

### Composición orientativa de Inicio

```text
Barra lateral | Resumen del periodo               Actualizar
              | Periodo / rango / método
              | Ventas | Tickets | Promedio | Unidades
              | Efectivo / Tarjeta
              | [Resumen] [Ventas] [Productos] [Categorías]
              | Tendencia de ventas (ancha) | Métodos de pago
              | Top productos              | Categorías
```

La singularidad reside en la lectura operativa de la cafetería y el contraste entre evolución y composición, no en decoración temática. Las cuatro tarjetas de indicadores se mantienen porque el responsable las pidió explícitamente.

### Densidad y desplazamiento

- Objetivo de composición a 1440×900: resumen, selector y hasta cuatro gráficas compactas visibles sin una cadena extensa de bloques operativos; si hace falta, simplificar etiquetas/controles, no encoger texto hasta volverlo ilegible.
- A 1280×800 se admite desplazamiento vertical moderado. No se promete «cero scroll» para cualquier pantalla, zoom o tamaño de texto.
- A 768×1024 usar una o dos columnas según espacio real; a 390×844 una columna. Debe poder consultarse cada sección sin renderizar el resto del módulo.
- Sin desbordamiento horizontal de la página; tablas o series densas pueden tener desplazamiento local señalado. Evitar paneles con scroll vertical anidado salvo listas realmente justificadas.
- «Ver datos» expande únicamente el detalle solicitado. El contenido fuera de la sección activa no ocupa espacio ni sigue disparando consultas.

## 9. Requisitos funcionales verificables

| ID | Requisito |
| --- | --- |
| RF-01 | Al abrir Inicio, conservar todos los controles y valores del resumen de la imagen 1, con la sección Resumen seleccionada. |
| RF-02 | Al seleccionar una sección, mostrar solo su contenido; mantener disponibles la navegación lateral y el contexto pertinente. |
| RF-03 | Inicio no mostrará las tablas completas de series, ranking, sin movimiento, categorías, últimas ventas ni el panel de caja actual. |
| RF-04 | Cada gráfica de Inicio tendrá título, métrica/unidad, filtros aplicados, estado de actualización y acceso al detalle correspondiente. |
| RF-05 | Ventas integrará Historial y Analítica sin retirar el historial operativo ni sus permisos. |
| RF-06 | Productos integrará Catálogo, Ranking y Sin movimiento sin perder CRUD, filtros analíticos, paginación ni CSV. |
| RF-07 | Categorías integrará Catálogo y Participación, manteniendo clasificación vigente y advertencias. |
| RF-08 | Caja integrará la caja actual en Caja del turno y conservará Historial de caja sin mezclar sus periodos. |
| RF-09 | Cambiar periodo, método o métrica invalidará datos incompatibles; ninguna respuesta antigua se presentará bajo filtros nuevos. |
| RF-10 | Cada panel distinguirá carga, vacío, error recuperable y éxito; no sustituirá una caída por ceros ni bloqueará paneles independientes correctos. |
| RF-11 | Todas las gráficas tendrán alternativa tabular o textual exacta, accesible bajo demanda, con acceso por teclado a la misma información. |
| RF-12 | Los CSV existentes seguirán descargando el conjunto definido por el contrato con los mismos filtros/métrica/top N aplicables, no una captura ni solo la página visible. |
| RF-13 | Los enlaces de detalle conservarán filtros compatibles y navegación Atrás/Adelante; no volverán a Inicio por perder estado ni expondrán secretos. |
| RF-14 | Solo se consultarán capacidades autorizadas para la sección activa; no descargar páginas para fabricar agregados ni lanzar solicitudes para pestañas ocultas. |
| RF-15 | Actualizar será manual y explícito. En Inicio refrescará resumen y gráficas activas; en módulos, la sección activa. Cada dataset conservará su timestamp real. |

## 10. Datos, permisos y restricciones técnicas

- Backend calcula agregados, unidades, promedio y comparación sobre el conjunto completo. La interfaz adapta los datos para dibujar, no redefine reglas.
- Mantener dinero y conteos exactos en cadenas decimales/aritmética entera apropiada; IDs nunca convertidos a `Number`. Escalado gráfico acotado y probado; etiquetas, tooltips, tablas y CSV conservan valores exactos.
- America/Tijuana, límites `from` inclusivo / `to` exclusivo y manejo IANA/DST vigentes. Mantener límites por rango, buckets y top N del contrato.
- Toda consulta administrativa requiere ADMINISTRADOR en frontend y backend. CAJERO y PREPARACION conservan únicamente sus flujos vigentes; CLIENTE e invitado no acceden al dashboard.
- Reutilizar cookies, cliente HTTP, CSRF y gestor único de sesión. No introducir otro gestor, JWT ni persistencia de datos privados. Conservar manejo de 401/403/429 y resultado incierto de mutaciones.
- Electron conserva arranque y restricciones actuales de terminal, navegación de mismo origen y aislamiento. No añadir offline, `file://` ni Node al renderer.
- Preservar rutas públicas, cliente y terminal no afectadas y los accesos existentes. No retirar aplicaciones históricas como efecto de este cambio.
- No crear endpoints ni modificar OpenAPI en esta entrega. Una carencia de datos genera una propuesta contractual separada y aprobación explícita antes del código afectado.
- Reutilizar componentes/lectores y evitar consultas idénticas duplicadas entre tarjetas/gráficas activas. No preconsultar todas las pestañas ni añadir caché persistente o dependencia sin justificación aprobada.

## 11. Accesibilidad y estados

- Objetivo WCAG 2.1 AA: contraste de texto y componentes, foco visible, zoom y reflow, nombres accesibles, teclado y mensajes de carga/error comprensibles.
- Si las secciones se implementan como tabs, usar tablist/tab/tabpanel, selección, asociaciones y navegación con flechas/Home/End; si son enlaces de navegación, usar semántica nativa y estado de página actual. No mezclar patrones de forma incompleta.
- Tooltips no exclusivamente por hover; la alternativa exacta debe ser accesible con teclado y lector de pantalla.
- Leyendas legibles, importes en MXN, unidades explícitas y «Sin comparación» ante base anterior cero.
- Respetar movimiento reducido. Al cambiar de sección no mover foco inesperadamente; al volver de detalle recuperar contexto coherente.
- Formularios y mutaciones reutilizados conservan validaciones, motivos y protección de resultados inciertos.

## 12. Criterios de aceptación

| ID | Escenario y resultado esperado |
| --- | --- |
| CA-01 | Con datos de ensayo estables, Inicio conserva filtros, cuatro indicadores, comparaciones y mezcla de la imagen 1; sus valores coinciden con las respuestas verificadas de API. |
| CA-02 | Resumen presenta cuatro gráficas; las otras secciones presentan las gráficas de la matriz sin montar todos los detalles operativos debajo. |
| CA-03 | Ventas, Productos, Categorías y Caja alojan los bloques trasladados; ticket, CRUD, caja y CSV siguen funcionando con sus restricciones originales. |
| CA-04 | Seleccionar una sección oculta/desmonta contenido no activo sin llamadas nuevas de ese contenido; no hay respuestas cruzadas al cambiar rápidamente filtros o secciones. |
| CA-05 | Los enlaces desde gráficas abren módulo/sección correctos, conservan filtros compatibles y permiten volver mediante navegación del navegador. |
| CA-06 | Cero ventas, base anterior cero, DTO inválido, error parcial, 401/403/429, enteros grandes y cambio horario no generan valores ficticios, NaN, pérdidas de precisión ni fechas ambiguas. |
| CA-07 | Todos los gráficos se pueden interpretar sin depender del color y consultar con teclado/alternativa exacta; tabs o enlaces cumplen su patrón accesible. |
| CA-08 | Evidencia visual comparable a 1440×900, 1280×800, 768×1024 y 390×844 con rol, fixture, reloj y estado fijos; sin overflow global ni clipping de cifras/controles. A 200 % de zoom se conserva acceso a contenido y funciones. |
| CA-09 | Datos gráficos y CSV se concilian con API real de ensayo autorizada; los mocks solo acreditan comportamiento de interfaz, no exactitud de BD. |
| CA-10 | Regresión de rutas y permisos de administrador, cajero, preparación y cliente; verificación en navegador y Electron sin degradar seguridad ni flujos existentes. |
| CA-11 | Revisión técnica independiente y aceptación visual humana contra las referencias fijadas; ningún resultado se declara aprobado por inferencia. |

La futura implementación deberá registrar comandos y resultados reales, evidencia visual, limitaciones y pruebas omitidas. El plan definirá suites concretas y ubicación de evidencia; esta spec no declara pruebas ejecutadas ni capacidades implementadas.

## 13. Riesgos y decisiones para el plan

1. **Demasiadas gráficas:** se controla mediante secciones activas, máximo cuatro gráficas por vista y detalle bajo demanda; no un muro de tarjetas.
2. **Duplicación de paneles:** trasladar los bloques de detalle, no copiarlos. Inicio reutiliza los datos/representaciones resumidas con enlaces.
3. **Contratos insuficientes:** el resumen ya expone valores absolutos del periodo anterior; verificar la correspondencia con OpenAPI y la disponibilidad completa de categorías al preparar el plan. No inferir nuevas capacidades de listados paginados.
4. **Dependencia gráfica:** evaluar primero las representaciones existentes; cualquier librería nueva requiere propuesta de tamaño, accesibilidad, compatibilidad y aprobación. No se elige biblioteca en esta spec.
5. **Referencia visual no versionada:** fijar la composición, tema vigente y evidencia accesible antes del trabajo visual. La imagen 2 no sustituye los datos reales ni la identidad actual.
6. **Navegación y preservación de filtros:** concretar esquema de rutas/secciones y ciclo de vida del estado en el plan sin persistir información privada.
7. **Carga de datos:** acordar deduplicación, cancelación y límites sin polling, N+1 ni llamadas a pestañas inactivas. Medir antes de prometer latencia.
8. **Estado histórico de DA-001:** no reabrir cierres aceptados ni reescribir su historia. Registrar esta evolución con trazabilidad propia y referencias cruzadas al implementarla.

## 14. Puertas SDD y siguiente entrega

1. Revisar y aprobar esta spec, incluida la matriz de secciones, gráficas y ruta administrativa de Ventas.
2. Redactar el **plan**: arquitectura, compatibilidad, fuentes exactas por gráfica, composición visual aprobable, manejo de estado, estrategia de pruebas y migración incremental.
3. Revisar y aprobar el plan.
4. Redactar las **tasks** atómicas con dependencias, criterios, comandos, referencia visual y revisión independiente.
5. Aprobar tareas y autorizar explícitamente su ejecución según la secuencia acordada. No iniciar implementación, contratos, migraciones, commits, push ni despliegues por extensión de esta spec.
