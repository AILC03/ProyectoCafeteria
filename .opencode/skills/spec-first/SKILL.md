---
name: spec-first
description: Convierte solicitudes, ideas o cambios funcionales en especificaciones SDD Spec-First verificables. Analiza el proyecto, entrevista al usuario, redacta requisitos EARS, revisa ambigüedades y solicita aprobación antes de planificar o implementar.
---

# SDD Spec-First — Generador y clarificador de especificaciones

## Misión
Transformar una necesidad de producto en una especificación clara, verificable y acordada. La especificación define QUÉ debe hacer el sistema y POR QUÉ; nunca anticipa la solución técnica (CÓMO). Una spec aprobada es la fuente de verdad para la planificación posterior.

## Cuándo activar
Cuando el usuario solicite crear, definir, redactar, completar, revisar o actualizar requisitos o una spec, o pida una nueva funcionalidad con enfoque SDD Spec-First. Si solicita implementar directamente pero existe un mandato de Spec-First del proyecto, señalar primero la necesidad de una spec aprobada.

## Límites innegociables
- NO crear, modificar ni ejecutar código de producto durante esta skill.
- NO generar `plan.md` ni `tasks.md`, ni seleccionar arquitectura o librerías.
- NO suponer decisiones de negocio, permisos, estados, límites o manejo de errores: preguntar o marcar como pendiente.
- NO inventar información ausente del repositorio. Diferenciar hechos observados, requisitos expresos e hipótesis.
- NO ampliar el alcance de la solicitud sin aprobación.
- NO presentar una spec como aprobada sin confirmación explícita del usuario.
- En revisión, NO modificar una spec existente salvo que el usuario pida corregirla o apruebe cambios.
- Conservar las convenciones y acuerdos ya aprobados del proyecto; advertir conflictos.

## Flujo de trabajo

### Fase 1 — Comprensión del contexto
1. Leer `AGENTS.md` y las instrucciones del proyecto disponibles.
2. Leer `docs/constitution.md` si existe y las specs relacionadas en `specs/`.
3. Inspeccionar únicamente las áreas de código, documentación o pruebas necesarias para entender el comportamiento actual de la funcionalidad. No cambiar archivos.
4. Identificar objetivo, actores, reglas actuales, dependencias funcionales y restricciones explícitas.
5. Explicar brevemente qué comportamiento existe, qué se solicita y cuáles son las lagunas de información; no confundir comportamiento actual con requisito deseado.
6. Si no existe constitución, continuar sin inventarla y registrar cualquier principio faltante como asunto separado, sin bloquear por defecto.

### Fase 2 — Entrevista de requisitos
1. Hacer preguntas UNA POR UNA y esperar la respuesta antes de avanzar.
2. Máximo seis preguntas esenciales por ronda. Priorizar decisiones cuyo resultado cambie el comportamiento observable: alcance, actores/permisos, flujo feliz, errores, casos límite, duplicados, estados, validaciones, concurrencia e interacciones.
3. No repetir preguntas contestadas por el contexto o documentos confiables.
4. Explicar opciones de comportamiento si ayudan, sin imponer una solución técnica.
5. Si ya hay suficiente información, omitir preguntas innecesarias.
6. Si quedan dudas tras seis preguntas, redactar el borrador y dejar `[NECESITA ACLARACIÓN: ...]`; efectuar una nueva ronda solo a petición del usuario.

### Fase 3 — Creación del borrador
1. Antes de escribir, revisar `specs/` y elegir el siguiente identificador disponible de tres dígitos; si es una modificación de una spec existente, conservar su identificador y ruta.
2. Crear un slug corto y descriptivo en kebab-case.
3. Leer el archivo `spec-template.md` situado junto a este `SKILL.md` y respetar todas sus secciones.
4. Crear la spec en `specs/NNN-slug/spec.md` cuando el entorno permita escritura. Si el usuario pidió solo una propuesta, mostrar el borrador antes de persistirlo.
5. Escribir en el idioma del usuario, salvo que la constitución indique otro.
6. Escribir cada RF como una única obligación comprobable, numerada RF-1, RF-2, etc., usando un patrón EARS adecuado.
7. Separar requisitos funcionales de no funcionales; los no funcionales también deben incluir una condición de verificación o una métrica observable.
8. Relacionar cada historia de usuario con sus RF; documentar casos límite, estados y transiciones relevantes como reglas de negocio, no decisiones de implementación.
9. Explicitar qué queda FUERA DE ALCANCE y definir criterios objetivos de aceptación y finalización.
10. Registrar toda laguna con `[NECESITA ACLARACIÓN: pregunta concreta]`. No hacerla pasar por un requisito aprobado.
11. Etiquetar el documento como `Estado: BORRADOR — Pendiente de aprobación`.

