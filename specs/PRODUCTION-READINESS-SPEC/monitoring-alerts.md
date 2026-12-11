# T05 — Umbrales de monitoreo, alertas y gates

- Fecha: 2026-12-10.
- Tarea: T05 de [task.md](task.md).
- Estado: **PROPUESTA DE UMBRALES SOBRE LA DECISIÓN B APROBADA — sin monitores ni workflows activos**.
- Fuentes: [plan.md](plan.md) §3.7/D12, §6 y §12; [viability-r2.md](viability-r2.md); spec RF18/RF22–RF25 y RNF04–RNF06.
- Autorización: no se crea cuenta, monitor, workflow, secreto ni gasto. Cualquier activación requiere tarea y autorización propias.

## 1. Señales y umbrales propuestos

Los umbrales son puntos de partida; se ajustan después de medir en T35/T37/T45. No se presentan como SLA.

| Señal | Fuente | Frecuencia | Warning | Crítico | Acción |
|---|---|---|---|---|---|
| API `/ready` | ops-check/Railway/UptimeRobot | 5 min (UptimeRobot always-on) / 60 min (ops-check) | 2 fallos consecutivos | 3 fallos consecutivos o 15 min | Investigar API/DB; no reiniciar a ciegas |
| Liveness `/health` | ops-check/dashboard | 5 min | N/A por diseño | Proceso HTTP sin respuesta | Revisar servicio; no confundir con DB |
| Worker heartbeat | logs JSON | 5 min | Sin heartbeat >10 min | Sin heartbeat >15 min | Revisar worker/cola; no ocultar fallo |
| Backlog oldest due | logs/cola | 5 min | >60 s | >5 min | Revisar worker/DB; medir retraso de correo/expiración |
| Jobs/outbox `FAILED` | logs/cola | 5 min | >0 | >5 o fallo repetido >15 min | Investigar; no reintentar a ciegas |
| Frescura de backup | manifest/R2 | cada ejecución + horario | Último válido ≥20 h | ≥24 h | Retry ≤30 min; alerta inmediata si falla; conservar último válido |
| Fallo de backup | workflow | tras retry | N/A por diseño | Fallo definitivo tras ≤30 min | Alerta inmediata; no avanzar “último éxito” |
| RPO/RTO | T37 | ventana definida | Acercarse a 24 h/4 h | Superar 24 h/4 h | BLOCKED; no declarar cumplimiento |
| PostgreSQL almacenamiento | Railway/volume | horario | ≥70% de 0,5 GB | ≥85% | Revisar crecimiento/backups; no esperar llenado |
| PostgreSQL conexiones | Railway/DB | horario | ≥80% del límite observado | ≥95% o errores de pool | Revisar pool/consultas; no aumentar sin medir |
| Reinicios de servicio | Railway | horario | Reinicio inesperado | Servicio detenido/repetido | Revisar logs/despliegue; no asumir HA |
| R2 almacenamiento | R2 console | horario | ≥70% de 10 GB | ≥85% | Revisar retención/objetos; presentar costo si excede |
| R2 operaciones | R2 console | horario | ≥70% de cuota | ≥85% | Revisar scans/uploads; no subir plan sin aprobación |
| Cloudinary créditos | Cloudinary console | horario/diario | ≥70% | ≥85% | Revisar imágenes/limpieza; no upgrade automático |
| Brevo cuota | Brevo console | diario | ≥70% de cuota confirmada | ≥85% | Confirmar cuota real P06; no inventar límite |
| GitHub Actions | GitHub billing | diario | ≥70% del crédito | ≥85% | Revisar minutos; el backup B + ops-check comparte USD 12 |
| Railway uso/crédito | Railway billing | diario | ≥70% del presupuesto | ≥85% | Detener/pedir autorización antes de exceder |
| Cloudflare Worker requests | Workers Analytics | horario | ≥70% de 100k/día | ≥85% | Revisar tráfico; no activar plan pagado sin costos |
| Gasto total | facturación | semanal/diario | ≥70% del presupuesto aprobado | ≥85% | Pausar acciones no esenciales; pedir autorización |

## 2. Reglas de alerta

- **Backup B aprobado:** cada 12 h, retry ≤30 min; alerta inmediata si falla el intento y sus reintentos; warning a 20 h y crítico a 24 h de antigüedad del último válido.
- **Nunca** se marca un backup como exitoso sin objeto verificado y manifest/checksum; un fallo no avanza la frescura.
- **RPO 24 h / RTO 4 h** son objetivos; T37 mide cumplimiento sostenido. Una restauración puntual T36 no acredita RPO/RTO continuo.
- **Worker:** el heartbeat faltante no se compensa con el health HTTP; `/health` no prueba worker ni DB.
- **API:** `/ready` es readiness de despliegue; Railway no es monitor continuo. UptimeRobot Free solo se activa con API always-on y autorización; nunca durante pruebas Railway Free para no despertar el servicio.
- **Runner:** ops-check horario y backup consumen GitHub Actions; el presupuesto B + ops-check ≈USD 8,22/mes con dump de 100 MB y repo privado, antes de otro CI (3,60 de backup + 0,30 de egress + 4,32 de ops-check). Si el repo es público, los minutos estándar son gratis. Confirmar la cuota real del plan; los USD 12 son la referencia del plan aprobado.
- **Alertas sin datos sensibles:** no incluir tokens, cookies, NIP, emails completos, payloads, URLs con credenciales ni secretos. Solo servicio, señal, umbral, estado y timestamp.

## 3. Destinatarios y responsables

- Responsable principal y suplente: **por designar** (P09); no se inventan nombres.
- Canal propuesto: notificación GitHub + correo operativo; UptimeRobot solo si se aprueba always-on.
- Cada alerta debe indicar severidad, servicio, primera/última observación y enlace saneado al runbook.
- Silenciar una alerta requiere motivo, duración y aprobación; no se silencia para hacer pasar una prueba.

## 4. Gates de actividad

| Gate | Default | Requisito para activar |
|---|---|---|
| `BACKUP_ENABLED` | `false` | T26/T27 aprobados, R2 QA, secretos protegidos, presupuesto aceptado |
| `OPS_MONITORING_ENABLED` | `false` | T28 implementado, destinatarios y umbrales aceptados |
| UptimeRobot | No creado | API always-on, cuenta/destino y alert recipients autorizados (T46) |
| Schedule de backup | Off | Cadencia B aprobada y workflow probado en QA |
| R2 locks/lifecycle | No aplicado | T26/T34 con bucket QA y credenciales administrativas separadas |
| Gasto/upgrade | No autorizado | Costo medido y aprobación explícita antes de cargos |

## 5. Fuentes de observación

- GitHub Actions: estado de runs, retries, duración y freshness marker.
- Railway: estado/restarts, métricas, logs, volumen y consumo.
- Cloudflare Workers: requests, errores y cuotas; R2: almacenamiento/operaciones.
- Cloudinary/Brevo: cuotas reales; Brevo pendiente de confirmar P06.
- PostgreSQL: almacenamiento, conexiones/pool y errores saneados.
- `validation-r2.md`: evidencia de T35/T37/T45; no se rellena como éxito por configuración documental.

## 6. Límites

- Los umbrales no son SLA ni garantía de disponibilidad.
- No se activa ningún monitor durante Railway Free; el healthcheck de despliegue no es monitoreo continuo.
- No se crean workflows, cuentas, secretos ni recursos en T05.
- La aprobación de esta tabla no autoriza gastos, upgrades ni despliegues.
