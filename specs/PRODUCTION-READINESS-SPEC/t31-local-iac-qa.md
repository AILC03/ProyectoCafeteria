# T31 — Corrección local y verificación remota de IaC Railway QA

- Fecha: 2026-12-12.
- Tarea: T31 de [task.md](task.md).
- Estado: **BLOQUEADA**. Proyecto, entorno y plan remoto verificados; los servicios API/worker aún no se han creado.
- Alcance ejecutado: corrección de `backend/.railway/railway.ts`, comprobaciones locales, consultas de solo lectura, creación del proyecto/entorno QA y `railway config plan`. No se ejecutó `apply`, no se crearon servicios, volúmenes ni buckets, no se desplegó, no se migró ninguna base remota y no se realizó `push` ni `merge`.

## 1. Configuración corregida

| Elemento | Valor |
|---|---|
| Proyecto | `coffees-pos-qa` |
| Entorno declarado | `qa` |
| Repositorio / rama / raíz | `AILC03/ProyectoCafeteria` / `dev` / `backend` |
| Servicios previstos | `api`, `worker`, `postgres` |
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

| Dato | Valor observado antes de crear el proyecto |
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

## 4. Resultados remotos posteriores al commit de corrección

La creación se hizo después del commit `0ccb71ac62b70991487fd4a7fc35cde6992a2400`.

| Elemento | Resultado |
|---|---|
| Proyecto | `coffees-pos-qa` |
| Project ID | `e5e37664-f92a-47b9-9e41-545aed30cfaa` |
| Entorno | `qa` |
| Environment ID | `a9f0f908-b955-4945-91c6-0b0da5ae7860` |
| Otros entornos | Ninguno; no se creó `production` |
| Servicios | 0 |
| Volúmenes | 0 |
| Buckets | 0 |
| CLI vinculada | Proyecto `coffees-pos-qa`, entorno `qa` |
| Consumo tras la creación | USD 0.00 |
| Crédito restante | USD 5.00 |

### Plan remoto

```text
railway config plan --project coffees-pos-qa --environment qa

Plan: 3 to add, 2 to change, 0 to destroy
  + Create service api
  + Create service worker
  + Create database postgres
  ~ Set postgres volume
  ~ Set postgres source during creation
```

Diagnósticos: ninguno. El grafo deseado confirma PostgreSQL `postgres-ssl:17`, volumen 500 MB, `networking: null` para PostgreSQL y `preDeploy` de migración solo en API. El plan no se aplicó.

## 5. Verificaciones locales ejecutadas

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

## 6. Criterios de aceptación de T31

- [x] Proyecto `coffees-pos-qa` y entorno `qa` existen y están vinculados.
- [x] Plan de infraestructura generado sin aplicar y sin cambios destructivos.
- [x] PostgreSQL previsto privado, sin TCP Proxy público.
- [x] Límites, crédito y consumo documentados.
- [ ] Servicios API/worker creados y verificados.
- [ ] Inicialización y migración QA verificadas.

T31 **no se cierra**: la creación de servicios y la inicialización remota pertenecen a T32 y aún no están autorizadas ni ejecutadas.

## 7. Límites

- No se ejecutaron migraciones, despliegues, `apply`, `push` ni `merge`.
- No se crearon servicios, volúmenes ni buckets.
- T31 permanece **BLOQUEADA** hasta completar T32.
- T32 y T33 requieren autorizaciones independientes.
