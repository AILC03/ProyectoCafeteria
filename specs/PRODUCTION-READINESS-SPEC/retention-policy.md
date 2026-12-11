# T26 — Política GFS R2 7/4/3 verificable (sin aplicar)

- Fecha: 2026-12-11.
- Tarea: T26 de [task.md](task.md).
- Estado: política propuesta y simulada; **no aplicada**. No se creó bucket ni se usaron credenciales.
- Política: [r2-retention-policy.json](r2-retention-policy.json).
- Decisión de cadencia: [viability-r2.md](viability-r2.md) §6 (12 h; 7 diarios + 1 intradía + 4 semanales + 3 mensuales; retry ≤30 min; alertas 20/24 h).

## 1. Slots y prefijos

| Slot | Prefijo | Retención lógica | Lock | Lifecycle |
|---|---|---|---:|---:|
| Diario | `postgres/daily/` | último respaldo de cada día UTC, 7 días | 7 días | 8 días |
| Intradía | `postgres/intraday/` | segundo respaldo del día más reciente, 1 objeto | 1 día | 2 días |
| Semanal | `postgres/weekly/` | último de cada semana ISO, 4 semanas | 28 días | 35 días |
| Mensual | `postgres/monthly/` | último de cada mes calendario, 3 meses | 90 días | 120 días |

Los prefijos separan copias lógicas; un mismo run puede producir copias en más de un prefijo. El lifecycle siempre vence después del lock, de modo que R2 no puede borrar un objeto protegido. El lock prevalece sobre lifecycle.

La selección es por calendario (día UTC, semana ISO y mes calendario), no por una retención fija de 90 días. Por eso febrero de 28 días, meses de 30/31 días y periodos largos no reducen los tres mensuales.

El workflow (T27) promueve una copia por slot en la ejecución de las 12:00 UTC; la de 00:00 se usa como punto intradía. La simulación de objetos agrega esos ganadores y elimina un objeto no seleccionado solo cuando su lock ya venció. Mientras un slot viejo sigue bloqueado puede existir temporalmente un objeto extra; al vencer el lock converge a 15. El lifecycle es una red de seguridad posterior, no la rotación principal.

## 2. Simulación y validación

`backend/scripts/retention-policy.ts` valida el JSON y simula rotación:

- 7 diarios / 1 intradía / 4 semanales / 3 mensuales = 15 objetos.
- Promoción de una copia por slot a las 12:00 UTC; el run de 00:00 es el punto intradía.
- Duplicados o reintentos del mismo slot se deduplican.
- Una ejecución perdida usa el siguiente run disponible del mismo día/semana/mes; no inventa slots.
- Un periodo de 18 meses mantiene exactamente 3 mensuales (sin deriva por edad).
- La simulación de objetos reales aplica locks antes de borrar slots viejos y converge a 15 objetos.
- Mientras un slot mensual anterior sigue dentro de su lock de 90 días, el total puede llegar a **16 objetos** durante hasta ~1 mes; es sobre-retención segura, no pérdida. La cota de costo debe usar 16.

Pruebas: `backend/tests/retention-policy.test.ts` (12 casos). No se accede a R2.

## 3. Aplicación futura (no ejecutada)

Solo tras autorización de T34 y con bucket QA. La API espera el cuerpo de locks o lifecycle por separado, no el JSON completo:

```sh
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('specs/PRODUCTION-READINESS-SPEC/r2-retention-policy.json'));fs.writeFileSync('r2-lock.json',JSON.stringify(p.bucketLock))"
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('specs/PRODUCTION-READINESS-SPEC/r2-retention-policy.json'));fs.writeFileSync('r2-lifecycle.json',JSON.stringify(p.lifecycle))"
npx wrangler r2 bucket lock set <BUCKET_QA> --file r2-lock.json
npx wrangler r2 bucket lifecycle set <BUCKET_QA> --file r2-lifecycle.json
```

> No ejecutado. La verificación exacta de flags/JSON corresponde a T34; retirar los archivos temporales después de aplicar.

Rollback: restaurar la configuración anterior de locks/lifecycle con credenciales administrativas separadas; nunca usar el token writer. No se borra el bucket ni objetos durante el rollback.

## 4. Costos y límites

Con dump de 100 MB y 15 objetos estables (hasta 16 durante la ventana de lock mensual), la cota es ~1,6 GB dentro de 10 GB; el costo incremental aprobado es ~USD 3,90/mes (T04), sujeto a medición real en T35. El lock mensual de 90 días no garantiza por sí solo tres copias mensuales: la garantía son los slots mensuales simulados y su verificación en T35.

## 5. Evidencia pendiente

- Aplicar locks/lifecycle en bucket QA y comprobar `409 ObjectLockedByBucketPolicy` (T34).
- Verificar conteos reales 7/4/3, retry, frescura y lifecycle en T35.
- Medir tamaño real del dump y consumo R2.
