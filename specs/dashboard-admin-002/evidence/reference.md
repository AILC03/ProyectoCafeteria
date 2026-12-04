# DA2-00 — Referencia visual y escenarios

- Fecha: 2026-11-28.
- Estado: **referencia propuesta; pendiente de revisión visual independiente y aprobación del responsable**.
- Base de captura: rama `feat/dashboard-admin-002`, commit `6914aa4` (sin cambios de código en la fecha de captura).
- Alcance: documentación y capturas del estado actual con datos simulados. No se modificó ninguna fuente de producto, contrato ni baseline aprobada.

## 1. Fuentes de referencia

### 1.1 Imágenes aportadas por el responsable (conversación del 2026-11-27/28)

No están versionadas como archivo. Su contenido se fija aquí para que la implementación no dependa de una imagen efímera:

| Ref | Contenido descrito | Uso obligatorio |
| --- | --- | --- |
| **R1 — Resumen del periodo** | Captura de la UI actual: título «Resumen del periodo», botón azul «Actualizar resumen», filtros de periodo (Hoy / Últimos 7 días / Últimos 30 días, Desde, Hasta, «Aplicar rango», «Método de pago»), línea de rango, cuatro tarjetas (Ventas registradas, Tickets, Ticket promedio, Unidades vendidas) con comparación, y «Mezcla por importe» con Efectivo y Tarjeta registrada | Se **conserva íntegro** en Inicio. Se permite compactar espaciado, no eliminar controles, valores ni notas |
| **R2 — «Dashboard» CAFÉ POS** | Barra lateral café oscuro, cuatro indicadores arriba, gráfica de línea ancha «Comportamiento de ventas», dona «Métodos de pago», barras horizontales «Productos más vendidos» y barras verticales «Horas de mayor demanda», más una franja «Estado de operación» | Inspira **la composición y jerarquía de gráficas**: una tendencia dominante, una composición (dona) y rankings comparables. **No** se copia la paleta oscura, las cifras de ejemplo, «Estado de operación» ni los ítems de menú no solicitados |
| **R3 — Cocina** | Selector segmentado «En preparación / Pedidos anteriores» con el activo en blanco sobre fondo gris, un solo contenido visible y paginación local | Inspira el **selector de secciones** de Inicio y de cada módulo. Es el patrón vigente en el producto, ya replicado en Caja |

### 1.2 Referencia vigente del producto

- Tokens y tema: `frontend/unified/src/styles/terminal/tokens.css` (paleta «Nordic Mint», fondo secundario `#f8fafc`, texto `#0f172a`, borde `#e2e8f0`, acento `#2563eb`, familia `'Outfit','Inter',…`).
- Shell administrativo: `styles/terminal/admin-shell.css`, barra lateral clara con grupos Operación / Catálogo / Equipo.
- Selector segmentado ya implementado: `AdminCashPage` («Historial de caja / Caja del turno»), que es la evidencia en producto de R3.
- Referencia funcional previa: `frontend/docs/specs/dashboard-admin/spec.md` (DA-001), sin reabrir sus cierres.

Los colores hex de la spec DA-002 eran orientativos; **prevalece el tema vigente**.

## 2. Entorno de captura

| Dimensión | Valor |
| --- | --- |
| Rol | ADMINISTRADOR (`Ana Referencia`) |
| Origen | Vite local `http://localhost:5173` mediante `playwright.config.ts` |
| Zona horaria | `America/Tijuana`; locale `es-MX` |
| Movimiento | `prefers-reduced-motion: reduce`; animaciones/transiciones a 0 |
| Datos | **Simulados** con `page.route` y fixtures de `src/test/`; no son datos de negocio ni acreditan API real |
| Reloj | Periodo resuelto con el reloj del sistema al ejecutar; `generatedAt` fijo en `2026-11-24T18:30:00.000Z` |
| Estado | Caja abierta, 11 tickets, 5 ventas simuladas, ranking con 12 productos, 3 categorías, sin productos sin movimiento |
| Viewports | 1440×900, 1280×800, 768×1024, 390×844 |

Reproducibilidad: copiar `evidence/reference-capture.spec.ts` a `frontend/unified/e2e/` y ejecutar `npm.cmd run test:e2e -- da002-baseline-capture.spec.ts` desde `frontend/unified`. El archivo archivado no lo descubre Playwright por estar fuera de `testDir`.

## 3. Baseline medido del estado actual

Capturas en `evidence/baseline/`:

