# T03 — Propuesta de contrato liveness/readiness

- Fecha: 2026-12-10.
- Tarea: T03 de [task.md](task.md).
- Estado: **APROBADA CON AJUSTES — cierre documental; implementación pendiente de autorización de T08**.
- Alcance: contrato documental. No se modificó `backend/src/app.ts`, `backend/docs/api/openapi.yaml`, Railway ni ningún runtime.
- Fuentes: [plan.md](plan.md) D11/§12, [OpenAPI actual](../../backend/docs/api/openapi.yaml), `backend/src/app.ts`, `backend/tests/health.test.ts` y spec RF25/RNF06.

## 1. Decisión propuesta

Mantener `/api/v1/health` como **liveness HTTP** y añadir `/api/v1/ready` como **readiness con verificación acotada de PostgreSQL**. Railway usaría `/ready` para el healthcheck de despliegue; `/health` seguiría representando únicamente que el proceso HTTP responde. Ninguno de los dos endpoints expone detalles de base de datos, worker, configuración o secretos.

## 2. Contrato propuesto

### 2.1 `GET /api/v1/health` — liveness

- Sin autenticación, cookies, CSRF, parámetros ni cuerpo.
- No consulta PostgreSQL ni servicios externos.
- Respuesta `200`:
  ```json
  { "status": "ok" }
  ```
- Cabecera `Cache-Control: no-store`.
- No se documenta `HEAD`; el contrato es `GET`.
- Su semántica no cambia; solo se añade la cabecera anti-caché y se formaliza en OpenAPI.

### 2.2 `GET /api/v1/ready` — readiness

- Sin autenticación, cookies, CSRF, parámetros ni cuerpo.
- Ejecuta una verificación acotada `SELECT 1` con la conexión/pool existente y un **timeout máximo de 2 segundos que incluye la espera de conexión del pool y la ejecución de la consulta**.
- `200` cuando la consulta responde:
  ```json
  { "status": "ready" }
  ```
- `503` cuando PostgreSQL no está disponible o se agota el timeout de pool/consulta:
  ```json
  { "status": "unavailable" }
  ```
- `Cache-Control: no-store` en ambas respuestas.
- Sin detalles de error, SQL, host, credenciales, versión de PostgreSQL, latencia, worker o cola.
- Sin `Set-Cookie`.

### 2.3 Edge, CORS y rate limiting

- La excepción de autenticación edge se limita a **GET sobre método y ruta exactos**:
  - `GET /api/v1/health`
  - `GET /api/v1/ready`
- No se exceptúan prefijos, subrutas, `POST`/`HEAD` ni otros métodos. Todas las demás rutas `/api/v1/**` requieren `EDGE_PROXY_SECRET` y reciben el tratamiento de rechazo normal.
- Los endpoints no usan ni confían en `X-Forwarded-For`, IP de cliente, `Origin` ni el host `healthcheck.railway.app` para autenticar. No se añade `healthcheck.railway.app` a la allowlist global de CORS.
- Si el healthchecker envía `Origin`, la implementación debe decidir una excepción mínima solo para estas rutas, sin credenciales ni CORS comodín; si no la envía, no se requiere cambio de CORS. Cualquier excepción de origen debe cubrirse con test.
- Ambos endpoints se registran antes del rate limiter general y no consumen el límite de catálogo; no se documenta `429` para ellos.
- Sin `Access-Control-Allow-Credentials` ni cookies; no son endpoints de navegador.

### 2.4 Railway

- Healthcheck de despliegue propuesto: `GET /api/v1/ready`.
- `/health` sigue disponible para liveness y diagnóstico HTTP, pero no se presenta como monitor continuo.
- El healthcheck de Railway valida el despliegue, no la salud continua de PostgreSQL/worker; no se promete alta disponibilidad.
- El cambio de healthcheck en Railway requiere su propia autorización de despliegue; T03 no lo aplica.

## 3. Snippet OpenAPI propuesto

Este bloque se incorporaría a `backend/docs/api/openapi.yaml` **después** de la aprobación, en T08, junto con `npm run api:validate`. No debe anexarse tal cual: T08 debe fusionar las entradas dentro de los bloques `paths` y `components` existentes, añadir la etiqueta global `Health` y conservar el resto del contrato.

