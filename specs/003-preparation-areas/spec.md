# Spec 003 — Áreas de preparación por categoría

**Estado:** APROBADA — Aprobada explícitamente por el responsable el 2026-12-09.

- Fecha: 2026-12-09.
- Método: SDD Spec-First. Esta especificación define únicamente el comportamiento esperado.
  No autoriza plan, tareas ni implementación.
- Fuente de la solicitud: conversación con el responsable del proyecto.
- Base observada: hoy existe una sola cola de preparación con todas las órdenes
  `EN_PREPARACION` y el paso a `LISTO` se aplica a la orden completa. Las categorías
  no determinan áreas ni destinos de preparación.

## Contexto y objetivo

La cafetería necesita separar el trabajo de preparación por estaciones (por ejemplo,
barra, cocina caliente y cocina fría) sin perder una visión única para el personal.
Además, algunos productos se entregan de inmediato desde mostrador y no requieren
preparación.

El objetivo es permitir que el administrador configure áreas de preparación y asigne
cada categoría a **una sola área**. Al confirmarse el pago de un pedido, sus artículos
se distribuyen a las áreas correspondientes. Cada área completa su parte de forma
independiente y la orden se cierra cuando todas las áreas requeridas terminan. Las
categorías sin área no generan preparación y no bloquean la entrega.

## Usuarios y actores

- **ADMINISTRADOR:** consulta, crea, edita, habilita, deshabilita y elimina áreas;
  asigna o retira categorías; puede operar preparación.
- **PREPARACION:** elige un área en el selector y marca las partes de esa cola.
- **CAJERO:** puede elegir un área y completar sus partes de preparación.
- **CLIENTE:** no configura áreas ni opera preparación; su pedido se distribuye según la
  configuración vigente al confirmarse el pago.
- **Sistema:** calcula la distribución de cada pedido nuevo, conserva la distribución
  histórica y determina el estado `LISTO`.

## Alcance de esta iteración

Incluido:

- Apartado administrativo **Configuración → Áreas de Preparación** con listado, alta,
  edición, habilitación, deshabilitación y eliminación.
- Asignación de cada categoría a una sola área.
- Asignación de área desde el formulario de creación y edición de categorías.
- Distribución automática de artículos de pedidos pagados a las áreas configuradas.
- Selector de área de preparación con la cola de la área elegida.
- Cierre independiente por área y cierre total de la orden cuando todas terminan.
- Cierre automático como `LISTO` para pedidos que no requieren preparación.
- Conservación de la distribución original en pedidos ya creados.
- Pruebas de permisos, distribución, cierre por área, cierre automático, concurrencia,
  configuración y regresión.

Excluido:

- Cambiar precios, catálogo, cobro, tickets, cancelación o estados existentes de órdenes
  fuera de lo descrito aquí.
- Inventario, tiempos objetivo, notificaciones, impresión por estación o hardware de cocina.
- Asignar empleados individuales a áreas; el personal autorizado ve todas.
- Multi-cafetería o configuración separada por cliente.
- Recalcular o reasignar pedidos ya creados al modificar áreas o categorías.
- Mostrar la distribución por área en el detalle histórico, ticket o consulta al cliente;
  solo se muestra en la pantalla de preparación.
- Entrega inmediata con ticket o flujo distinto al actual; solo se excluye de preparación.

## Historias de usuario

- HU-1: Como ADMINISTRADOR, quiero administrar áreas de preparación para organizar el
  trabajo por estaciones. (RF: RF-1, RF-2, RF-3, RF-4, RF-5)
- HU-2: Como ADMINISTRADOR, quiero asignar cada categoría a un área para que cada
  artículo llegue a la estación correcta. (RF: RF-6, RF-7)
- HU-3: Como ADMINISTRADOR, quiero asignar el área desde la categoría para mantener la
  configuración desde ambos lados. (RF: RF-8)
- HU-4: Como usuario de preparación, quiero elegir un área y completar sus partes para
  concentrarme en una estación a la vez. (RF: RF-10, RF-11, RF-12)
- HU-5: Como CLIENTE, quiero que los productos de entrega inmediata no esperen una
  preparación inexistente para recibir mi pedido. (RF: RF-13, RF-14)

## Reglas de negocio