| Archivo | Tamaño de imagen | Lectura |
| --- | --- | --- |
| `inicio-1440x900.png` | 1440×4 940 | Inicio apila resumen, series con tabla de 24 bloques, ranking, sin movimiento, categorías, caja y últimas ventas |
| `inicio-1280x800.png` | 1280×5 139 | Misma pila; aún más alto |
| `inicio-768x1024.png` | **812**×6 818 | **Desbordamiento horizontal de 44 px** (contenido 812 px sobre viewport 768 px) |
| `inicio-390x844.png` | 390×8 773 | Una columna; muy largo |
| `caja-1440x900.png` | 1440×900 | Una sola pantalla; selector segmentado + filtros + seis métricas + tabla |
| `caja-390x844.png` | 390×2 026 | Selector y filtros apilados, sin desbordamiento |

Hallazgos que justifican DA-002:

1. Inicio mide **4 940 px** de alto a 1440 px de ancho y **8 773 px** a 390 px: entre 5,5 y 10,4 pantallas.
2. La tabla de series se muestra **siempre expandida** (24 filas) y precede a otros tres bloques.
3. Existe **overflow horizontal real a 768 px**, que la aceptación de DA-002 exige eliminar en la página.
4. Caja demuestra que el patrón R3 ya funciona en el producto y cabe en una pantalla.

## 4. Principios de diseño para DA-002

Aplicados con `frontend-design`, dentro de la identidad vigente:

- **Una lectura dominante por vista.** En Inicio Resumen manda la evolución de ventas; el resto son paneles de apoyo, no tarjetas clonadas.
- **Estructura como información.** El selector indica dónde está el usuario; no se usa como decoración.
- **Densidad sin ilegibilidad.** Se reduce alto con composición y plegado de detalle exacto, nunca con tipografía diminuta ni recortando cifras.
- **El detalle exacto existe siempre**, plegado bajo «Ver datos» o en el módulo, no eliminado.
- **Movimiento solo al responder a una acción**; sin animaciones de entrada.
- **Color nunca único portador de significado**: leyenda, etiqueta y patrón.

## 5. Composición objetivo

### 5.1 Inicio — vista Resumen (todas las vistas comparten el bloque superior)

```text
┌ Administración ───────────────────────────────────────────────┐
│ Resumen del periodo                            [Actualizar]    │
│ Ventas registradas… Importe bruto…                             │
│ [Periodo: Hoy][7 días][30 días]  Desde [ ] Hasta [ ] [Aplicar]  │
│ Método de pago [Todos ▾]        Últimos 7 días · 22–28 nov     │
│ ┌Ventas────┐┌Tickets───┐┌Promedio──┐┌Unidades──┐               │
│ └──────────┘└──────────┘└──────────┘└──────────┘               │
│ Mezcla por importe: Efectivo $…  Tarjeta $…                     │
│ [ Resumen ][ Ventas ][ Productos ][ Categorías ]               │
│ ┌ Evolución de ventas (2/3) ─────────┐┌ Pagos (1/3) ────────┐  │
│ └────────────────────────────────────┘└─────────────────────┘  │
│ ┌ Más vendidos (1/2) ────────────────┐┌ Categorías (1/2) ───┐  │
│ └────────────────────────────────────┘└─────────────────────┘  │
└───────────────────────────────────────────────────────────────┘
```

- El bloque de resumen **no es sticky**; se desplaza con la página.
- Cuatro gráficas, ninguna tabla operativa. Enlaces al módulo correspondiente en la cabecera de cada panel.

### 5.2 Ventas (módulo)

```text
Ventas — Historial | Analítica
Historial:   tabla paginada (más recientes primero) · filtros · CSV · ticket
Analítica:   [métrica: importe|tickets|unidades] [Hora|Día]
             ┌ Evolución ─────────────────────────────────┐
             └────────────────────────────────────────────┘
             [Ver datos exactos ▸]   CSV
```

### 5.3 Productos

```text
Productos — Catálogo | Ranking | Sin movimiento
Ranking:    [métrica][dirección][top 5/10/20] + barras + tabla plegada
Sin movimiento: conteo, filtros, lista paginada con disponibilidad y alta
```

### 5.4 Categorías

```text
Categorías — Catálogo | Participación
Participación: [unidades|importe] · dona + barras del mismo dataset
               advertencia de clasificación vigente visible
               [Ver datos exactos ▸]
```

### 5.5 Caja (se conserva la estructura vigente)

```text
Caja — Historial de caja | Caja del turno      (entrada: Historial, como hoy)
Historial: filtros, seis métricas, tabla paginada
Turno:     panel existente de apertura/consulta/cierre
```

## 6. Especificación del selector de secciones

Reutiliza el patrón ya visible en `caja-1440x900.png` (R3):

