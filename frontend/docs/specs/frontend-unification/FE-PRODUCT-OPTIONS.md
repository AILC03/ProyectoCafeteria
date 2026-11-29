# FE-PRODUCT-OPTIONS — única tarea autorizada

## Spec
Autorización: reiteración del usuario tras propuesta, transmitida por el coordinador; D-38. ADMINISTRADOR en `/terminal/administracion/catalogo`, navegador/Electron sin cambios de permisos. Reemplazar JSON por controles comunes como el selector/alta de categoría existente. Incluir selección de grupos, alta de grupos/valores, límites y recargos en edición y registro. Sin backend, dependencias, almacenamiento, analytics ni cambios de cookies/CSRF.

## Plan
Ampliación explícita del responsable durante la tarea (D-39): el botón Opciones abre modal accesible en lugar del editor inline. Reutilizar PosDialog sin modificarlo: guardia de cierre actualizada para sus callbacks, cierre bloqueado durante escrituras, confirmación de cambios pendientes, foco atrapado/restaurado, scroll de fondo bloqueado y estilos propios del portal. El formulario de registro permanece normal. Añadir pruebas de apertura/cierre/Escape/foco, borrador e incertidumbre. Evidencia visual pendiente también para esta adaptación autorizada.

Extraer campos compartidos de opciones; cargar todas las páginas administrativas con cancelación. Mantener IDs y overrides aunque falten referencias, mostrando advertencias y permitiendo retirada explícita. Bloquear guardado si no concluye carga o resultado incierto. Crear producto y después configuración; tras alta confirmada nunca repetir POST producto por fallo de opciones. Reutilizar estilos existentes, sin nueva paleta/tipografía. Reversión: revertir únicamente esta tarea.

## Task y aceptación
Una tarea FE-PRODUCT-OPTIONS, aprobada para ejecución por el encargo. Archivos: AdminPage, campos compartidos, helper de referencias y tests. Sin JSON visible; selector/alta de grupos; valores y límites con etiquetas; recargos en pesos; preservar configuración existente; referencias paginadas completas; error de carga bloquea guardado; éxito parcial no duplica producto. Validar typecheck, lint, componentes y build. Revisor/verificador independientes: coordinador los asigna; sin commit.

Referencia visual aprobada: patrón actual `admin-form`/`admin-quick-create` de categoría (solicitud «como categoría»), estado inicial Git limpio. Comparativas antes/después y aceptación humana pendientes en el registro de evidencia visual; no se declara fidelidad final ni se actualizan baselines.

## Verificación de implementación
- `npm run test:components`: 35 archivos, 323 pruebas aprobadas tras ajustes de revisión y ampliación modal D-39.
- `npm run test:unit`: 36 archivos, 589 pruebas aprobadas.
- `npm run typecheck`, `npm run lint`, `npm run build`: aprobados; build advierte chunks >500 kB, sin cambiar configuración.
- `git diff --check`: aprobado (advertencias de normalización LF/CRLF).
- [Evidencia visual pendiente](../frontend-visual-migration/FE-PRODUCT-OPTIONS-EVIDENCE.md). Falta revisión/verificación independiente; no se hace commit.

## Ajustes mínimos tras revisión técnica
Sin bloqueantes reportados por el coordinador; aplicados los ajustes solicitados: acciones inline y Cancelar secundario como categoría, texto «Creando…» y ancho completo del bloque; reconsulta explícita ante fallo de carga de configuración (sin guardado hasta lectura válida); mínimo limitado a valores seleccionados disponibles del grupo, con mensaje y bloqueo local sin descartar referencias. Añadidas pruebas de mínimo con valores agotados/retirados/ausentes, reconsulta tras GET fallido y PUT incierto durante registro con reconciliación GET antes de cualquier nuevo PUT, sin repetir POST producto.

Verificación posterior: pruebas específicas 22/22, suite componentes 316/316; typecheck, lint, build y diff-check correctos. Suite unitaria 589/589 ejecutada en la entrega inicial (no se repitió tras estos cambios de componentes). Permanece el aviso de chunks >500 kB y la evidencia visual pendiente; sin commits ni aceptación visual atribuida al responsable.

## Entrega de ampliación modal D-39
ConfigurationEditor usa PosDialog en portal, sin cambiar el componente compartido. El botón Opciones es la entrada al modal; ni el registro ni su éxito parcial lo abren automáticamente. Se mantiene el borrador de configuración y su incertidumbre en memoria al cerrar/reabrir; los campos inline pendientes requieren confirmación de cierre, incluso después de guardar configuración. Escape/backdrop/Cerrar quedan protegidos durante PUT y escrituras inline mediante callback/guardia actualizada. Foco inicial explícito, trap y restauración; scroll de fondo bloqueado y contenido interno desplazable con estilos independientes de `.terminal-layout`.

Última ejecución: `npm run test:components` 323/323 (35 archivos), incluidos apertura como portal/no inline, Escape/Cerrar/backdrop y foco, borrador, bloqueo durante PUT/alta inline, incertidumbre tras reapertura y reconciliación sin reintento automático. `npm run typecheck`, `npm run lint`, `npm run build` y `git diff --check` correctos; build conserva aviso de chunk >500 kB y Git advierte LF/CRLF. Referencia visual/evidencia final sigue pendiente, sin aceptación humana inventada ni commits.
