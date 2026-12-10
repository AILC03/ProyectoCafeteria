# Spec 004 — Personalización de colores de Cliente y Terminal

**Estado:** APROBADA — Aprobada explícitamente por el responsable el 2026-12-10.

- Fecha: 2026-12-10.
- Aprobación: el responsable confirmó contraste WCAG AA, restauración de colores
  originales y aplicación inmediata a sesiones abiertas.
- Método: SDD Spec-First. Esta especificación define únicamente el comportamiento esperado.
  No autoriza plan, tareas ni implementación.
- Fuente de la solicitud: conversación con el responsable del proyecto.
- Base observada: hoy los colores se definen en tokens globales de la aplicación
  (`frontend/unified/src/styles/tokens.css` y `terminal/tokens.css`). La identidad
  aprobada en SPEC-FE-REDESIGN-001 fija una paleta única y excluye personalización
  dinámica. El horario de sucursal ya se configura en Terminal → Configuración →
  Horario y pedidos, con una franja por día.

## Contexto y objetivo

El administrador del establecimiento necesita adaptar la identidad visual del menú de
clientes y de la terminal a su marca sin perder legibilidad, coherencia ni los estados
de la interfaz. Hoy cualquier cambio de color exige modificar el código y afecta por
igual a todas las superficies.

El objetivo es permitir que el ADMINISTRADOR configure, desde la terminal, un color de
marca y un color de acento independientes para la aplicación de clientes y para la
terminal. La configuración es global para el establecimiento, se conserva entre
sesiones y dispositivos, y no altera fondos, textos ni colores de estado protegidos.

## Usuarios y actores

- **ADMINISTRADOR:** consulta, previsualiza y guarda los colores globales de ambas
  aplicaciones. Es el único rol que puede modificarlos.
- **CLIENTE:** utiliza la aplicación de clientes con los colores configurados; no puede
  modificarlos.
- **CAJERO, PREPARACION y demás personal:** utilizan la terminal con los colores
  configurados; no pueden modificarlos.
- **Sistema:** conserva la configuración, valida contraste y aplica cada par de colores
  a la aplicación correspondiente.

## Alcance de esta iteración

Incluido:

- Apartado administrativo de apariencia dentro de Configuración.
- Edición de dos pares de colores: **marca** y **acento** para Cliente, y **marca** y
  **acento** para Terminal.
- Selector visual y campo HEX para cada color, con vista previa.
- Validación de formato y contraste antes de guardar.
- Persistencia global y aplicación inmediata a sesiones abiertas en todos los
  dispositivos.
- Acción para restaurar los colores originales de una aplicación.
- Conservación de fondos, superficies, textos y colores de estado actuales.
- Pruebas de permisos, validación, persistencia, aplicación por aplicación y regresión
  visual/accesibilidad.

Excluido:

- Preferencias individuales de color por cliente, empleado o dispositivo.
- Cambiar tipografía, logo, iconografía, radios, espaciados o composición.
- Permitir modificar fondos, superficies, color de texto o colores de éxito,
  advertencia y error.
- Modificar el horario, los feriados, la pausa de pedidos o la operación de sucursal;
  el horario existente se conserva tal como está.
- Múltiples sucursales o una paleta distinta por sucursal.
- Programar cambios de color por fecha u hora.
- Historial visual completo o previsualización en vivo para otros usuarios.

## Historias de usuario

- HU-1: Como ADMINISTRADOR, quiero elegir los colores de marca y acento de la
  aplicación de clientes para alinearla con la identidad de mi negocio. (RF-1, RF-2,
  RF-5, RF-6)
- HU-2: Como ADMINISTRADOR, quiero configurar por separado los colores de la terminal
  para mantener su densidad operativa y su identidad. (RF-1, RF-2, RF-5, RF-6)
- HU-3: Como ADMINISTRADOR, quiero una vista previa y una validación de contraste para
  evitar combinaciones ilegibles. (RF-3, RF-4)
- HU-4: Como CLIENTE, quiero que el menú conserve la identidad del establecimiento sin
  perder legibilidad. (RF-7, RF-9)
- HU-5: Como personal, quiero que la terminal conserve sus estados y jerarquía visual
  aunque cambie la marca. (RF-7, RF-9)