```yaml
paths:
  /api/v1/health:
    get:
      tags:
        - Health
      summary: Liveness del proceso HTTP
      description: No verifica PostgreSQL ni servicios externos.
      operationId: getHealth
      security: []
      responses:
        '200':
          description: Proceso HTTP disponible.
          headers:
            Cache-Control:
              description: Respuesta no almacenable.
              schema:
                type: string
                example: no-store
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/HealthStatus'

  /api/v1/ready:
    get:
      tags:
        - Health
      summary: Readiness con verificación acotada de PostgreSQL
      description: Ejecuta SELECT 1; no revela detalles de la base ni configuración.
      operationId: getReadiness
      security: []
      responses:
        '200':
          description: API lista para recibir tráfico.
          headers:
            Cache-Control:
              description: Respuesta no almacenable.
              schema:
                type: string
                example: no-store
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ReadyStatus'
        '503':
          description: PostgreSQL no disponible o timeout; respuesta genérica.
          headers:
            Cache-Control:
              description: Respuesta no almacenable.
              schema:
                type: string
                example: no-store
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/UnavailableStatus'

components:
  schemas:
    HealthStatus:
      type: object
      additionalProperties: false
      required:
        - status
      properties:
        status:
          type: string
          enum:
            - ok
    ReadyStatus:
      type: object
      additionalProperties: false
      required:
        - status
      properties:
        status:
          type: string
          enum:
            - ready
    UnavailableStatus:
      type: object
      additionalProperties: false
      required:
        - status
      properties:
        status:
          type: string
          enum:
            - unavailable
```

## 4. Pruebas previstas para T08

- `/health` responde `200 {status:"ok"}` sin base de datos y con `Cache-Control: no-store`.
- `/ready` responde `200 {status:"ready"}` con DB disponible.
- `/ready` responde `503 {status:"unavailable"}` si `SELECT 1` falla, PostgreSQL está indisponible o se agota el timeout de 2 s (incluida la espera de pool), sin filtrar el error.
- Las respuestas `200` y `503` de `/ready` incluyen `Cache-Control: no-store`.
- `/ready` no establece cookies ni acepta cuerpos/parámetros.
- El timeout se prueba con temporizadores falsos o un pool controlado, sin espera real, y verificando que la consulta se cancela/aborta para no dejar una conexión viva consumiendo el pool.
- La excepción edge cubre solo `GET /api/v1/health` y `GET /api/v1/ready`; una ruta distinta, una subruta, `POST`/`HEAD` o un secreto ausente/incorrecto recibe rechazo y se prueba explícitamente.
- `npm run api:validate` pasa después de actualizar OpenAPI.
- La suite no declara readiness verificado en remoto; eso corresponde a T32/T41/T45.

## 5. Riesgos y límites

- Un readiness que consulta DB puede aumentar carga si se monitoriza con demasiada frecuencia; el healthcheck de Railway y el monitor externo deben usar intervalos aprobados.
- Un timeout demasiado largo retrasa el despliegue; uno demasiado corto produce falsos `503` bajo carga. La propuesta inicial es 2 s y puede ajustarse con evidencia.
- La excepción de edge/origen debe ser exacta; ampliarla abriría rutas funcionales sin autenticación.
- `/ready` no valida worker, correo, Cloudinary ni backups; no debe presentarse como salud completa.

## 6. Aprobación registrada

Aprobado explícitamente por el responsable el 2026-12-10, con estos ajustes:

- timeout máximo de 2 s para `/ready`, incluyendo espera de conexión del pool;
- `503` ante timeout o indisponibilidad de PostgreSQL;
- respuestas genéricas sin errores internos, credenciales ni infraestructura;
- `Cache-Control: no-store` en ambos endpoints;
- excepción edge solo para `GET` sobre las dos rutas exactas;
- `/api/v1/ready` como healthcheck de despliegue en Railway;
- pruebas de disponibilidad, indisponibilidad, timeout y acceso no autorizado a rutas distintas.

- [x] `/health` aprobado como liveness sin DB, con `Cache-Control: no-store`.
- [x] `/ready` aprobado con `SELECT 1` acotado a 2 s, `200 ready` / `503 unavailable`, sin detalles ni cookies.
- [x] Excepción edge/origen aprobada solo para `GET /api/v1/health` y `GET /api/v1/ready`.
- [x] Railway usará `/api/v1/ready` como healthcheck de despliegue; T03 no lo aplica.
- [x] Snippet OpenAPI aprobado para incorporarse en T08 tras autorizar su implementación.

La implementación de `/ready`, la actualización de OpenAPI y el cambio de healthcheck Railway quedan sujetos a la autorización de T08 y a las tareas de despliegue correspondientes.
