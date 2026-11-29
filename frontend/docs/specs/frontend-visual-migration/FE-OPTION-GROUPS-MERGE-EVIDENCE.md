# FE-OPTION-GROUPS-MERGE — evidencia visual pendiente

Decisión D-40; tarea/spec/plan: [FE-OPTION-GROUPS-MERGE](../frontend-unification/FE-OPTION-GROUPS-MERGE.md). Superficie derivada de HYB-16 (shell administrativo), sin original directo aprobado.

Estado: pendiente de capturas comparables y aceptación visual. Se generaron capturas locales no aprobadas desde la spec visual HYB-16 en 1024×768 y 1280×800 (acordeón abierto con un grupo y un valor) y una revisión visual independiente las consideró insuficientes por no cubrir el resto de estados. Tras esa revisión se corrigieron el estilo del botón de actualización, la concordancia de textos, la cercanía de pills al nombre y el orden de acciones de los modales; falta recapturar. No se declara fidelidad visual.

Pendiente de verificador independiente, con fixtures sintéticos y viewport de escritorio/móvil comparable:

- Antes/después de `/terminal/administracion/grupos`: buscador, estado vacío, lista y grupos con/sin valores.
- Acordeón cerrado/abierto con foco visible y `aria-expanded`/`aria-controls`.
- Modal de alta de grupo: campos, selector de producto, carga/error de productos, asociación y aviso de resultado parcial.
- Modal de edición: límites actuales del producto, actualización de min/max de un grupo ya asociado y validaciones locales. Incluir carga/error bloqueante y límites distintos para dos productos.
- Alta de grupo con objetivo min/max y su aplicación progresiva al añadir valores, incluido un valor No disponible.
- Revisión visual de encabezado/CTA, barra única de búsqueda, acordeones con pills, estado vacío y modales por secciones en 360/768/1280.
- Modal de alta/edición de valor: recargo global en pesos, disponibilidad y error de validación.
- Asociación desde edición, alta de valor con asociación persistente a todos los productos que usan el grupo y selector de Opciones de producto con el grupo ya asociado precargado y marcado.
- Bloqueo de cierre durante escritura, incertidumbre de asociación y recuperación tras verificar listas y `getConfiguration`; incluir el caso de lectura de configuración fallida que conserva el bloqueo.
- Redirección de `/terminal/administracion/valores` a grupos y ausencia del enlace separado en el menú.
- Baja de valor: desaparece de las opciones del producto y botones de baja en rojo.
- Productos: botón «Añadir producto» y edición en modal, sin formulario al pie; estados de error, guardado y cierre bloqueado.
- Axe (incluido contraste), teclado/Escape, responsive y Electron según alcance.

No se actualizaron capturas esperadas, baselines ni se alteraron permisos o aplicaciones originales. La aceptación humana y la revisión visual permanecen pendientes.