## Reglas de negocio

- RN-1: Solo el rol ADMINISTRADOR puede consultar, previsualizar o modificar la
  configuración de colores.
- RN-2: La configuración es global para el establecimiento. No existe una preferencia
  personal por cliente, empleado o dispositivo.
- RN-3: Cliente y Terminal tienen pares de marca y acento independientes.
- RN-4: La ausencia de configuración equivale a los colores actuales aprobados en
  SPEC-FE-REDESIGN-001.
- RN-5: Los fondos, superficies, textos y colores de estado de éxito, advertencia y
  error no son configurables.
- RN-6: El color de marca identifica la cabecera, las superficies de marca y la acción
  principal de cada aplicación.
- RN-7: El color de acento identifica foco, selección y énfasis de interacción.
- RN-8: Un guardado válido reemplaza el par anterior de esa aplicación; un guardado
  inválido no modifica la configuración activa.
- RN-9: La configuración guardada debe conservarse entre sesiones y dispositivos y
  aplicarse de inmediato a las sesiones abiertas, sin exigir recarga ni un nuevo inicio
  de sesión.
- RN-10: La personalización no puede degradar la legibilidad ni ocultar estados,
  mensajes de error, foco o controles de seguridad.
- RN-11: Los cambios de color no alteran pedidos, pagos, caja, preparación ni datos
  históricos.
- RN-12: Restaurar los colores originales de una aplicación restablece únicamente el
  par de esa aplicación a los colores aprobados; el par de la otra aplicación se
  conserva.

## Requisitos funcionales (EARS)

- RF-1: CUANDO el ADMINISTRADOR abra el apartado de apariencia, EL SISTEMA mostrará los
  colores vigentes de Cliente y Terminal y una vista previa de cada aplicación.
- RF-2: CUANDO el ADMINISTRADOR cambie un color mediante el selector visual o el campo
  HEX, EL SISTEMA actualizará la vista previa antes de guardar.
- RF-3: SI un valor HEX no tiene un formato válido, ENTONCES EL SISTEMA impedirá
  guardarlo e indicará el formato esperado.
- RF-4: SI la combinación de marca y acento no cumple el contraste mínimo acordado en
  sus usos reales, ENTONCES EL SISTEMA impedirá guardarla, explicará el problema y
  conservará la configuración activa.
- RF-5: CUANDO el ADMINISTRADOR guarde colores válidos, EL SISTEMA conservará la nueva
  configuración y la aplicará globalmente a la aplicación correspondiente.
- RF-6: EL SISTEMA aplicará al menú de clientes únicamente el par de Cliente y a la
  terminal únicamente el par de Terminal.
- RF-7: CUANDO un CLIENTE o un miembro del personal cargue su aplicación, EL SISTEMA
  usará la configuración global vigente sin ofrecer controles para modificarla.
- RF-8: MIENTRAS no exista una configuración guardada, EL SISTEMA usará los colores
  actuales aprobados.
- RF-9: EL SISTEMA conservará sin cambios los fondos, superficies, textos y colores de
  éxito, advertencia y error.
- RF-10: SI el guardado falla por red o por error del servidor, ENTONCES EL SISTEMA
  mantendrá la configuración anterior y mostrará un error comprensible.
- RF-11: CUANDO el ADMINISTRADOR recargue la página o use otro dispositivo, EL SISTEMA
  mostrará la última configuración guardada.
- RF-12: EL SISTEMA no permitirá que roles distintos de ADMINISTRADOR modifiquen la
  configuración aunque intenten acceder directamente a la operación.
- RF-13: CUANDO el ADMINISTRADOR solicite restaurar los colores originales de una
  aplicación, EL SISTEMA restablecerá el par de esa aplicación a los colores aprobados
  y conservará el par de la otra.
- RF-14: CUANDO se guarde o restaure una configuración válida, EL SISTEMA aplicará los
  colores a las sesiones abiertas de Cliente y Terminal sin exigir recarga ni nuevo
  inicio de sesión.

## Requisitos no funcionales