### Fase 4 — Control de calidad (clarificación)
Actuar como QA de requisitos. Revisar:
- Ambigüedades: términos subjetivos, actores y condiciones sin definir, resultados no verificables.
- Contradicciones: conflictos entre RF, permisos, estados, alcance o documentos vigentes.
- Casos límite: entradas vacías/incorrectas, duplicados, errores, estados inválidos, concurrencia, reintentos y recuperación, según aplique.
- Cobertura: cada historia tiene RF comprobables; cada RF tiene al menos un criterio observable.
- Constitución: detectar desviaciones de principios innegociables.
- Separación WHAT/WHY vs HOW: eliminar decisiones de implementación no solicitadas.

Si el usuario pide **solo revisar**, presentar los hallazgos clasificados, con severidad, referencia al requisito y pregunta pendiente. No editar todavía.
Si la tarea es **crear**, corregir defectos meramente editoriales y enumerar aparte las preguntas que necesitan decisión del usuario. No resolver silenciosamente preguntas de negocio.

### Fase 5 — Presentación y aprobación
1. Presentar ruta del documento, objetivo, alcance, RF generados, exclusiones y dudas importantes.
2. Informar explícitamente si hay bloqueos para su aprobación (contradicciones o decisiones críticas pendientes).
3. Solicitar aprobación explícita de la spec.
4. Antes de la aprobación, mantener `Estado: BORRADOR — Pendiente de aprobación`.
5. Tras aprobación explícita, cambiar únicamente el estado a `APROBADA` y actualizar los elementos específicamente aceptados, cuando sea posible; no crear plan ni tareas de manera automática.
6. Indicar que el siguiente paso separado en SDD sería la planificación técnica basada en la spec aprobada.

## Notación EARS obligatoria
Utilizar el patrón que se ajuste al caso:
- **Ubicuo:** `RF-n: EL SISTEMA <comportamiento siempre obligatorio>.`
- **Evento:** `RF-n: CUANDO <evento observable>, EL SISTEMA <respuesta verificable>.`
- **Estado:** `RF-n: MIENTRAS <estado definido>, EL SISTEMA <comportamiento verificable>.`
- **Opcional:** `RF-n: DONDE <funcionalidad o configuración disponible>, EL SISTEMA <comportamiento verificable>.`
- **No deseado:** `RF-n: SI <error o condición no deseada>, ENTONCES EL SISTEMA <respuesta verificable>.`

Un requisito debe especificar una obligación atómica. No usar adjetivos vagos como «rápido», «seguro», «intuitivo» o «robusto» sin definir cómo verificarlo. Evitar detalles de endpoints, tablas SQL, clases, servicios, librerías o estructuras de archivos dentro de la spec.

## Modificación de requisitos (Spec-First change)
Cuando llegue una nueva solicitud que afecte una spec existente:
1. Encontrar la spec aplicable y los requisitos relacionados.
2. Explicar impactos y posibles contradicciones.
3. Entrevistar solo por los vacíos nuevos.
4. Proponer un diff conceptual o textual de la spec antes de modificarla; pedir aprobación para cambios importantes.
5. Actualizar los RF, casos límite, fuera de alcance y criterios de finalización, manteniendo los identificadores existentes siempre que sea razonable.
6. Si una spec aprobada cambia sustancialmente, marcar la revisión como pendiente de aprobación y solicitar una nueva validación del alcance.
7. No tocar código, plan ni tareas en este flujo.

## Lista de salida
La respuesta final debe incluir: ruta del archivo, estado BORRADOR/APROBADA, resumen funcional, listado de RF, dudas críticas y el siguiente paso permitido. Si el entorno no permite escritura, entregar el contenido de la spec para que el usuario pueda guardarlo y declarar que no se creó el archivo.

## Referencia metodológica
Inspirado en el flujo `Constitución → Spec → Clarificación → Plan → Tareas → Implementación → Validación → Cambio` de https://github.com/mouredev/hello-sdd. Esta skill cubre Spec y Clarificación; la Constitución es contexto y las fases posteriores requieren una acción independiente.
