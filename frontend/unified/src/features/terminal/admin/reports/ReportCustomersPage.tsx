import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
import { formatMxnCents } from '../../../../shared/utils/money';
import {
  BUSINESS_TIME_ZONE,
  PERIOD_OPTIONS,
  createCustomPeriod,
  createPresetPeriod,
  defaultPeriod,
  formatInteger,
  type PeriodPreset,
  type PeriodRange,
} from '../dashboard/periods';
import {
  buildCustomersReportQuery,
  formatExecutiveReportError,
  getCustomersReport,
  type CustomersReportData,
  type CustomersReportParams,
  type ReportMethod,
  type ReportSource,
} from './reportsApi';
import { SectionExportButtons } from './SectionExportButtons';

type CustomerTypeFilter = '' | 'registered' | 'guest';
type SourceFilter = '' | ReportSource;
type MethodFilter = '' | ReportMethod;

function formatDateTimeLocal(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function formatPesos(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function ReportCustomersPage({ now = () => new Date() }: { now?: () => Date } = {}) {
  const [period, setPeriod] = useState<PeriodRange>(() => defaultPeriod(now()));
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [filterError, setFilterError] = useState<string | null>(null);

  const [customerType, setCustomerType] = useState<CustomerTypeFilter>('');
  const [source, setSource] = useState<SourceFilter>('');
  const [method, setMethod] = useState<MethodFilter>('');
  const [search, setSearch] = useState('');
  const [refresh, setRefresh] = useState(0);

  const [data, setData] = useState<CustomersReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqRef = useRef(0);

  const params = useMemo<CustomersReportParams>(
    () => ({
      from: period.from,
      to: period.to,
      ...(customerType ? { customerType } : {}),
      ...(source ? { source } : {}),
      ...(method ? { method } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    }),
    [period.from, period.to, customerType, source, method, search],
  );

  useEffect(() => {
    const id = reqRef.current + 1;
    reqRef.current = id;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getCustomersReport(params, controller.signal)
      .then((res) => {
        if (reqRef.current === id && !controller.signal.aborted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (reqRef.current === id && !controller.signal.aborted) {
          setError(formatExecutiveReportError(err));
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [params, refresh]);

  function handlePreset(preset: Exclude<PeriodPreset, 'custom'>) {
    setPeriod(createPresetPeriod(preset, now()));
    setFilterError(null);
  }

  function handleCustomSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      setPeriod(createCustomPeriod(customStart, customEnd));
      setFilterError(null);
    } catch (err) {
      setFilterError(err instanceof Error ? err.message : 'Rango inválido.');
    }
  }

  const topCustomersChart = useMemo(() => {
    if (!data) return [];
    return data.ranking.slice(0, 8).map((c) => ({
      name: c.customerName.length > 18 ? `${c.customerName.slice(0, 17)}…` : c.customerName,
      importe: Number(c.totalCents) / 100,
      ordenes: Number(c.ordersCount),
    }));
  }, [data]);

  const segmentPie = useMemo(() => {
    if (!data) return [];
    return [
      { name: 'Registrados', value: Number(data.summary.registeredTotalCents) / 100 },
      { name: 'Invitados / Mostrador', value: Number(data.summary.guestTotalCents) / 100 },
    ].filter((x) => x.value > 0);
  }, [data]);

  const dailyChart = useMemo(() => {
    if (!data) return [];
    return data.dailyActivity.map((d) => ({
      day: d.day.slice(5),
      activos: Number(d.activeCustomers),
      nuevos: Number(d.newRegistrations),
    }));
  }, [data]);

  const exportQuery = useMemo(() => buildCustomersReportQuery(params), [params]);

  return (
    <section className="admin-panel report-section-panel" aria-labelledby="report-customers-title">
      <header className="report-section-header">
        <div>
          <p className="report-section-eyebrow">Analítica de clientes</p>
          <h2 id="report-customers-title">Reporte de Clientes</h2>
          <p className="report-section-help">
            Consumo, recurrencia y nuevos registros en el periodo seleccionado.
          </p>
        </div>
        <div className="report-export-actions">
          <button type="button" className="report-export-btn" onClick={() => setRefresh((v) => v + 1)} disabled={loading}>
            {loading ? 'Consultando…' : 'Actualizar'}
          </button>
          <SectionExportButtons
            pdfEndpoint="/admin/reports/customers/export.pdf"
            xlsxEndpoint="/admin/reports/customers/export.xlsx"
            query={exportQuery}
            fallbackBase="reporte-clientes"
          />
        </div>
      </header>

      <form className="dashboard-filters" onSubmit={handleCustomSubmit}>
        <fieldset>
          <legend>Periodo</legend>
          <div className="dashboard-presets">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={period.preset === opt.id}
                onClick={() => handlePreset(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="dashboard-custom">
          <label>
            Desde
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} required />
          </label>
          <label>
            Hasta
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} required />
          </label>
          <button type="submit">Aplicar rango</button>
        </div>

        <div className="report-filters-row">
          <label>
            Tipo de cliente
            <select value={customerType} onChange={(e) => setCustomerType(e.target.value as CustomerTypeFilter)}>
              <option value="">Todos</option>
              <option value="registered">Registrados</option>
              <option value="guest">Invitados / Mostrador</option>
            </select>
          </label>
          <label>
            Canal de venta
            <select value={source} onChange={(e) => setSource(e.target.value as SourceFilter)}>
              <option value="">Todos</option>
              <option value="CASHIER">Caja (POS)</option>
              <option value="MOBILE">App Móvil</option>
            </select>
          </label>
          <label>
            Método de pago
            <select value={method} onChange={(e) => setMethod(e.target.value as MethodFilter)}>
              <option value="">Todos</option>
              <option value="CASH">Efectivo</option>
              <option value="STRIPE">Tarjeta</option>
            </select>
          </label>
          <label>
            Buscar cliente
            <input
              type="search"
              placeholder="Nombre o número de cliente…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <p className="dashboard-period-label">
          <strong>{period.label}</strong>
        </p>
        {filterError && <p role="alert">{filterError}</p>}
      </form>

      {error && (
        <div role="alert" className="dashboard-error">
          <p>{error}</p>
          <button type="button" onClick={() => setRefresh((v) => v + 1)}>Reintentar</button>
        </div>
      )}

      {loading && !data && <p role="status">Consultando reporte de clientes…</p>}

      {data && (
        <>
          <dl className="dashboard-cards">
            <div className="dashboard-card">
              <dt>Clientes activos</dt>
              <dd>
                {formatInteger(data.summary.activeCustomersInPeriod)}
                <span className="dashboard-comparison">
                  Base registrada: {formatInteger(data.summary.totalRegisteredCustomers)}
                </span>
              </dd>
            </div>
            <div className="dashboard-card">
              <dt>Nuevos registros</dt>
              <dd>
                {formatInteger(data.summary.newCustomersInPeriod)}
                <span className="dashboard-comparison">Altas en el periodo</span>
              </dd>
            </div>
            <div className="dashboard-card">
              <dt>Tasa de recompra</dt>
              <dd>
                {data.summary.repeatRatePercent}%
                <span className="dashboard-comparison">
                  {formatInteger(data.summary.repeatCustomersInPeriod)} recurrentes
                </span>
              </dd>
            </div>
            <div className="dashboard-card">
              <dt>Consumo promedio</dt>
              <dd>
                {formatMxnCents(data.summary.averageCustomerSpendCents)}
                <span className="dashboard-comparison">Por cliente activo</span>
              </dd>
            </div>
          </dl>

          <div className="report-charts-grid">
            <figure className="admin-chart-frame">
              <figcaption className="admin-chart-heading">
                <span className="admin-chart-title">Top clientes por consumo</span>
                <span className="admin-chart-description">Importe total facturado (MXN).</span>
              </figcaption>
              {topCustomersChart.length === 0 ? (
                <p className="admin-chart-empty">Sin compras registradas en el periodo.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={topCustomersChart} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11, fill: '#0f172a' }} />
                    <Tooltip formatter={(val: unknown) => [formatPesos(Number(val ?? 0)), 'Consumo']} />
                    <Bar dataKey="importe" fill="#2563eb" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </figure>

            <figure className="admin-chart-frame">
              <figcaption className="admin-chart-heading">
                <span className="admin-chart-title">Registrados vs Invitados</span>
                <span className="admin-chart-description">Participación por importe del periodo.</span>
              </figcaption>
              {segmentPie.length === 0 ? (
                <p className="admin-chart-empty">Sin ventas en el periodo.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={segmentPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80}>
                      <Cell fill="#2563eb" />
                      <Cell fill="#0f766e" />
                    </Pie>
                    <Tooltip formatter={(val: unknown) => formatPesos(Number(val ?? 0))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </figure>

            <figure className="admin-chart-frame report-chart-wide">
              <figcaption className="admin-chart-heading">
                <span className="admin-chart-title">Actividad diaria de clientes</span>
                <span className="admin-chart-description">Clientes activos y nuevos registros por día.</span>
              </figcaption>
              {dailyChart.length === 0 ? (
                <p className="admin-chart-empty">Sin actividad diaria en el rango.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={dailyChart} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="activos" name="Clientes activos" stroke="#2563eb" fill="#dbeafe" />
                    <Area type="monotone" dataKey="nuevos" name="Nuevos registros" stroke="#0f766e" fill="#ccfbf1" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </figure>
          </div>

          <div className="report-table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>No. Cliente</th>
                  <th>Tipo</th>
                  <th>Método pref.</th>
                  <th className="num">Órdenes</th>
                  <th className="num">Unidades</th>
                  <th className="num">Total gastado</th>
                  <th>Última compra</th>
                </tr>
              </thead>
              <tbody>
                {data.ranking.length === 0 ? (
                  <tr>
                    <td colSpan={8}>No hay registros de consumo con los filtros actuales.</td>
                  </tr>
                ) : (
                  data.ranking.map((c, idx) => (
                    <tr key={`${c.customerId ?? 'guest'}-${c.customerName}-${idx}`}>
                      <td><strong>{c.customerName}</strong></td>
                      <td>{c.customerNumber ?? '—'}</td>
                      <td>{c.customerType === 'registered' ? 'Registrado' : 'Invitado'}</td>
                      <td>{c.preferredMethod}</td>
                      <td className="num">{formatInteger(c.ordersCount)}</td>
                      <td className="num">{formatInteger(c.unitsSold)}</td>
                      <td className="num"><strong>{formatMxnCents(c.totalCents)}</strong></td>
                      <td>{formatDateTimeLocal(c.lastOrderAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