- RN-1: Solo ADMINISTRADOR configura áreas y asignaciones de categorías.
- RN-2: PREPARACION, CAJERO y ADMINISTRADOR pueden operar el selector de área y completar
  partes de preparación.
- RN-3: El sistema dispone de un área **Principal** desde la configuración inicial.
  Inicialmente tiene asignadas todas las categorías existentes. Su nombre, categorías y
  estado pueden editarse.
- RN-4: Las categorías creadas después de la configuración inicial nacen sin área
  asignada y se consideran de entrega inmediata hasta que el administrador las asigne.
- RN-5: Cada categoría pertenece como máximo a un área. Una misma categoría no puede
  estar asignada a dos áreas distintas.
- RN-6: Una categoría sin área no genera preparación.
- RN-7: Si un pedido pagado contiene al menos un artículo con área, solo esos artículos
  generan partes de preparación; los artículos sin área no bloquean el cierre.
- RN-8: La orden permanece `EN_PREPARACION` hasta que todas las áreas requeridas por
  ese pedido hayan completado su parte.
- RN-9: Si un pedido pagado no contiene ningún artículo con área, pasa automáticamente
  a `LISTO` al confirmarse el pago, con fecha de finalización.
- RN-10: Los cambios de configuración de áreas o categorías aplican solo a pedidos
  nuevos. La distribución de un pedido ya creado no se recalcula.
- RN-11: Una categoría no puede generar dos partes en la misma área.
- RN-12: Una categoría sin artículos en un pedido no genera una parte vacía para esa área.
- RN-13: Deshabilitar un área deshabilita automáticamente todas las categorías asignadas
  a ella. Habilitar el área vuelve a habilitar únicamente las categorías que fueron
  deshabilitadas automáticamente con el área; las deshabilitadas manualmente antes
  permanecen deshabilitadas.
- RN-14: Un área deshabilitada no recibe partes de pedidos nuevos.
- RN-15: Siempre debe existir al menos un área habilitada. No se puede deshabilitar ni
  eliminar la última área habilitada.
- RN-16: Eliminar un área es permanente y solo se permite cuando no tiene categorías
  asignadas.
- RN-17: El cierre de la parte de un área es idempotente: una segunda confirmación no
  duplica el cierre ni altera la hora original.
- RN-18: Cada cierre de área y cada cierre total registra al actor y la fecha.
- RN-19: La distribución por área se consulta únicamente en la pantalla de preparación;
  no se añade al detalle histórico, ticket ni consulta del cliente.
- RN-20: El cierre de la parte de un área es definitivo y no puede revertirse.
- RN-21: Un área con partes pendientes no puede deshabilitarse.

## Requisitos funcionales (EARS)

- RF-1: CUANDO el ADMINISTRADOR abra Configuración, el sistema mostrará el apartado
  **Áreas de Preparación** con todas las áreas existentes y su estado.
- RF-2: CUANDO el ADMINISTRADOR cree un área con un nombre válido y categorías opcionales,
  el sistema la guardará habilitada, asignará esas categorías y la mostrará en el listado.
- RF-3: CUANDO el ADMINISTRADOR edite el nombre o las categorías de un área, el sistema
  guardará los cambios para pedidos nuevos y conservará las partes ya creadas.
- RF-4: CUANDO el ADMINISTRADOR deshabilite un área habilitada, exista otra habilitada y
  el área no tenga partes pendientes, el sistema la deshabilitará y deshabilitará
  automáticamente sus categorías asignadas.
- RF-5: CUANDO el ADMINISTRADOR habilite un área deshabilitada, el sistema la habilitará y
  habilitará únicamente las categorías que fueron deshabilitadas automáticamente con el
  área; las deshabilitadas manualmente antes seguirán deshabilitadas.
- RF-6: CUANDO el ADMINISTRADOR elimine un área sin categorías y sin partes pendientes,
  el sistema la eliminará permanentemente si queda al menos otra área habilitada.
- RF-7: CUANDO el ADMINISTRADOR asigne un área a una categoría, el sistema guardará la
  asignación única y la reflejará al crear los próximos pedidos.
- RF-8: CUANDO el ADMINISTRADOR retire el área de una categoría, el sistema la tratará
  como entrega inmediata para pedidos nuevos.
