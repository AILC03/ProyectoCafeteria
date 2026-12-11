# T04 — Viabilidad de respaldos R2, margen RPO y costos

- Fecha: 2026-12-10.
- Tarea: T04 de [task.md](task.md).
- Estado: **DECISIÓN APROBADA — opción B; herramientas y workflows locales preparados, sin aplicar ni medir en remoto.**
- Alcance: análisis documental y financiero. No se creó bucket, token, regla, workflow ni recurso; no se midió la base real ni se leyó `.env`.
- Fuentes: [plan.md](plan.md) §3.5, §6, §11 y §12; [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/); [R2 bucket locks](https://developers.cloudflare.com/r2/buckets/bucket-locks/); [R2 object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/); [GitHub Actions billing](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions); [Railway pricing](https://railway.com/pricing).

## 1. Objetivo y límites

El RPO máximo aprobado es **24 h**. Una copia estrictamente diaria deja un margen casi nulo frente a retrasos de GitHub Actions, fallos, reintentos o una ejecución perdida: el peor caso se acerca a 24 h antes de que el fallo se detecte. Este análisis compara cadencias y presenta el impacto en costos **antes** de decidir.

No se conoce todavía el tamaño real del dump. Se usa un dump comprimido de **100 MB** como caso base, coherente con el ejemplo del plan, y sensibilidad a 50/250/500 MB. La base PostgreSQL tiene un volumen máximo publicado de 0,5 GB; el dump comprimido puede ser menor, pero debe medirse en T35.

## 2. Opciones de cadencia y retención GFS

La retención exigida es **7 diarios + 4 semanales + 3 mensuales**. Los conteos siguientes suponen copias independientes para weekly/monthly; si T26 demuestra promoción sin duplicar, el almacenamiento baja.

El margen correcto no es la cadencia nominal: es `RPO − peor edad tras un fallo simple`. Si una ejecución falla y no hay retry, la siguiente copia exitosa llega una cadencia después; por eso se comparan ambos escenarios.

| Opción | Cadencia | Retención operativa | Objetos | Peor edad sin retry (fallo simple) | Peor edad con retry ≤30 min | Margen con retry |
|---|---|---:|---:|---:|---:|---|
| A | Cada 24 h | 7 daily + 4 weekly + 3 monthly | 14 | ~48 h | ~24,5 h | **Insuficiente incluso con retry** |
| B | Cada 12 h | 7 daily (1/día) + 1 último intraday + 4 weekly + 3 monthly | 15 | ~24 h | ~12,5 h | **~11,5 h, solo si el retry está garantizado** |
| C | Cada 12 h | 14 daily (2/día × 7 días) + 4 weekly + 3 monthly | 21 | ~24 h | ~12,5 h | **~11,5 h, solo si el retry está garantizado** |
| D | Cada 6 h | 28 daily (4/día × 7 días) + 4 weekly + 3 monthly | 35 | ~12 h | ~6,5 h | **~17,5 h** |

La opción B conserva los 7 slots diarios exigidos y añade **un único punto intradía**; sin retry, un fallo simple la lleva a ~24 h y no deja margen. La opción D tiene más margen sin depender tanto del retry, pero usa 2,5× los objetos y 4× las ejecuciones de A.

## 3. Almacenamiento R2

Los 10 GB-mes gratuitos son compartidos por la cuenta. La tabla muestra solo la retención GFS; el bucket puede tener otros objetos, por lo que debe verificarse el uso previo.

| Dump comprimido | 14 objetos (A) | 15 objetos (B) | 21 objetos (C) | 35 objetos (D) |
|---:|---:|---:|---:|---:|
| 50 MB | 0,70 GB | 0,75 GB | 1,05 GB | 1,75 GB |
| 100 MB | 1,40 GB | 1,50 GB | 2,10 GB | 3,50 GB |
| 250 MB | 3,50 GB | 3,75 GB | 5,25 GB | 8,75 GB |
| 500 MB | 7,00 GB | 7,50 GB | **10,50 GB** | **17,50 GB** |

- La tabla no incluye overhead de cifrado/manifest y supone slots GFS llenos; es una cota superior de estado estable.
- Con 100 MB o 250 MB, las opciones B/C/D caben en 10 GB.
- Con 500 MB, C y D exceden la cuota; B queda en 7,5 GB y conserva margen.
- La tarifa actual de R2 es **USD 0,015/GB-mes**; el plan usa **USD 0,0185/GB-mes** como escenario conservador para nuevas suscripciones desde 2027-01-01. Cloudflare factura GB-mes promedio y redondea al alza la unidad facturable: C a 500 MB se redondearía a ~1 GB extra (≈USD 0,0185/mes) y D a ~8 GB extra (≈USD 0,148/mes), sin otros objetos. Confirmar tarifa, redondeo y billing antes de aplicar.

## 4. Costo operativo estimado

Supuestos: 30 días/mes, **10 minutos por ejecución** y dump de 100 MB. Los minutos de GitHub Actions y el egress de Railway deben medirse; son estimaciones, no presupuesto.

| Concepto | 24 h (A) | 12 h (B/C) | 6 h (D) |
|---|---:|---:|---:|
| Ejecuciones/mes | 30 | 60 | 120 |
| Minutos GitHub/mes | 300 | 600 | 1.200 |
| GitHub a USD 0,006/min | USD 1,80 | USD 3,60 | USD 7,20 |
| Egress Railway (100 MB/dump) | 3 GB → USD 0,15 | 6 GB → USD 0,30 | 12 GB → USD 0,60 |
| R2 Class A (PUTs) | 30 | 60 | 120 |
| R2 storage (100 MB) | 1,4 GB, free | 1,5–2,1 GB, free | 3,5 GB, free |
| **Incremental aproximado** | **USD 1,95** | **USD 3,90** | **USD 7,80** |

Los PUT de Class A están muy por debajo de 1 M/mes y se consideran **USD 0** para este volumen.

Sensibilidad:
- Con dump de 500 MB, el egress sube a USD 0,75/1,50/3,00 y el almacenamiento de B/C/D puede acercarse o exceder 10 GB.
- Con ejecuciones de 15 min, los minutos y costo de Actions suben 50%.
- Un retry por cada 10% de ejecuciones fallidas añade ~10% a minutos/egress; el retry debe ser acotado y medirse, no asumirse gratis.
- El ops-check horario del plan (~720 min/mes, USD 4,32) comparte el crédito de GitHub Free (USD 12/mes según el plan; confirmar la cuota real). B + ops-check ≈USD 8,22 (incluye egress); D + ops-check ≈USD 12,12, antes de otro CI. D puede exceder el crédito si el CI existente consume minutos.
- Si el repositorio es público, los minutos estándar de GitHub Actions son gratis; si es privado, consumen el crédito. Confirmar visibilidad/plan antes de presupuestar.
- Railway tiene USD 5 de uso incluido en Free/Hobby; el egress del túnel compite con ese crédito y el servicio puede dormir/detenerse al agotarlo.

## 5. Protección, locks y límites

- Un lock por prefijo impide delete/overwrite durante su vigencia y prevalece sobre lifecycle; un objeto protegido responde `409 ObjectLockedByBucketPolicy`.
- Los locks propuestos por el plan son 7 días para daily, 28 para weekly y 90 para monthly. **90 días no garantiza tres copias mensuales**: un trimestre de 31+31+31 días son 93 días, y la garantía debe venir de slots mensuales por calendario y de una simulación de rotación, no de la duración del lock.
- Lifecycle puede tardar más de 24 h según volumen; no debe usarse como sustituto de la rotación GFS ni para borrar antes del lock.
- El token writer del workflow no debe administrar locks/lifecycle. Las credenciales administrativas se mantienen separadas; el token read-only se usa para restore. La clave privada de descifrado no vive en GitHub ni junto al backup.
- El lock protege contra borrado/overwrite accidental o compromised writer; **no** protege contra cuenta Cloudflare comprometida, pérdida de clave, fallo prolongado de GitHub Actions, corrupción lógica o falta de restauración probada.

## 6. Decisión aprobada

El responsable aprobó el 2026-12-10 la **opción B**:

- respaldos cada **12 h**;
- retención de **7 diarios + 1 intradía + 4 semanales + 3 mensuales** (15 objetos);
- retry automático dentro de los **primeros 30 minutos** posteriores a un fallo;
- alerta inmediata si el respaldo y sus reintentos fallan;
- alerta preventiva cuando el último respaldo válido alcance **20 h** de antigüedad;
- alerta crítica al alcanzar **24 h**;
- conservar el último respaldo válido ante cualquier fallo;
- costo incremental estimado **USD 3,90/mes**, sujeto a medición real y cuotas gratuitas;
- solicitar autorización antes de generar cargos reales o superar el presupuesto aprobado;
- mantener **RPO máximo 24 h** y **RTO máximo 4 h**.

La aprobación no crea bucket, workflow ni schedule. T26/T27/T28 deben materializar la política, locks/lifecycle, retry y alertas; T35/T37 deben verificar el comportamiento real.

## 7. Decisiones y gates pendientes

1. Medir el dump real y confirmar que 15 objetos caben en 10 GB; si no, presentar costo antes de aplicar.
2. Confirmar visibilidad del repositorio y consumo real de GitHub Actions/Railway; el presupuesto es una estimación.
3. Implementar y probar retry ≤30 min + alertas 20/24 h en T27/T28.
4. Autorizar T26/T27 para materializar política, locks/lifecycle y workflow; sin autorización no se crea bucket ni se activa schedule.
5. T37 debe demostrar RPO/RTO sostenidos; una restauración puntual T36 no basta.

## 8. Evidencia y límites de T04

- Fórmulas y fuentes revisadas; no se midió dump real ni se accedió a Cloudflare/R2.
- No se creó `r2-retention-policy.json` definitivo en T04; T26 lo materializó después sin aplicarlo.
- No se presentan los costos como presupuesto ni se afirma que el plan gratuito sea suficiente para el tamaño real.

## 9. Estado de implementación local (2026-12-11)

T25/T26/T27 prepararon utilidades de dump/cifrado, política GFS verificable y workflow con gate apagado. T28 preparó el ops-check saneado. **No se creó bucket, token, lock, lifecycle, monitor, schedule activo ni recurso remoto.** La medición real, retry, frescura, locks y RPO/RTO sostenido siguen en T34–T37.

- Política y simulación: [retention-policy.md](retention-policy.md).
- Runbook y gates: [runbook-r2.md](runbook-r2.md).
- Evidencia consolidada: [validation-r2.md](validation-r2.md).
