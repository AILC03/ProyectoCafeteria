# T01 — Compatibilidad de Node y herramientas

- Fecha de verificación: 2026-12-10.
- Tarea: T01 de [task.md](task.md).
- Alcance: lectura de manifests, comprobación de versiones locales, registro npm y documentación oficial. Sin login, instalación, `apply`, creación de recursos, despliegue ni lectura de secretos.
- Entorno local: Windows `win32` x64.

## 1. Node.js y pin del proyecto

| Comprobación | Resultado | Fuente/evidencia |
|---|---|---|
| Node local | `v22.14.0` | `node --version` |
| npm local | `10.9.2` | `npm --version` |
| `engines.node` backend | `>=22.13.0 <23` | [backend/package.json](../../backend/package.json) |
| `engines.node` frontend | `>=22.13.0 <23` | [frontend/unified/package.json](../../frontend/unified/package.json) |
| `.nvmrc` | Solo `frontend/unified/.nvmrc` = `22.14.0` | inspección local |
| `.nvmrc` raíz/backend | No existen | inspección local |
| Última Node 22.x | `v22.24.0`, publicada 2026-12-07, `security: true` | [Node.js releases](https://nodejs.org/dist/index.json) |

**Evaluación:** el runtime local y los `engines` cumplen la especificación de Node 22. El pin existente (`22.14.0`) está por detrás de la última revisión de seguridad 22.x (`22.24.0`). Node 22 es una línea LTS de mantenimiento y no la Active LTS actual; se conserva por compatibilidad aprobada, pero debe revisarse su fecha de fin de soporte antes de operar. No se cambió ningún pin en T01 porque la actualización debe verificarse con instalación/build y la tarea autorizada es de diagnóstico.

**Recomendación para T23/T30:** fijar `RAILPACK_NODE_VERSION=22.24.0` en el servicio Railway y añadir un pin equivalente en raíz/backend, o justificar por qué se conserva `22.14.0`. Validar `npm ci`, Prisma, `argon2` nativo y builds antes de aplicar el cambio.

## 2. Herramientas de despliegue y R2

| Herramienta | Versión observada | Estado local | Uso previsto |
|---|---|---|---|
| Wrangler | `4.173.1` | No instalado; no hay binario en `node_modules` | Worker, assets y CLI R2 |
| `@railway/cli` | `5.80.3` | No instalado | CLI oficial de Railway |
| `railway` (npm) | `3.21.0` | No instalado | SDK TypeScript de Railway; **no es la CLI** |
| Railpack | No es un paquete npm (`404`) | No instalado | Builder de Railway; configuración declarativa |
| Cloudflare CLI `cf` | No verificado localmente | No instalado | Alternativa recomendada por Cloudflare para proyectos nuevos |

La consulta `npx --no-install railway --version` intentó resolver el paquete `railway@3.21.0`, que es el SDK TypeScript, no la CLI oficial. Para Railway debe usarse `@railway/cli` (`5.80.3` en el registro consultado) o una dependencia dev fijada. No se instaló ni ejecutó ninguna de las dos.

### Railpack

La documentación oficial confirma que `RAILPACK_NODE_VERSION` tiene prioridad sobre `devEngines.runtime`, `engines.node`, `.nvmrc` y otros archivos. También confirma soporte de monorepos y que el comando de inicio se toma de `start` en `package.json`.

- Fuente: [Railpack Node](https://railpack.com/languages/node), consultada 2026-12-10.
- Consecuencia: para el backend, al no existir `.nvmrc` propio, conviene fijar `RAILPACK_NODE_VERSION` de forma explícita; no confiar solo en el rango de `engines`.

### Railway IaC

La referencia oficial documenta `.railway/railway.ts` con `defineRailway`, `source.rootDirectory`, `build`, `start`, `healthcheck`, `preDeploy`, `postgres()` y volúmenes. La CLI y el SDK deben fijarse por versión; no se ejecutó `plan`/`apply` porque no hay proyecto autorizado.

- Fuente: [Railway Infrastructure as Code reference](https://docs.railway.com/infrastructure-as-code/reference), consultada 2026-12-10.
- Dependencia: T23 debe fijar `@railway/cli`/SDK compatibles y validar el plan en modo lectura antes de cualquier `apply`.

### R2 lock y lifecycle

La documentación oficial confirma que tanto Cloudflare CLI (`cf`) como Wrangler soportan bucket locks y lifecycle:

- Bucket locks: `cf r2 buckets locks replace <BUCKET> --body "$(cat '<FILE_PATH>')"` o `npx wrangler r2 bucket lock set <BUCKET> --file <JSON>`; en Wrangler también `add`, `list`, `remove` (en `cf`: `replace`, `get`, `delete`). Los locks bloquean delete/overwrite y prevalecen sobre lifecycle; un objeto protegido responde `409 ObjectLockedByBucketPolicy`.
- Lifecycle: `cf r2 buckets lifecycle replace <BUCKET> --body "$(cat '<FILE_PATH>')"` o `npx wrangler r2 bucket lifecycle set <BUCKET> --file <JSON>`; en Wrangler también `add`, `list`, `remove`. La mayoría de objetos se ajustan en menos de 24 h, pero puede tardar más según el volumen del bucket.
- Fuentes: [Bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/) y [Object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/), consultadas 2026-12-10.
- No se ejecutaron comandos R2 ni se usaron credenciales. T26/T34 deben verificar la versión exacta y usar un bucket QA antes de aplicar políticas.

## 3. Comprobaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| `node --version` | `v22.14.0` |
| `npm --version` | `10.9.2` |
| `npm run typecheck` en `backend/` | Paso, sin errores (`tsc --noEmit`) |
| `npm run typecheck` en `frontend/unified/` | Paso, sin errores (`tsc -b`); no quedaron artefactos en `git status` |
| `npx --no-install wrangler --version` | No disponible; no se descargó |
| `npx --no-install railway --version` | No disponible; el nombre resuelve al SDK, no a la CLI |
| `npx --no-install railpack --version` | No disponible; `railpack` no está en npm |
| Consulta del registro npm | Wrangler `4.173.1`; `@railway/cli` `5.80.3`; SDK `railway` `3.21.0` |
| Consulta oficial de Node | Última 22.x: `v22.24.0` (2026-12-07) |

No se ejecutaron builds completos, migraciones, pruebas de integración, login de proveedores, `wrangler deploy`, `railway apply` ni operaciones R2. Esas verificaciones pertenecen a tareas posteriores y requieren sus propios permisos.

## 4. Conclusión de T01

- Node 22 es compatible con los `engines` actuales y el typecheck local pasa.
- Existe una revisión de seguridad más reciente (`22.24.0`); se propone fijarla en T23 y verificarla en T30, no aplicarla en T01.
- La CLI oficial de Railway es `@railway/cli`; el paquete `railway` es el SDK TypeScript. No deben confundirse.
- Wrangler `4.173.1` y Cloudflare CLI documentan comandos para locks/lifecycle; no están instalados localmente.
- Railpack no está disponible como paquete npm local; se usará el builder de Railway y `RAILPACK_NODE_VERSION`, con validación estática en T23.
- No hay secretos, recursos ni credenciales utilizadas. No se modificó código de aplicación.

## 5. Riesgos y seguimiento

- Deriva de versión entre el pin `22.14.0` y `22.24.0`; verificar `argon2` nativo y Prisma antes de actualizar.
- Ausencia de `.nvmrc` en raíz/backend; Railpack podría resolver una versión distinta si no se fija `RAILPACK_NODE_VERSION`.
- Confusión entre `railway` (SDK) y `@railway/cli`; fijar la dependencia correcta y evitar `npx railway`.
- Wrangler/Cloudflare CLI no instalados; T26/T34 deben validar los flags exactos antes de aplicar locks/lifecycle.
- La consulta de versiones es una fotografía del 2026-12-10; repetirla antes de fijar dependencias en T23.

## 6. Estado de aceptación

T01 queda **implementada y verificada localmente** con la tabla de versiones, fuentes/fecha y alternativas para cada herramienta no disponible. La revisión independiente emitió **APROBADO CON OBSERVACIONES**; las precisiones P2/P3 sobre subcomandos R2, propagación de lifecycle, forma de `--body`, estado LTS y evidencia de typecheck fueron corregidas antes del commit. El hash se registra en el reporte de ejecución posterior, sin enmendar este commit.
