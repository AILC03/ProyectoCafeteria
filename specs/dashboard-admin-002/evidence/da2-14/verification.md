# DA2-14 — Verificación live y Electron

- Fecha: 2026-11-28.
- Alcance: conciliación del dashboard DA-002 contra backend real de ensayo y PostgreSQL local autorizado, más verificación Electron.
- Diferencia clave: esta evidencia **sí** usa API real; no usa mocks ni interceptores de red. No acredita producción ni aceptación humana.

## Entorno ejecutado

- PostgreSQL: contenedor local `cafeteria-local-postgres-1`, base `cafeteria_da_e2_07`.
- Backend de ensayo: proceso temporal en `localhost:3100` apuntando a esa base; no se modificó `ProyectoCafeteria`.
- Vite: `localhost:5173` con proxy temporal a `localhost:3100`.
- Manifiesto temporal externo: `C:\Users\angel\AppData\Local\Temp\opencode\da-e2-14\da214-manifest.json`; no se versiona y no se imprimen credenciales.
- Oráculo de totales, ranking y categorías: consultas SQL de solo lectura contra el dataset; no se usó la respuesta del endpoint como oráculo.
- Datos principales: `2026-11-24T08:00:00.000Z` a `2026-11-25T08:00:00.000Z`.
  - Resumen: 143600 centavos, 7 tickets, 29 unidades, efectivo 49000, tarjeta 94600.
  - Ranking top 5: IDs 1..5 con totales 65000/36000/10000/22500/10000.
  - Categorías: denominador 29 unidades / 143600 centavos.

## Comandos ejecutados

Desde `frontend/unified/`:

```powershell
$env:E2E_LIVE = '1'
$env:E2E_LIVE_MANIFEST = '<ruta-absoluta-al-manifiesto-da214>'
npm.cmd run test:e2e:live -- dashboard-da2-acceptance.spec.ts
```

Resultado: **6/6 pruebas aprobadas**.

También se ejecutó la matriz V-FE completa:

| Comando | Resultado |
| --- | --- |
| `npm.cmd run lint` | OK |
| `npm.cmd run typecheck` | OK |
| `npm.cmd run test` | 895 pruebas / 70 archivos |
| `npm.cmd run test:e2e` | 124/124 |
| `npm.cmd run build` | OK |

## Cobertura live

| Criterio | Evidencia ejecutada |
| --- | --- |
| Resumen y gráficas contra DTO/SQL | Inicio: totales, tickets, unidades y mezcla de pago contra oráculo SQL; cuatro gráficas visibles. |
| Filtros persistentes | `method=CASH` en URL, recarga y resumen CASH real. |
| Aislamiento de caja | `/cash-sessions/current` conserva el mismo `id` antes/después del cambio de periodo. |
| Analítica de Ventas | Selector importe/tickets/unidades, tabla plegada de 24 intervalos, cambio a día con una fila, totales conciliados. |
| Historial y ticket | 7 ventas en el periodo, ticket reimpreso sin solicitudes de escritura. |
| Productos | Ranking top 5 contra oráculo SQL; Sin movimiento con tabla y universo del backend. |
| Categorías | Participación contra denominador, IDs, nombres y totales del oráculo SQL. |
| CSV | Ventas en rango amplio con más de una página visible; cuatro exportaciones analíticas descargadas. |
| Permisos | ADMINISTRADOR 200; CAJERO y PREPARACIÓN 403; anónimo 401. |
| Electron | `/terminal` carga con `terminalOnly`, sin `require`, y la navegación administrativa real funciona tras login. |

## Limitaciones registradas

- Dataset local sintético/autorizado, no producción.
- No se indujeron 429/503, DTO inválido live, expiración/refresh ni caos; siguen cubiertos por suites simuladas.
- La suite live histórica de E1/E2 sigue apuntando a superficies previas a DA-002 y no forma parte de esta corrida; DA2-14 ejecuta su propia suite.
- El manifiesto y las credenciales QA son externos y no se versionan.
- `electron:dev` se verificó con el wrapper y el backend de ensayo; no se empaquetó ni desplegó.
- Revisión independiente y aceptación humana: **pendientes**. Esta evidencia no las sustituye.
