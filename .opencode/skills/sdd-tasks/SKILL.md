---
name: sdd-tasks
description: Desglosa una spec y un plan técnico SDD aprobados en tareas pequeñas, ordenadas por dependencias, trazables y verificables. No ejecuta ni implementa tareas.
---
# SDD — Desglose de tareas

## Objetivo
Convertir el plan aprobado en una secuencia ejecutable por un agente o desarrollador, sin introducir requisitos ni decisiones técnicas nuevas.

## Reglas obligatorias
- Leer AGENTS.md, docs/constitution.md si existe, spec.md y plan.md de la misma funcionalidad. Si hay varias, preguntar cuál usar.
- Exigir spec APROBADA y plan APROBADO, sin dudas bloqueantes y coherentes entre sí. Si faltan aprobaciones o el plan está desactualizado, detenerse y remitir a spec-first o sdd-plan según corresponda.
- No escribir código, tests, migraciones, instalar dependencias ni ejecutar tareas. Solo generar o actualizar tasks.md cuando se solicite.
- No modificar la spec ni el plan. No inventar rutas existentes ni decisiones técnicas. Consultar el repositorio en modo lectura si es necesario.
- No marcar tareas como completadas sin evidencia real y autorización de actualización; las tareas nuevas empiezan pendientes.

## Proceso
1. Identificar RF/RNF, criterios de finalización, decisiones técnicas, componentes, escenarios de prueba y dependencias del plan. Registrar rutas y revisiones de los documentos de origen (hash si es viable).
2. Dividir en tareas atómicas con un resultado concreto. Objetivo aproximado de 20–30 minutos por tarea, no una garantía. Si excede ese tamaño, dividirla en resultados verificables; si no es razonable, justificar la excepción.
3. Ordenar por dependencias explícitas sin ciclos. Incluir preparación necesaria, cambios de datos, lógica, interfaces, integración y validación solo si están previstos en el plan. Identificar tareas paralelizables únicamente cuando no compartan dependencias pendientes ni cambios incompatibles.
4. Numerar T1, T2, etc. Cada tarea debe tener título, objetivo, RF/RNF o justificación de soporte, referencia al plan, dependencias, archivos o componentes afectados (distinguir propuestos), estimación, pasos concretos y línea «Hecho cuando:» verificable.
5. Aplicar tests primero: en cada cambio de comportamiento definir prueba que inicialmente falle por el motivo esperado, implementación mínima y ejecución de pruebas. Si una tarea de pruebas se separa, enlazarla explícitamente a su implementación; no exigir una suite verde en la etapa RED deliberada. Para documentación o configuración sin lógica, definir verificación apropiada.
6. Incluir escenarios negativos, límites y requisitos no funcionales relevantes. Incorporar una tarea final de validación RF por RF y RNF por RNF, ejecución de la suite y comprobación de criterios de finalización, sin ejecutarla ahora.
7. Revisar matriz de cobertura: todos los RF/RNF deben tener tareas y evidencia prevista. Comprobar que ninguna tarea contradiga la spec, que todas las dependencias existan y que el orden sea ejecutable. No duplicar trabajo ni ampliar alcance.
8. Crear tasks.md en la carpeta de la spec usando tasks-template.md junto a esta skill. Todas las tareas nuevas con [ ]. Estado BORRADOR — Pendiente de aprobación.
9. Presentar ruta, cantidad de tareas, estimación aproximada, dependencias críticas, cobertura y bloqueos. Solicitar aprobación explícita.
10. Tras aprobación explícita y resolución de bloqueos, marcar el documento APROBADO sin marcar tareas realizadas. Detenerse. La implementación requiere una solicitud independiente.

## Revisión y cambios
Si se pide solo revisión, listar hallazgos sin editar. Si cambia spec o plan, detectar tareas afectadas y proponer diff; conservar IDs y evidencia de tareas completadas. No borrar historial ni dar por válidos resultados previos sin revisar su impacto. Solicitar nueva aprobación si el desglose cambia materialmente. Si hay decisiones técnicas faltantes, remitir a sdd-plan.

## Salida
Ruta, estado, número de tareas, estimación orientativa, cobertura, dependencias y dudas. Si no hay permiso de escritura, entregar el Markdown y declarar que no se creó el archivo.

Referencia: https://github.com/mouredev/hello-sdd (samples/prompts.md y habits-cli/README.md).