- RNF-1: Contraste mínimo WCAG AA sobre los usos reales: 4.5:1 para texto normal y
  3:1 para texto grande y componentes no textuales. La marca debe sostener texto
  blanco y funcionar como texto; el acento decorativo debe alcanzar 3:1 y el sistema
  deriva automáticamente un acento más oscuro para botones con texto blanco y foco.
  Verificación automatizada sobre las combinaciones guardadas.
- RNF-2: La vista previa debe reflejar los colores seleccionados sin recargar la
  página.
- RNF-3: Un guardado válido debe persistir y recuperarse tras recargar y en otro
  dispositivo con la misma cuenta, y reflejarse en sesiones abiertas sin recarga.
- RNF-4: Los controles de color deben ser accesibles por teclado, tener etiqueta
  explícita y no depender solo del color para comunicar un error.
- RNF-5: Los valores deben validarse y aplicarse como colores, sin permitir inyección
  de CSS ni valores arbitrarios.
- RNF-6: La aplicación de los colores no debe introducir desbordes, cambios de layout
  ni pérdida de estados visibles en 390 px, 1280 px y 200 % de zoom.
- RNF-7: La restauración de colores debe reflejarse en sesiones abiertas sin recarga y
  conservar los colores originales aprobados.

## Casos límite y manejo de errores

- CL-1: HEX en mayúsculas o minúsculas: se normaliza y se conserva el valor visual.
- CL-2: HEX con formato abreviado, nombre de color o valor vacío: se rechaza con un
  mensaje que indique el formato esperado.
- CL-3: Marca y acento iguales o con contraste insuficiente: no se guarda; se conserva
  la configuración anterior.
- CL-4: Sin configuración inicial: se muestran los colores actuales y se permite
  guardar una nueva.
- CL-5: Fallo de red al guardar: no se aplica un cambio parcial; se informa y se
  permite reintentar.
- CL-6: Dos administradores guardan a la vez: la última escritura válida confirmada es
  la vigente; no se muestran cambios no confirmados como aplicados.
- CL-7: Sesión vencida o rol insuficiente: no se guarda; se informa que la sesión debe
  renovarse.
- CL-8: Restauración: el par restaurado vuelve a los colores aprobados y la otra
  aplicación conserva su configuración vigente.
- CL-9: Sesión abierta durante un guardado: recibe la nueva configuración sin recargar
  y sin perder el estado de la pantalla.

## Criterios de aceptación y finalización

- [ ] Cada RF tiene al menos un escenario verificable.
- [ ] El flujo principal de configuración y guardado cumple sus RF.
- [ ] Los errores de formato, contraste, red y permisos cumplen sus RF.
- [ ] Cliente y Terminal aplican exclusivamente su propio par de colores.
- [ ] La configuración persiste tras recargar y en otro dispositivo.
- [ ] Las sesiones abiertas reciben los cambios sin recarga.
- [ ] Restaurar una aplicación conserva los colores de la otra.
- [ ] Fondos, textos y estados permanecen sin cambios.
- [ ] Se satisfacen los RNF mediante evidencia de accesibilidad y responsive.
- [ ] No existen contradicciones críticas ni dudas bloqueantes sin resolver.

## Dudas abiertas

No hay dudas bloqueantes. Las tres decisiones pendientes fueron resueltas por el
responsable el 2026-12-10: WCAG AA, restauración de colores originales y aplicación
inmediata a sesiones abiertas.

## Registro de decisiones

- 2026-12-10: El responsable eligió que el ADMINISTRADOR del local defina una
  configuración global, con pares de marca y acento independientes para Cliente y
  Terminal. Se aplica a todos los dispositivos.
- 2026-12-10: El responsable eligió colores personalizados con selector visual y HEX,
  limitados a marca y acento; fondos, texto y estados permanecen protegidos.
- 2026-12-10: El horario de sucursal queda fuera de esta spec: ya existe una única
  franja por día en Configuración → Horario y pedidos.
- 2026-12-10: Se confirma WCAG AA como umbral obligatorio (4.5:1 texto normal, 3:1
  texto grande y componentes no textuales).
- 2026-12-10: Se incluye restaurar los colores originales por aplicación.
- 2026-12-10: Los cambios deben aplicarse de inmediato a las sesiones abiertas, sin
  recarga ni nuevo inicio de sesión.
- 2026-12-10: Spec aprobada explícitamente por el responsable.