- Contenedor con fondo `--term-bg-secondary`, borde redondeado completo, padding interno pequeño.
- Ítem activo: fondo blanco, texto `--term-text-main`, borde `--term-border-light`, sombra suave.
- Ítem inactivo: texto `--term-text-muted`, sin borde.
- Altura mínima de objetivo táctil 44 px; foco visible con el anillo del tema.
- Implementación como enlaces (`NavLink`) con `aria-current="page"`, no como `tablist`.
- Envolvente horizontal con desplazamiento propio solo si el texto no cabe a 390 px, sin desbordar la página.

## 7. Matriz de estados y variantes

Cada superficie se revisa con estas variantes; las capturas de cierre se toman de las que el plan asigne a DA2-13.

| Variante | Inicio Resumen | Ventas | Productos | Categorías | Caja |
| --- | --- | --- | --- | --- | --- |
| Éxito con datos | R1 conservado + 4 gráficas | Tabla + analítica | Top y bottom | Dona + barras | Historial con sesiones |
| Cero ventas / vacío | Ceros reales, sin dona ni línea inventada | Estado vacío y CSV vacío permitido por contrato | Ranking vacío; sin movimiento con conteo | «Sin base», sin dona | «No hay cajas…» |
| Error parcial | Summary OK + un panel con error y reintento | Analítica caída, historial visible | Ranking caído, sin movimiento visible | Participación caída, catálogo intacto | Turno caído ≠ caja cerrada |
| 401 / 403 / 429 | Mensaje del cliente HTTP; sin datos privados | Igual | Igual | Igual | Igual |
| Etiquetas largas | Nombre de producto/categoría sin truncar silenciosamente | — | Nombre largo completo accesible | Nombre largo completo accesible | — |
| Muchas categorías | Leyenda paginada local + datos completos | — | — | Todas accesibles, sin «Otros» inventado | — |
| Una sola categoría / un solo punto | Dona/segmento único legible | — | — | Sin línea artificial | — |
| Enteros > `MAX_SAFE_INTEGER` | Etiquetas exactas; geometría acotada | Importes exactos | Igual | Igual | Igual |
| Cambio de horario / hora repetida | Etiquetas con offset; intervalos parciales marcados | Igual | — | — | — |

## 8. Fixtures de referencia

| Superficie | Fixture disponible |
| --- | --- |
| Series | `src/test/seriesFixture.ts` (`salesSeriesForUrl`) |
| Ranking | `src/test/rankingFixture.ts` (`twelveMovementItems`, `largeRankingItems`, `over19DigitItems`) |
| Sin movimiento | `src/test/noMovementFixture.ts` (`noMovementForUrl`) |
| Categorías | `src/test/categoryFixture.ts` (`categoryParticipationForUrl`) |
| Summary, ventas, caja | Definidos en el spec de captura archivado |

Ninguna fixture sustituye la conciliación con API real (DA2-14).

## 9. Criterio de densidad

- **Objetivo medible:** a 1440×900, la vista Resumen de Inicio no debe superar **≈1 440 px** de alto total (≈1,6 pantallas), frente a los 4 940 px actuales (≈ −70 %).
- A 1280×800 se admite desplazamiento moderado; a 768×1024 **sin desbordamiento horizontal** (hoy hay 44 px) y a 390×844 una columna sin overflow.
- A 200 % de zoom se prioriza reflow y acceso; no se promete altura máxima.
- No se permite alcanzar la meta recortando datos, ocultando errores, reduciendo tipografía por debajo de la escala vigente ni dejando «Ver datos» inaccesible.

## 10. Diferencias deliberadas respecto a las referencias

1. Paleta clara del producto, no el tema oscuro de R2.
2. Sin «Estado de operación» ni módulos adicionales de R2: no hay contrato para conteos globales de órdenes.
3. En R1 se conservan todos los controles; solo cambia el espaciado y la ubicación del selector debajo del resumen.
4. La actividad horaria se rotula como «tickets por intervalo», no como demanda o afluencia.
5. El detalle exacto de series, rankings y categorías se pliega; no se elimina.
6. «Últimas ventas» no se duplica: el historial paginado ya muestra primero las más recientes.

## 11. Decisiones pendientes de aprobación

1. Aceptar la descripción de R1/R2/R3 de este documento como referencia canónica, al no existir imágenes versionadas.
2. Aceptar la composición de Inicio (bloque resumen + selector + 2 filas de gráficas).
3. Aceptar el objetivo de densidad de la sección 9 y el criterio de overflow.
4. Aceptar el selector de secciones como enlaces segmentados, con Caja abriendo en Historial.
5. Confirmar que la actividad horaria se rotula como tickets por intervalo.

Sin esta aprobación, la referencia queda **propuesta**; no se inicia DA2-01.
