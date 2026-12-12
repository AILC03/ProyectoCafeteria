# T31 — Corrección local de IaC Railway QA

- Fecha: 2026-12-12.
- Tarea: T31 de [task.md](task.md).
- Estado: **BLOQUEADA**. Corrección local y verificaciones no destructivas completadas; la verificación de cuenta/plan/cuotas y la aprobación expresa de creación siguen pendientes.
- Alcance ejecutado: únicamente `backend/.railway/railway.ts` y comprobaciones locales. No se ejecutó `railway config plan/apply`, no se creó ningún recurso, no se desplegó, no se migró ninguna base remota y no se realizó `push` ni `merge`.

## 1. Configuración corregida

| Elemento | Valor |
|---|---|
| Proyecto | `coffees-pos-qa` |
| Entorno declarado | `qa` |
| Repositorio / rama / raíz | `AILC03/ProyectoCafeteria` / `dev` / `backend` |
| Servicios | `api`, `worker`, `postgres` |
| PostgreSQL | Imagen `ghcr.io/railwayapp-templates/postgres-ssl:17`, volumen solicitado de 512 MB |
| Exposición PostgreSQL | Sin TCP Proxy ni `DATABASE_PUBLIC_URL` declarados |
| Migraciones | Solo `npx prisma migrate deploy` en el `preDeploy` de `api`; el worker no migra |
| Protección de destino | Falla cerrado si el proyecto o entorno no son `coffees-pos-qa`/`qa`; `apply` exige proyecto confirmado |

La configuración anterior declaraba el proyecto `cafeteria-produccion` y usaba el helper `postgres()`, que en el SDK 3.21.0 resuelve por defecto PostgreSQL 18.

## 2. Hallazgo de compatibilidad

El grafo generado por el helper `postgres('postgres')` del SDK `railway@3.21.0` usa `ghcr.io/railwayapp-templates/postgres-ssl:18`. Los ensayos locales del proyecto están validados contra PostgreSQL 17, por lo que se fijó el major 17 para evitar un cambio de versión no probado.

La etiqueta `:17` está publicada por la imagen oficial de Railway y es compatible con el helper genérico `database()` del SDK. El major efectivo del servicio remoto deberá confirmarse en la verificación de cuenta autorizada.

## 3. Verificaciones ejecutadas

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
| Volumen solicitado | Inspección del nodo `database` | 512 MB |
| Destino incorrecto | Evaluación con `cafeteria-produccion`/`qa` | Rechazado |
| Entorno incorrecto | Evaluación con `coffees-pos-qa`/`production` | Rechazado |
| `apply` sin proyecto | Evaluación con proyecto indefinido | Rechazado |
| CLI Railway | `railway --version` | `5.81.1`, compatible con el mínimo 5.42.1 del SDK |
| Diff | `git diff --check` | Sin errores; aviso de normalización LF/CRLF |

No se ejecutó `railway config plan` ni ninguna consulta remota de cuenta.

## 4. Verificación remota pendiente

Antes de cualquier operación remota y de solicitar aprobación de creación se deberá comprobar, en modo solo lectura:

1. Plan, crédito, uso y cuotas reales del workspace.
2. Compatibilidad del volumen de 512 MB con el plan efectivo.
3. Disponibilidad y major efectivo de PostgreSQL 17 en Railway.
4. Destino explícito `coffees-pos-qa`/`qa` y rama `dev`.
5. Ausencia de TCP Proxy o URL pública de PostgreSQL.
6. Consumo estimado de los tres servicios y margen frente al crédito disponible.

Estos puntos no se consideran verificados por este documento.

## 5. Límites

- No se creó ni modificó ningún recurso remoto.
- No se autenticó la CLI en la cuenta del responsable durante esta evidencia.
- No se ejecutaron migraciones, despliegues, `apply`, `push` ni `merge`.
- T31 permanece **BLOQUEADA** hasta completar la verificación de cuenta y recibir aprobación expresa de creación de infraestructura.
- T32 y T33 requieren autorizaciones independientes.
