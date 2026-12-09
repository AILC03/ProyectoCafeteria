import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatearMonedaMXN,
  formatearNumero,
  type FilaEnriquecida,
  type OpcionGraficaDef,
  type SliceGrafica,
  type TipoReporte,
} from './reportesConfig';

interface ReportesGraficasProps {
  tipoReporte: TipoReporte;
  filas: FilaEnriquecida[];
  graficaDef: OpcionGraficaDef;
  slices: SliceGrafica[];
  mostrarMontoEnDesglose: boolean;
}

function toLocalDayKey(iso: unknown): string {
  if (!iso) return '';
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export const ReportesGraficas: React.FC<ReportesGraficasProps> = ({
  tipoReporte,
  filas,
  graficaDef,
  slices,
  mostrarMontoEnDesglose,
}) => {
  // 1. Ventas: serie diaria + horas pico
  const ventasSerieDiaria = useMemo(() => {
    if (tipoReporte !== 'ventas') return [];
    const map = new Map<string, { day: string; importe: number; tickets: number }>();
    for (const r of filas) {
      const key = toLocalDayKey(r.soldAt);
      if (!key) continue;
      const cur = map.get(key) || { day: key.slice(5), importe: 0, tickets: 0 };
      cur.importe += Number(r.importePesos || 0);
      cur.tickets += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [tipoReporte, filas]);

  const ventasPorHora = useMemo(() => {
    if (tipoReporte !== 'ventas') return [];
    const buckets = Array.from({ length: 24 }, (_, h) => ({
      hora: `${String(h).padStart(2, '0')}:00`,
      importe: 0,
      tickets: 0,
    }));
    for (const r of filas) {
      const h = Number(r.hora ?? -1);
      if (h >= 0 && h < 24) {
        buckets[h]!.importe += Number(r.importePesos || 0);
        buckets[h]!.tickets += 1;
      }
    }
    return buckets.filter((b) => b.importe > 0 || b.tickets > 0);
  }, [tipoReporte, filas]);

  // 2. Productos: Top 8 por importe
  const topProductos = useMemo(() => {
    if (tipoReporte !== 'productos') return [];
    return [...filas]
      .filter((r) => Number(r.importeVendido || 0) > 0)
      .sort((a, b) => Number(b.importeVendido || 0) - Number(a.importeVendido || 0))
      .slice(0, 8)
      .map((r) => {
        const name = String(r.name ?? '');
        return {
          name: name.length > 20 ? `${name.slice(0, 19)}…` : name,
          importe: Number(r.importeVendido || 0),
          unidades: Number(r.unidadesVendidas || 0),
        };
      });
  }, [tipoReporte, filas]);

  // 3. Categorías: Barras comparativas
  const categoriasBarras = useMemo(() => {
    if (tipoReporte !== 'categorias') return [];
    return [...filas]
      .sort((a, b) => Number(b.importeVendido || 0) - Number(a.importeVendido || 0))
      .slice(0, 10)
      .map((r) => ({
        name: String(r.name ?? ''),
        importe: Number(r.importeVendido || 0),
        unidades: Number(r.unidadesVendidas || 0),
      }));
  }, [tipoReporte, filas]);

  // 4. Pedidos: Tendencia diaria + Canal
  const pedidosSerieDiaria = useMemo(() => {
    if (tipoReporte !== 'pedidos') return [];
    const map = new Map<string, { day: string; pedidos: number; importe: number }>();
    for (const r of filas) {
      const key = toLocalDayKey(r.createdAt);
      if (!key) continue;
      const cur = map.get(key) || { day: key.slice(5), pedidos: 0, importe: 0 };
      cur.pedidos += 1;
      cur.importe += Number(r.importePesos || 0);
      map.set(key, cur);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [tipoReporte, filas]);

  const pedidosPorCanal = useMemo(() => {
    if (tipoReporte !== 'pedidos') return [];
    const map = new Map<string, { canal: string; efectivo: number; tarjeta: number }>();
    for (const r of filas) {
      const canal = String(r.sourceLabel ?? 'Caja');
      const cur = map.get(canal) || { canal, efectivo: 0, tarjeta: 0 };
      if (r.paymentMethod === 'CASH') cur.efectivo += 1;
      else cur.tarjeta += 1;
      map.set(canal, cur);
    }
    return Array.from(map.values());
  }, [tipoReporte, filas]);

  // 5. Clientes: Top 8 por consumo
  const topClientes = useMemo(() => {
    if (tipoReporte !== 'clientes') return [];
    return [...filas]
      .filter((r) => Number(r.gastoPeriodo || 0) > 0)
      .sort((a, b) => Number(b.gastoPeriodo || 0) - Number(a.gastoPeriodo || 0))
      .slice(0, 8)
      .map((r) => {
        const name = String(r.name ?? '');
        return {
          name: name.length > 20 ? `${name.slice(0, 19)}…` : name,
          consumo: Number(r.gastoPeriodo || 0),
          ordenes: Number(r.ordenesPeriodo || 0),
        };
      });
  }, [tipoReporte, filas]);

  // 6. Caja: Esperado vs Contado
  const cajaSesiones = useMemo(() => {
    if (tipoReporte !== 'caja') return [];
    return filas.slice(0, 10).map((r) => ({
      sesion: `#${r.id} ${String(r.employeeName ?? '').split(' ')[0]}`,
      esperado: Number(r.esperadoPesos || 0),
      contado: Number(r.contadoPesos || 0),
    }));
  }, [tipoReporte, filas]);

  // 7. Personal: Efectivo vs Tarjeta apilado
  const personalCobros = useMemo(() => {
    if (tipoReporte !== 'personal') return [];
    return [...filas]
      .filter((r) => Number(r.totalCobrado || 0) > 0)
      .sort((a, b) => Number(b.totalCobrado || 0) - Number(a.totalCobrado || 0))
      .slice(0, 10)
      .map((r) => ({
        name: String(r.name ?? '').split(' ')[0] ?? String(r.name ?? ''),
        efectivo: Number(r.efectivoPesos || 0),
        tarjeta: Number(r.tarjetaPesos || 0),
      }));
  }, [tipoReporte, filas]);

  return (
    <div className="rep-charts-grid">
      {/* Gráficas específicas por tipo de reporte */}
      {tipoReporte === 'ventas' && (
        <>
          <figure className="admin-chart-frame rep-chart-wide">
            <figcaption className="admin-chart-heading">
              <span className="admin-chart-title">Evolución diaria de ventas</span>
              <span className="admin-chart-description">
                Importe bruto (MXN) acumulado por día según los filtros aplicados.
              </span>
            </figcaption>
            {ventasSerieDiaria.length === 0 ? (
              <p className="admin-chart-empty">Sin datos diarios para graficar.</p>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={ventasSerieDiaria} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="repSalesArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => `$${v}`} />
                  <Tooltip formatter={(val: unknown) => [formatearMonedaMXN(Number(val ?? 0)), 'Importe']} />
                  <Area type="monotone" dataKey="importe" stroke="#2563eb" strokeWidth={2.2} fill="url(#repSalesArea)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </figure>

          <figure className="admin-chart-frame">
            <figcaption className="admin-chart-heading">
              <span className="admin-chart-title">Horas pico de venta</span>
              <span className="admin-chart-description">Distribución de ingresos por hora del día.</span>
            </figcaption>
            {ventasPorHora.length === 0 ? (
              <p className="admin-chart-empty">Sin datos horarios para graficar.</p>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={ventasPorHora} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="hora" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => `$${v}`} />
                  <Tooltip formatter={(val: unknown) => [formatearMonedaMXN(Number(val ?? 0)), 'Importe']} />
                  <Bar dataKey="importe" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </figure>
        </>
      )}

      {tipoReporte === 'productos' && (
        <figure className="admin-chart-frame">
          <figcaption className="admin-chart-heading">
            <span className="admin-chart-title">Top productos por importe</span>
            <span className="admin-chart-description">Productos con mayor ingreso generado en el periodo.</span>
          </figcaption>
          {topProductos.length === 0 ? (
            <p className="admin-chart-empty">Sin ventas de productos para graficar.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={topProductos} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#0f172a' }} />
                <Tooltip formatter={(val: unknown) => [formatearMonedaMXN(Number(val ?? 0)), 'Importe']} />
                <Bar dataKey="importe" fill="#2563eb" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </figure>
      )}

      {tipoReporte === 'categorias' && (
        <figure className="admin-chart-frame">
          <figcaption className="admin-chart-heading">
            <span className="admin-chart-title">Importe por categoría</span>
            <span className="admin-chart-description">Comparativa de facturación entre categorías.</span>
          </figcaption>
          {categoriasBarras.length === 0 ? (
            <p className="admin-chart-empty">Sin categorías para graficar.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={categoriasBarras} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip formatter={(val: unknown) => [formatearMonedaMXN(Number(val ?? 0)), 'Importe']} />
                <Bar dataKey="importe" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </figure>
      )}

      {tipoReporte === 'pedidos' && (
        <>
          <figure className="admin-chart-frame rep-chart-wide">
            <figcaption className="admin-chart-heading">
              <span className="admin-chart-title">Tendencia diaria de pedidos</span>
              <span className="admin-chart-description">Cantidad de órdenes creadas por día.</span>
            </figcaption>
            {pedidosSerieDiaria.length === 0 ? (
              <p className="admin-chart-empty">Sin datos diarios para graficar.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={pedidosSerieDiaria} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip formatter={(val: unknown) => [formatearNumero(Number(val ?? 0)), 'Pedidos']} />
                  <Area type="monotone" dataKey="pedidos" stroke="#0f766e" fill="#ccfbf1" strokeWidth={2.2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </figure>

          <figure className="admin-chart-frame">
            <figcaption className="admin-chart-heading">
              <span className="admin-chart-title">Pedidos por canal y método</span>
              <span className="admin-chart-description">Efectivo vs Tarjeta en Caja y App Móvil.</span>
            </figcaption>
            {pedidosPorCanal.length === 0 ? (
              <p className="admin-chart-empty">Sin datos por canal.</p>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={pedidosPorCanal} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="canal" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="efectivo" name="Efectivo" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="tarjeta" name="Tarjeta" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </figure>
        </>
      )}

      {tipoReporte === 'clientes' && (
        <figure className="admin-chart-frame">
          <figcaption className="admin-chart-heading">
            <span className="admin-chart-title">Top clientes por consumo</span>
            <span className="admin-chart-description">Clientes con mayor gasto acumulado en el periodo.</span>
          </figcaption>
          {topClientes.length === 0 ? (
            <p className="admin-chart-empty">Sin consumos de clientes en el periodo.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={topClientes} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: '#0f172a' }} />
                <Tooltip formatter={(val: unknown) => [formatearMonedaMXN(Number(val ?? 0)), 'Consumo']} />
                <Bar dataKey="consumo" fill="#2563eb" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </figure>
      )}

      {tipoReporte === 'caja' && (
        <figure className="admin-chart-frame">
          <figcaption className="admin-chart-heading">
            <span className="admin-chart-title">Efectivo esperado vs contado</span>
            <span className="admin-chart-description">Comparativa de las últimas sesiones filtradas (MXN).</span>
          </figcaption>
          {cajaSesiones.length === 0 ? (
            <p className="admin-chart-empty">Sin sesiones de caja para graficar.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={cajaSesiones} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="sesion" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip formatter={(val: unknown) => formatearMonedaMXN(Number(val ?? 0))} />
                <Legend />
                <Bar dataKey="esperado" name="Esperado" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="contado" name="Contado" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </figure>
      )}

      {tipoReporte === 'personal' && (
        <figure className="admin-chart-frame">
          <figcaption className="admin-chart-heading">
            <span className="admin-chart-title">Cobros por cajero y método</span>
            <span className="admin-chart-description">Desglose apilado de efectivo y tarjeta cobrado.</span>
          </figcaption>
          {personalCobros.length === 0 ? (
            <p className="admin-chart-empty">Sin cobros registrados para el personal.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={personalCobros} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v: number) => `$${v}`} />
                <Tooltip formatter={(val: unknown) => formatearMonedaMXN(Number(val ?? 0))} />
                <Legend />
                <Bar dataKey="efectivo" name="Efectivo" stackId="a" fill="#0f766e" />
                <Bar dataKey="tarjeta" name="Tarjeta" stackId="a" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </figure>
      )}

      {/* Gráfica de dona + tabla de desglose (dinámica según "Gráfica por") */}
      <figure className="admin-chart-frame">
        <figcaption className="admin-chart-heading">
          <span className="admin-chart-title">Resumen — {graficaDef.label}</span>
          <span className="admin-chart-description">Participación Top 6 y desglose exacto.</span>
        </figcaption>
        <div className="rep-summary-grid">
          <div className="rep-pie-wrap">
            {slices.length === 0 ? (
              <div className="rep-pie-empty">Sin valores para graficar.</div>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={slices}
                    dataKey="valor"
                    nameKey="nombre"
                    cx="50%"
                    cy="46%"
                    innerRadius={44}
                    outerRadius={78}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    isAnimationActive={false}
                  >
                    {slices.map((s) => (
                      <Cell key={s.nombre} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [
                      graficaDef.medida === 'monto' || graficaDef.medida === 'cantidad_y_monto'
                        ? formatearMonedaMXN(Number(val || 0))
                        : formatearNumero(Number(val ?? 0)),
                      String(name ?? ''),
                    ]}
                  />
                  <Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="rep-table-scroll">
            <table className="rep-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th className="num">Cant.</th>
                  <th className="num">%</th>
                  {mostrarMontoEnDesglose && <th className="num">Monto</th>}
                </tr>
              </thead>
              <tbody>
                {slices.map((s) => (
                  <tr key={s.nombre}>
                    <td>
                      <span className="rep-legend-dot-row">
                        <span className="rep-legend-dot" style={{ backgroundColor: s.color }} />
                        <span>{s.nombre}</span>
                      </span>
                    </td>
                    <td className="num">{s.cantidad}</td>
                    <td className="num rep-pct">{s.porcentaje.toFixed(1)}%</td>
                    {mostrarMontoEnDesglose && (
                      <td className="num">
                        <strong>{formatearMonedaMXN(s.monto || 0)}</strong>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </figure>
    </div>
  );
};
