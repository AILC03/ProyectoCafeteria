# T31 — Corrección local de IaC Railway QA

- Fecha: 2026-12-12.
- Tarea: T31 de [task.md](task.md).
- Estado: **BLOQUEADA**. Corrección local y verificación de cuenta completadas; la creación de proyecto/entorno, el plan remoto y la aprobación de `apply` siguen pendientes.
- Alcance ejecutado hasta este commit: corrección de `backend/.railway/railway.ts`, comprobaciones locales y consultas de solo lectura a la cuenta autenticada. No se ejecutó `railway config plan/apply`, no se creó ningún recurso, no se desplegó, no se migró ninguna base remota y no se realizó `push` ni `merge`.

## 1. Configuración corregida

| Elemento | Valor |
|---|---|
| Proyecto | `coffees-pos-qa` |
| Entorno declarado | `qa` |
| Repositorio / rama / raíz | `AILC03/ProyectoCafeteria` / `dev` / `backend` |
| Servicios | `api`, `worker`, `postgres` |
| PostgreSQL | Imagen `ghcr.io/railwayapp-templates/postgres-ssl:17`, volumen de 500 MB |
| Exposición PostgreSQL | Sin TCP Proxy ni `DATABASE_PUBLIC_URL` declarados |
| Migraciones | Solo `npx prisma migrate deploy` en el `preDeploy` de `api`; el worker no migra |
| Protección de destino | Falla cerrado si el proyecto o entorno no son `coffees-pos-qa`/`qa`; `apply` exige proyecto confirmado |

La configuración anterior declaraba el proyecto `cafeteria-produccion` y usaba el helper `postgres()`, que en el SDK 3.21.0 resuelve por defecto PostgreSQL 18.

## 2. Hallazgos de compatibilidad

- El helper `postgres('postgres')` del SDK `railway@3.21.0` usa `ghcr.io/railwayapp-templates/postgres-ssl:18`. Los ensayos locales están validados contra PostgreSQL 17, por lo que se fijó el major 17.
- La etiqueta `ghcr.io/railwayapp-templates/postgres-ssl:17` existe para `linux/amd64` y `linux/arm64`; se verificó su manifiesto OCI.
- El límite real de volumen del trial es **500 MB** (`defaultSizeMB` y `maxSizeMB`). El valor anterior de 512 MB no era compatible y se corrigió a 500 MB.

## 3. Verificación de cuenta (solo lectura)

| Dato | Valor observado |
|---|---|
| Plan informado | `HOBBY` |
| Estado real | Trial activo, sin suscripción pagada (`subscriptions: []`) |
| Días de trial restantes | 30 |
| Crédito / uso | USD 5.00 disponibles; USD 0.00 consumidos |
| Factura actual / estimada | USD 0.00 |
| Límite de uso configurado | Ninguno |
| Proyectos existentes | 0 |
| Proyectos / servicios | 2 / 5 por proyecto |
| Contenedor | 2 vCPU, 1 GB RAM, 1 GB disco efímero |
| Volúmenes | 3 por proyecto; 500 MB por defecto y máximo |
| Respaldos de volumen | 0 |
| Buckets | 3 por proyecto; 50 GB por workspace |
| Réplicas | 2 |

No hay suscripción de pago ni debe asumirse continuidad Hobby después del trial. Con presupuesto adicional de USD 0, solo sería admisible el plan Free.

## 4. Verificaciones locales ejecutadas

| Comprobación | Comando/método | Resultado |
|---|---|---|
| TypeScript | `npm run typecheck` en `backend/` | Correcto |
| Formato | `npx prettier --check .railway/railway.ts` | Correcto |
| Lint | `npx eslint .railway/railway.ts` | Sin hallazgos |
| Grafo IaC | Programa evaluado con contexto `coffees-pos-qa`/`qa` y `validateGraph` | Sin errores |
| Recursos | Inspección del grafo | `api`, `worker`, `postgres` |
| Migraciones | Inspección de `preDeploy` | Solo API; worker sin `preDeploy` |
| PostgreSQL privado | Inspección de networking y variables | Sin TCP Proxy ni `DATABASE_PUBLIC_URL` |
| Versión PostgreSQL | Inspección del nodo `database` | `postgres-ssl:17` |
| Volumen solicitado | Inspección del nodo `database` | 500 MB |
| Destino incorrecto | Evaluación con `cafeteria-produccion`/`qa` | Rechazado |
| Entorno incorrecto | Evaluación con `coffees-pos-qa`/`production` | Rechazado |
| `apply` sin proyecto | Evaluación con proyecto indefinido | Rechazado |
| CLI Railway | `railway --version` | `5.81.1`, compatible con el mínimo 5.42.1 del SDK |
| Diff | `git diff --check` | Sin errores; aviso de normalización LF/CRLF |

## 5. Pendiente antes de apply

1. Crear el proyecto `coffees-pos-qa` y el entorno `qa` con autorización expresa y sin servicios.
2. Vincular explícitamente la CLI al destino QA.
3. Ejecutar `railway config plan --project coffees-pos-qa --environment qa` sin aplicar.
4. Revisar recursos, privacidad, migraciones, límites y consumo estimado del plan.
5. Obtener aprobación separada para `apply` y para la creación de servicios.

## 6. Límites

- No se creó ni modificó ningún recurso remoto hasta este commit.
- No se ejecutaron migraciones, despliegues, `apply`, `push` ni `merge`.
- T31 permanece **BLOQUEADA** hasta completar el plan remoto y recibir aprobación de creación de infraestructura.
- T32 y T33 requieren autorizaciones independientes.