- RF-9: CUANDO el ADMINISTRADOR cree o edite una categoría, el sistema permitirá asignar
  o retirar una sola área desde el mismo formulario.
- RF-10: CUANDO se confirme el pago de un pedido, el sistema calculará sus partes de
  preparación según el área asignada a la categoría de cada artículo.
- RF-11: CUANDO el pedido pagado genere al menos una parte, el sistema la mostrará en la
  cola del área seleccionada en preparación.
- RF-12: CUANDO un usuario autorizado de preparación complete la parte de un área, el
  sistema registrará el cierre de esa parte y actualizará la vista.
- RF-13: CUANDO todas las partes de un pedido estén completas, el sistema marcará la
  orden como `LISTO` y registrará la fecha y el actor del cierre total.
- RF-14: SI un pedido pagado no genera ninguna parte, ENTONCES el sistema lo marcará
  automáticamente como `LISTO` al confirmar el pago.
- RF-15: MIENTRAS existan partes pendientes, la orden permanecerá en `EN_PREPARACION`.
- RF-16: CUANDO se modifiquen áreas o categorías, el sistema no alterará la distribución
  de pedidos ya creados.
- RF-17: SI un área no tiene categorías asignadas, ENTONCES no aparecerá con pendientes
  nuevos, aunque seguirá visible en la administración.
- RF-18: SI el nombre de un área está vacío o duplica el de otra área, ENTONCES el
  sistema rechazará el alta o la edición con un mensaje comprensible.
- RF-19: SI se intenta deshabilitar o eliminar la última área habilitada, ENTONCES el
  sistema rechazará la operación sin cambiar el estado.
- RF-20: SI se intenta eliminar un área con categorías asignadas o partes pendientes,
  ENTONCES el sistema rechazará la operación sin borrar datos.
- RF-21: SI una categoría ya tiene área, ENTONCES el sistema rechazará asignarle otra
  área sin retirar primero la existente.
- RF-22: CUANDO se complete una parte ya cerrada, el sistema mantendrá el cierre original
  sin duplicarlo.
- RF-23: CUANDO un usuario sin permiso intente configurar áreas o completar preparación,
  el sistema rechazará la operación sin modificar datos.
- RF-24: SI un área tiene partes pendientes, ENTONCES el sistema rechazará su
  deshabilitación sin cambiar el estado del área ni de sus categorías.
- RF-25: CUANDO un usuario autorizado complete la parte de un área, el sistema impedirá
  revertir ese cierre posteriormente.

## Requisitos no funcionales

- RNF-1: La vista de preparación debe reflejar solo el estado confirmado por el servidor;
  una respuesta incierta no puede mostrar una parte como cerrada. Verificación: prueba de
  error y reintento sin duplicar cierres.
- RNF-2: El cierre de partes debe resistir solicitudes duplicadas o concurrentes sin
  duplicar registros ni marcar la orden dos veces. Verificación: prueba de concurrencia.
- RNF-3: La configuración de áreas y asignaciones no debe exponer datos personales de
  clientes. Verificación: revisión de respuestas administrativas.
- RNF-4: El selector y la cola del área deben ser operables con teclado y anunciar los
  cambios de estado a tecnologías de asistencia. Verificación: prueba de accesibilidad.
- RNF-5: Los cambios de configuración deben ser auditables con actor y fecha.
  Verificación: consulta/revisión de la evidencia de auditoría disponible.

## Casos límite y manejo de errores

- CL-1: Intento de deshabilitar un área con partes pendientes; se rechaza y las partes
  siguen operables hasta completarse.
- CL-2: Categoría reasignada mientras un pedido está en preparación; el pedido conserva
  la distribución calculada al pagarse.
- CL-3: Categoría sin área; no genera parte y no bloquea el cierre.
- CL-4: Pedido con todos sus artículos de entrega inmediata; pasa automáticamente a
  `LISTO` y no aparece en preparación.
- CL-5: Pedido mixto con artículos inmediatos y con área; solo aparecen los que requieren
  preparación y los inmediatos no bloquean el cierre.
- CL-6: Área sin categorías; no recibe pendientes nuevos.
- CL-7: Nombre de área vacío, solo espacios o duplicado; se rechaza con mensaje.
- CL-8: Doble clic al completar una parte; se conserva un solo cierre.
- CL-9: Intento de configuración por un rol no autorizado; se rechaza sin cambios.
- CL-10: Error de red al completar una parte; el usuario debe poder consultar el estado
  antes de reintentar, sin asumir que quedó cerrada.
