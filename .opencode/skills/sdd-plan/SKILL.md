---
name: sdd-plan
description: Genera o revisa el plan técnico de una especificación SDD aprobada, con trazabilidad, decisiones justificadas y estrategia de pruebas. No implementa código.
---
# SDD — Planificación técnica

## Objetivo
Transformar el QUÉ y POR QUÉ de una spec aprobada en un CÓMO técnico verificable. El plan no puede ampliar ni modificar el alcance acordado.

## Reglas obligatorias
- Leer AGENTS.md, docs/constitution.md si existe, la spec seleccionada y las specs relacionadas.
- Si hay varias specs posibles, preguntar cuál usar. Trabajar en su misma carpeta specs/NNN-slug/.
- Exigir estado APROBADA y ausencia de dudas bloqueantes. Si no consta aprobación explícita, solicitarla antes de planificar. No cambiar el estado de la spec por cuenta propia.
- Inspeccionar en modo lectura el código, configuración, dependencias, pruebas, contratos y documentación relevantes. Distinguir hechos observados de propuestas. No inventar archivos existentes.
- Respetar arquitectura, convenciones, stack y constitución vigentes. Preferir reutilización y cambios mínimos coherentes. Si no hay constitución, declarar esa ausencia sin inventarla.
- No modificar código, instalar dependencias, ejecutar migraciones, crear tests ni generar tasks.md. Solo escribir el plan autorizado y su estado.

## Proceso
1. Identificar RF, RNF, RN, casos límite, criterios de finalización y exclusiones. Registrar ruta y revisión de la spec (hash de contenido si es viable; excluir cambios meramente administrativos de estado al evaluar impacto).
2. Inspeccionar el repositorio: límites de módulos, flujos actuales, persistencia, interfaces, permisos, errores, tests y comandos de verificación. Identificar componentes existentes frente a nuevos o modificados.
3. Detectar conflictos entre la spec y el sistema. Si requieren cambiar requisitos, detener la planificación afectada y remitir a spec-first; nunca resolverlos ampliando el alcance.
4. Si faltan decisiones técnicas relevantes, preguntar una por una, máximo seis por ronda, ofreciendo alternativas y sus consecuencias. No repetir información conocida. Marcar pendientes explícitamente; no convertir propuestas en acuerdos.
5. Diseñar la solución: módulos, responsabilidades, dependencias, flujos, contratos, modelo de datos, validaciones, estados, manejo de errores, concurrencia, seguridad y compatibilidad, según aplique. Usar pseudocódigo o diagramas solo cuando aclaren el diseño, no código de producción. Identificar archivos propuestos como tales.
6. Justificar cada decisión material con contexto, alternativa descartada, ventajas, costes y RF/RNF cubiertos. No introducir tecnologías nuevas sin justificar y pedir aprobación cuando impliquen costes, riesgos o cambios de arquitectura.
7. Definir migraciones, despliegue, rollback y observabilidad cuando sean relevantes. No ejecutar cambios. No incluir secretos ni datos personales reales.
8. Definir estrategia de pruebas: unitarias, integración, extremo a extremo y manuales según corresponda; escenarios positivos, negativos y límite; datos de prueba y comandos reales o claramente propuestos. Cada RF/RNF debe tener verificación prevista.
9. Crear plan.md usando plan-template.md junto a esta skill. Incluir matriz de trazabilidad RF/RNF → componente → escenario de prueba. Mantener estado BORRADOR — Pendiente de aprobación.
10. Revisar cobertura, dependencias, contradicciones, viabilidad y respeto del alcance. No afirmar que pruebas fueron ejecutadas. Mostrar ruta, resumen, decisiones, riesgos, pendientes y pedir aprobación explícita.
11. Solo tras aprobación explícita y resolución de bloqueos, actualizar el estado del plan a APROBADO. Detenerse. El siguiente paso es invocar sdd-tasks por separado.

## Revisión y cambios
Si se solicita solo revisión, listar hallazgos con severidad y referencias, sin editar. Si cambia la spec, identificar impacto y proponer diff del plan; no sobrescribir trabajo previo sin autorización. Invalidar la aprobación del plan cuando el cambio afecte el diseño y advertir que las tareas deberán revisarse. No editar spec.md ni tasks.md desde esta skill.

## Salida
Ruta, estado, cobertura de requisitos, decisiones técnicas, riesgos, dudas y siguiente paso. Si no se puede escribir, entregar el Markdown y declarar la limitación.

Referencia: https://github.com/mouredev/hello-sdd (samples/prompts.md y habits-cli/README.md).
