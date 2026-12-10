# Tarea: STORE-HOURS-01 — Horario y pausa de pedidos

- Responsable: IA por encargo explícito de Ángel, 2026-12-10.
- Revisor humano: Ángel; coordinación de contrato con Enrique antes de integrar.
- Rama base: dev. Se conservan los cambios previos de Pedidos ya comprometidos.
- Estado: implementada y verificada localmente; pendiente revisión humana e integración.

## Objetivo y fuentes

Evitar órdenes nuevas fuera del horario del establecimiento sin cancelar ni perder
órdenes ya creadas. Fuentes: BR-ORD-002/005/010/013, permisos, ADR 0006/0007/0011,
OpenAPI 0.18.0 y decisión explícita de Ángel del 2026-12-10:

- horario semanal en `America/Tijuana` más pausa administrativa;
- aviso a clientes desde 30 minutos antes del cierre;
- cierre extraordinario inmediato y sin aviso;
- respetar el plazo de 30 minutos de las órdenes ya creadas.

## Alcance y exclusiones

- Incluye: persistencia de horario y pausa, estado público, administración,
  auditoría, bloqueo autoritativo de altas móviles y de caja, aviso y bloqueo
  preventivo en cliente, configuración administrativa y pruebas.
- No incluye: cancelar, reembolsar o reprogramar órdenes; cerrar caja
  automáticamente; notificaciones push/SMS/correo; horarios por sucursal;
  inventario, feriados automáticos ni Stripe real.
- Preserva: estados, idempotencia, locks, plazos, QR, cobro y preparación.

## Criterios de aceptación y trazabilidad

| ID    | Requisito y fuente                                   | Implementación                                                     | Prueba / evidencia                                       |
| ----- | ---------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------- |
| CA-01 | Horario semanal local y 24:00; BR-ORD-013            | `store.schedule.ts`, `store_hours`, validación Zod                 | Unitarias de ventana, cierre, medianoche y validación    |
| CA-02 | Aviso de 30 min solo por horario, sin aviso en pausa | `evaluateStoreStatus`, `storeStatusMessage`                        | Unitarias CLOSING_SOON/PAUSED y componente de cliente    |
| CA-03 | Bloqueo autoritativo de altas nuevas                 | `OrdersService.create` + `storeAcceptance` con lock compartido     | Integración: 409 STORE_CLOSED y replay idempotente 201   |
| CA-04 | Órdenes ya creadas conservan plazo y cobro           | Sin cambios en expiración/cobro; replay previo a la comprobación   | Integración de replay; regresión de órdenes/caja         |
| CA-05 | Configuración solo ADMINISTRADOR, CSRF y auditoría   | `store.routes/service/repository`                                  | Integración HTTP y pruebas existentes de sesión/permisos |
| CA-06 | Frontend informa y bloquea sin ser autoridad         | `StoreStatusProvider`, aviso de catálogo/carrito, `AdminStorePage` | 951 pruebas frontend y revisión visual pendiente         |

## Plan e impacto

- API: cuatro rutas aditivas; OpenAPI 0.18.0. Un 409 nuevo `STORE_CLOSED`.
- BD: migración `20261210_store_hours`, tablas `store_settings` y `store_hours`.
  Inicializa 24/7 para no cambiar el comportamiento hasta configurar.
- Seguridad: configuración y pausa con sesión ADMINISTRADOR, Origin, CSRF y
  auditoría; estado público sin datos personales.
- Operación: el cierre no cierra la caja; el personal debe resolver pendientes
  dentro de su plazo o hasta que venzan.

## Evidencia de entrega

- Backend: `npm run typecheck`, `npm run lint`, `npm run build`,
  `npm run api:validate` y `npm run format:check` correctos.
- Backend unitarias: `npm test` — 228 aprobadas, 233 integraciones omitidas por
  diseño (se ejecutaron aparte).
- Backend integración aislada: `npm run test:integration` — 233 aprobadas en 12
  archivos, incluida la nueva prueba de horario, pausa, replay y restauración.
- Frontend: `npm run typecheck`, `npm run lint` (solo aviso previo en
  `reportesConfig.ts`), `npm test` — 951 aprobadas, y `npm run build` correcto.
- Visual: `npx playwright test -c playwright.visual.config.ts store-hours` — 2
  pruebas aprobadas, axe sin violaciones y capturas de administración y aviso de
  cliente en `frontend/unified/test-results/visual/`.
- Migración `20261210_store_hours` aplicada a la base local Docker de desarrollo;
  no se reseteó ni se modificó evidencia histórica.