- CL-11: Intento de deshabilitar el área habilitada única; se rechaza.
- CL-12: Intento de eliminar un área con categorías o partes pendientes; se rechaza.
- CL-13: Intento de asignar una segunda área a una categoría; se rechaza y se conserva la
  asignación original.
- CL-14: Intento de revertir el cierre de una parte; se rechaza y se conserva el cierre
  original.
- CL-15: Área rehabilitada cuyas categorías habían sido deshabilitadas manualmente antes;
  esas categorías permanecen deshabilitadas.

## Fuera de alcance

- Asignación de empleados a áreas o restricción de visibilidad por empleado.
- Inventario, descuentos, promociones, propinas, facturación o devoluciones.
- Notificaciones push, pantallas físicas, impresoras por estación o integración con KDS.
- Cambios al cobro CASH/Stripe, tickets, QR, cancelación o expiración.
- Recalcular pedidos históricos o reescribir su distribución.
- Mostrar áreas en detalle histórico, ticket o consulta del cliente.
- Nuevas integraciones externas, roles o multi-tenancy.

## Criterios de aceptación y finalización

- [ ] Cada RF tiene al menos un escenario verificable.
- [ ] El flujo principal de configuración y distribución cumple sus RF.
- [ ] Los casos de entrega inmediata, asignación única, deshabilitación, cierre por área
      y cierre automático cumplen sus RF.
- [ ] Los errores y casos límite definidos cumplen sus RF.
- [ ] Los pedidos existentes conservan su distribución al cambiar la configuración.
- [ ] No existen contradicciones críticas ni dudas bloqueantes sin resolver.
- [ ] Se satisfacen los RNF aplicables mediante evidencia verificable.

## Dudas abiertas

No hay dudas pendientes. Las decisiones de negocio necesarias fueron resueltas en el
registro inferior.

## Registro de decisiones

- 2026-12-09: Vista unificada con todas las áreas; PREPARACION, CAJERO y ADMINISTRADOR
  pueden operar cualquiera. (Preguntas 1 y aclaración posterior)
- 2026-12-09: La orden pasa a LISTO solo cuando todas las áreas involucradas terminan.
  (Pregunta 2; la regla de categorías repetidas fue sustituida después)
- 2026-12-09: Una categoría sin área no genera preparación; representa entrega inmediata.
  (Pregunta 3)
- 2026-12-09: Configuración inicial con Área Principal y todas las categorías asignadas.
  (Pregunta 4)
- 2026-12-09: Categorías nuevas nacen sin área; el formulario de categoría permite
  asignar el área al crear o editar. (Pregunta 5)
- 2026-12-09: Pedido sin artículos con área se marca LISTO automáticamente al pago.
  (Pregunta 6)
- 2026-12-09: Cada categoría pertenece como máximo a un área; se elimina la regla anterior
  de categorías repetidas. (Aclaración posterior)
- 2026-12-09: Deshabilitar un área deshabilita sus categorías; habilitarla las habilita
  automáticamente. (Aclaración posterior)
- 2026-12-09: No se puede eliminar un área con categorías asignadas; la eliminación es
  permanente. (Aclaración posterior)
- 2026-12-09: Siempre debe quedar al menos un área habilitada. (Aclaración posterior)
- 2026-12-09: La distribución por área solo se muestra en la pantalla de preparación.
  (Aclaración posterior)
- 2026-12-09: El cierre de la parte de un área es definitivo y no se puede revertir.
  (Aclaración posterior)
- 2026-12-09: No se puede deshabilitar un área con partes pendientes; debe completarse
  primero. (Aclaración posterior)
- 2026-12-09: Al rehabilitar un área, solo se habilitan las categorías deshabilitadas
  automáticamente con ella; las deshabilitadas manualmente permanecen así.
  (Aclaración posterior)
- 2026-12-09: Se sustituye la vista simultánea de todas las áreas por un selector: se
  muestra una cola de preparación a la vez. Las categorías se asignan también desde el
  alta/edición del área; moverlas las retira de su área anterior. (Ajuste posterior
  solicitado por el responsable)
