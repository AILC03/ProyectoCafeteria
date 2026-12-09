import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMxnCents } from '../../../../shared/utils/money';
import {
  BUSINESS_TIME_ZONE,
  PERIOD_OPTIONS,
  createCustomPeriod,
  createPresetPeriod,
  defaultPeriod,
  periodQuery,
  type PeriodPreset,
  type PeriodRange,
} from '../dashboard/periods';
import {
  formatAdminOrdersError,
  getAdminOrderDetail,
  getAdminOrderTicket,
  getAdminOrders,
  type AdminOrder,
  type AdminOrderDetail,
  type AdminOrderFilter,
  type AdminOrderMethod,
  type AdminOrderSource,
  type AdminOrderStatus,
  type AdminOrdersPage,
} from './adminOrdersApi';
import { ProtectedTicket } from '../../payment/ProtectedTicket';
import type { Ticket } from '../../payment/paymentApi';
import { PosDialog } from '../../pos/PosDialog';
import { buildOrdersReportQuery } from '../reports/reportsApi';
import { SectionExportButtons } from '../reports/SectionExportButtons';

type StatusFilter = '' | AdminOrderStatus;
type SourceFilter = '' | AdminOrderSource;
type MethodFilter = '' | AdminOrderMethod;

const STATUS_LABEL: Record<AdminOrderStatus, string> = {
  PENDIENTE_PAGO: 'Pendiente de pago',
  EN_PREPARACION: 'En preparación',
  LISTO: 'Listo',
  EXPIRADA: 'Expirada',
};
const SOURCE_LABEL: Record<AdminOrderSource, string> = {
  MOBILE: 'Móvil',
  CASHIER: 'Caja',
};
const METHOD_LABEL: Record<AdminOrderMethod, string> = {
  CASH: 'Efectivo',
  STRIPE: 'Tarjeta',
};

const dateTimeFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'medium',
});

function dateTimeLabel(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

export function AdminOrdersPage({ now = () => new Date() }: { now?: () => Date } = {}) {
  const [period, setPeriod] = useState<PeriodRange>(() => defaultPeriod(now()));
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [source, setSource] = useState<SourceFilter>('');
  const [method, setMethod] = useState<MethodFilter>('');
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState<AdminOrdersPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminOrderDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const request = useRef(0);
  const detailRequest = useRef(0);
  const detailAbort = useRef<AbortController | null>(null);
  const ticketAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = request.current + 1;
    request.current = id;
    const controller = new AbortController();
    detailAbort.current?.abort();
    setLoading(true);
    setError(null);
    setSelected(null);
    setDetailOpen(false);
    setDetailLoading(false);
    setDetailError(null);
    setTicket(null);
    setTicketError(null);
    setTicketLoading(false);
    const filters: AdminOrderFilter = {
      ...(status === '' ? {} : { status }),
      ...(source === '' ? {} : { source }),
      ...(method === '' ? {} : { method }),
    };
    try {
      getAdminOrders(
        { ...period, ...periodQuery(period) },
        filters,
        cursors[index] ?? undefined,
        20,
        controller.signal,
      )
        .then((data) => {
          if (request.current !== id || controller.signal.aborted) return;
          setPage(data);
          setLoading(false);
        })
        .catch((reason: unknown) => {
          if (request.current !== id || controller.signal.aborted) return;
          setError(formatAdminOrdersError(reason));
          setLoading(false);
        });
    } catch (reason) {
      setError(formatAdminOrdersError(reason));
      setLoading(false);
    }
    return () => controller.abort();
  }, [period, status, source, method, cursors, index]);

  useEffect(() => () => detailAbort.current?.abort(), []);
  useEffect(() => () => ticketAbort.current?.abort(), []);

  function resetPaging(): void {
    setCursors([null]);
    setIndex(0);
  }

  function choosePreset(preset: Exclude<PeriodPreset, 'custom'>): void {
    setFilterError(null);
    setPeriod(createPresetPeriod(preset, now()));
    resetPaging();
  }

  function applyCustomPeriod(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    try {
      setPeriod(createCustomPeriod(customStart, customEnd));
      setFilterError(null);
      resetPaging();
    } catch (reason) {
      setFilterError(reason instanceof TypeError ? reason.message : 'El rango no es válido.');
    }
  }

  function changeStatus(value: StatusFilter): void {
    setStatus(value);
    resetPaging();
  }

  function changeSource(value: SourceFilter): void {
    setSource(value);
    resetPaging();
  }

  function changeMethod(value: MethodFilter): void {
    setMethod(value);
    resetPaging();
  }

  function goNext(): void {
    if (page?.nextCursor == null || loading) return;
    setCursors((previous) => [...previous.slice(0, index + 1), page.nextCursor]);
    setIndex((value) => value + 1);
  }

  function goPrevious(): void {
    if (index === 0 || loading) return;
    setIndex((value) => value - 1);
  }

  async function toggleDetail(order: AdminOrder): Promise<void> {
    detailAbort.current?.abort();
    ticketAbort.current?.abort();
    setTicket(null);
    setTicketError(null);
    setTicketLoading(false);
    if (detailOpen && selected?.id === order.id) {
      setDetailOpen(false);
      setSelected(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }
    const id = detailRequest.current + 1;
    detailRequest.current = id;
    const controller = new AbortController();
    detailAbort.current = controller;
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelected(null);
    try {
      const detail = await getAdminOrderDetail(order.id, controller.signal);
      if (detailRequest.current === id && !controller.signal.aborted && detail.id === order.id)
        setSelected(detail);
    } catch (reason) {
      if (detailRequest.current === id && !controller.signal.aborted)
        setDetailError(formatAdminOrdersError(reason));
    } finally {
      if (detailRequest.current === id && !controller.signal.aborted) setDetailLoading(false);
    }
  }

  function closeDetail(): void {
    detailAbort.current?.abort();
    ticketAbort.current?.abort();
    setDetailOpen(false);
    setSelected(null);
    setDetailError(null);
    setDetailLoading(false);
    setTicket(null);
    setTicketError(null);
    setTicketLoading(false);
  }

  async function openTicket(order: AdminOrder): Promise<void> {
    if (ticketLoading) return;
    ticketAbort.current?.abort();
    const controller = new AbortController();
    ticketAbort.current = controller;
    setTicketLoading(true);
    setTicketError(null);
    try {
      const result = await getAdminOrderTicket(order.id, controller.signal);
      if (!controller.signal.aborted) setTicket(result);
    } catch (reason) {
      if (!controller.signal.aborted) setTicketError(formatAdminOrdersError(reason));
    } finally {
      if (!controller.signal.aborted) setTicketLoading(false);
    }
  }

  const exportQuery = useMemo(
    () =>
      buildOrdersReportQuery({
        ...periodQuery(period),
        ...(status === '' ? {} : { status }),
        ...(source === '' ? {} : { source }),
        ...(method === '' ? {} : { method }),
      }),
    [period, status, source, method],
  );

  const statusChartData = useMemo(() => {
    if (!page) return [];
    const counts: Record<AdminOrderStatus, number> = {
      LISTO: 0,
      EN_PREPARACION: 0,
      PENDIENTE_PAGO: 0,
      EXPIRADA: 0,
    };
    for (const o of page.items) counts[o.status] += 1;
    return [
      { name: 'Listo', cantidad: counts.LISTO },
      { name: 'En preparación', cantidad: counts.EN_PREPARACION },
      { name: 'Pendiente pago', cantidad: counts.PENDIENTE_PAGO },
      { name: 'Expirada', cantidad: counts.EXPIRADA },
    ].filter((x) => x.cantidad > 0);
  }, [page]);

  const sourceChartData = useMemo(() => {
    if (!page) return [];
    let mobile = 0;
    let cashier = 0;
    for (const o of page.items) {
      if (o.source === 'MOBILE') mobile += 1;
      else cashier += 1;
    }
    return [
      { name: 'Caja (POS)', value: cashier },
      { name: 'App Móvil', value: mobile },
    ].filter((x) => x.value > 0);
  }, [page]);

  const ordersKpis = useMemo(() => {
    if (!page) return null;
    let ready = 0;
    let prep = 0;
    let expired = 0;
    let totalCents = 0n;
    for (const o of page.items) {
      totalCents += BigInt(o.totalCents);
      if (o.status === 'LISTO') ready += 1;
      else if (o.status === 'EN_PREPARACION') prep += 1;
      else if (o.status === 'EXPIRADA') expired += 1;
    }
    return {
      total: page.items.length,
      ready,
      prep,
      expired,
      totalCents: totalCents.toString(),
    };
  }, [page]);

  return (
    <section className="admin-panel admin-orders report-section-panel" aria-labelledby="admin-orders-title">
      <header className="admin-orders-header report-section-header">
        <div>
          <p className="admin-orders-eyebrow">Supervisión de pedidos</p>
          <h2 id="admin-orders-title">Pedidos</h2>
          <p className="report-section-help">
            Consulta las órdenes del periodo. Esta vista es de solo lectura: no cobra, cancela ni
            modifica estados.
          </p>
        </div>
        <SectionExportButtons
          pdfEndpoint="/admin/reports/orders/export.pdf"
          xlsxEndpoint="/admin/reports/orders/export.xlsx"
          query={exportQuery}
          fallbackBase="reporte-pedidos"
        />
      </header>

      <form
        className="admin-orders-filters"
        aria-label="Filtros del listado de pedidos"
        onSubmit={applyCustomPeriod}
      >
        <fieldset>
          <legend>Periodo por creación</legend>
          <div className="admin-orders-presets">
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={period.preset === option.id ? 'active' : ''}
                aria-pressed={period.preset === option.id}
                onClick={() => choosePreset(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="admin-orders-custom">
            <label>
              Desde
              <input
                type="date"
                value={customStart}
                required
                onChange={(event) => setCustomStart(event.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={customEnd}
                required
                onChange={(event) => setCustomEnd(event.target.value)}
              />
            </label>
            <button type="submit">Aplicar fechas</button>
          </div>
          <p className="admin-orders-period-label" role="status">
            Mostrando: {period.label}
          </p>
          {filterError !== null && <p role="alert">{filterError}</p>}
        </fieldset>

        <label>
          Estado
          <select value={status} onChange={(event) => changeStatus(event.target.value as StatusFilter)}>
            <option value="">Todos</option>
            <option value="PENDIENTE_PAGO">Pendiente de pago</option>
            <option value="EN_PREPARACION">En preparación</option>
            <option value="LISTO">Listo</option>
            <option value="EXPIRADA">Expirada</option>
          </select>
        </label>

        <label>
          Origen
          <select value={source} onChange={(event) => changeSource(event.target.value as SourceFilter)}>
            <option value="">Todos</option>
            <option value="MOBILE">Móvil</option>
            <option value="CASHIER">Caja</option>
          </select>
        </label>

        <label>
          Pago
          <select value={method} onChange={(event) => changeMethod(event.target.value as MethodFilter)}>
            <option value="">Todos</option>
            <option value="CASH">Efectivo</option>
            <option value="STRIPE">Tarjeta</option>
          </select>
        </label>
      </form>

      {loading && <p role="status">Consultando pedidos…</p>}
      {error !== null && <p role="alert">{error}</p>}
      {!loading && error === null && page !== null && page.items.length === 0 && (
        <p role="status">No hay pedidos que coincidan con el periodo y los filtros.</p>
      )}

      {!loading && error === null && page !== null && page.items.length > 0 && (
        <>
          {ordersKpis !== null && (
            <dl className="dashboard-cards" aria-label="Resumen de pedidos visibles">
              <div className="dashboard-card">
                <dt>Pedidos en vista</dt>
                <dd>
                  {ordersKpis.total}
                  <span className="dashboard-comparison">Página actual</span>
                </dd>
              </div>
              <div className="dashboard-card">
                <dt>Listos</dt>
                <dd>
                  {ordersKpis.ready}
                  <span className="dashboard-comparison">Completados</span>
                </dd>
              </div>
              <div className="dashboard-card">
                <dt>En preparación</dt>
                <dd>
                  {ordersKpis.prep}
                  <span className="dashboard-comparison">Expirados: {ordersKpis.expired}</span>
                </dd>
              </div>
              <div className="dashboard-card">
                <dt>Importe acumulado</dt>
                <dd>
                  {formatMxnCents(ordersKpis.totalCents)}
                  <span className="dashboard-comparison">Suma de pedidos listados</span>
                </dd>
              </div>
            </dl>
          )}
          <div className="report-charts-grid">
            <figure className="admin-chart-frame">
              <figcaption className="admin-chart-heading">
                <span className="admin-chart-title">Pedidos por estado</span>
                <span className="admin-chart-description">Distribución de los pedidos visibles.</span>
              </figcaption>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={statusChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="cantidad" name="Pedidos" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </figure>

            <figure className="admin-chart-frame">
              <figcaption className="admin-chart-heading">
                <span className="admin-chart-title">Pedidos por canal</span>
                <span className="admin-chart-description">App Móvil vs Caja (POS).</span>
              </figcaption>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={sourceChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={70}>
                    <Cell fill="#0f766e" />
                    <Cell fill="#2563eb" />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </figure>
          </div>
          <div className="admin-orders-table-wrap">
          <table className="admin-orders-table">
            <caption className="sr-only">Pedidos del periodo seleccionado</caption>
            <thead>
              <tr>
                <th scope="col">Folio</th>
                <th scope="col">Cliente</th>
                <th scope="col">Creada</th>
                <th scope="col">Origen</th>
                <th scope="col">Estado</th>
                <th scope="col">Pago</th>
                <th scope="col">Total</th>
                <th scope="col"><span className="sr-only">Detalle</span></th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((order) => (
                <tr key={order.id} className={selected?.id === order.id ? 'selected' : ''}>
                  <td>{order.folio}</td>
                  <td>{order.customerName ?? (order.guestName !== null ? `Invitado: ${order.guestName}` : order.customerId !== null ? `Cliente #${order.customerId}` : 'Sin cliente')}</td>
                  <td>{dateTimeLabel(order.createdAt)}</td>
                  <td>{SOURCE_LABEL[order.source]}</td>
                  <td>{STATUS_LABEL[order.status]}</td>
                  <td>{METHOD_LABEL[order.paymentMethod]}</td>
                  <td>{formatMxnCents(order.totalCents)}</td>
                  <td>
                    <button
                      type="button"
                      aria-expanded={detailOpen && selected?.id === order.id}
                      disabled={detailLoading && selected?.id !== order.id}
                      onClick={() => { void toggleDetail(order); }}
                    >
                      Detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {detailOpen && (
        <PosDialog
          titleId="admin-orders-detail-title"
          title={selected === null ? 'Detalle del pedido' : `Pedido ${selected.folio}`}
          description="Consulta de solo lectura. No cobra, cancela ni modifica estados."
          onClose={closeDetail}
        >
          {detailLoading && <p role="status">Consultando detalle del pedido…</p>}
          {detailError !== null && <p role="alert">{detailError}</p>}
          {selected !== null && (
            <section className="admin-orders-detail" aria-labelledby="admin-orders-detail-title">
              <dl>
                <div><dt>Estado</dt><dd>{STATUS_LABEL[selected.status]}</dd></div>
                <div><dt>Origen</dt><dd>{SOURCE_LABEL[selected.source]}</dd></div>
                <div><dt>Pago</dt><dd>{METHOD_LABEL[selected.paymentMethod]}</dd></div>
                <div><dt>Total</dt><dd>{formatMxnCents(selected.totalCents)}</dd></div>
                <div><dt>Creada</dt><dd>{dateTimeLabel(selected.createdAt)}</dd></div>
                <div><dt>Pagada</dt><dd>{selected.paidAt === null ? '—' : dateTimeLabel(selected.paidAt)}</dd></div>
                <div><dt>Lista</dt><dd>{selected.readyAt === null ? '—' : dateTimeLabel(selected.readyAt)}</dd></div>
                <div>
                  <dt>Cliente</dt>
                  <dd>
                    {selected.customerName !== null
                      ? selected.customerName
                      : selected.guestName !== null
                        ? `Invitado: ${selected.guestName}`
                        : selected.customerId !== null
                          ? `Cliente #${selected.customerId}`
                          : 'Sin cliente'}
                  </dd>
                </div>
              </dl>
              <h4>Productos</h4>
              <ul>
                {selected.items.map((item) => (
                  <li key={item.id}>
                    <strong>{item.quantity} × {item.productName}</strong>
                    <span>{formatMxnCents(item.lineTotalCents)}</span>
                    {item.options.length > 0 && (
                      <ul>
                        {item.options.map((option) => (
                          <li key={`${item.id}-${option.optionValueId}`}>
                            {option.groupName}: {option.optionName}
                            {BigInt(option.surchargeCents) === 0n
                              ? ''
                              : ` (+${formatMxnCents(option.surchargeCents)})`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
              <div className="admin-orders-ticket-actions">
                <button type="button" disabled={ticketLoading} onClick={() => { void openTicket(selected); }}>
                  {ticketLoading ? 'Consultando ticket…' : 'Ver ticket'}
                </button>
              </div>
              {ticketError !== null && <p role="alert">{ticketError}</p>}
              {ticket !== null && (
                <section className="admin-orders-ticket" aria-labelledby="admin-order-ticket-title">
                  <h4 id="admin-order-ticket-title">Ticket {ticket.saleNumber}</h4>
                  <p className="field-hint">Reimpresión administrativa sin QR de registro.</p>
                  <ProtectedTicket ticket={ticket} showRegistrationQr={false} />
                  <button type="button" className="secondary-button" onClick={() => setTicket(null)}>Cerrar ticket</button>
                </section>
              )}
            </section>
          )}
        </PosDialog>
      )}

      <nav className="kitchen-pagination" aria-label="Páginas del listado de pedidos">
        <button type="button" disabled={loading || index === 0} onClick={goPrevious}>
          Página anterior
        </button>
        <span>Página {index + 1}</span>
        <button type="button" disabled={loading || page?.nextCursor == null} onClick={goNext}>
          Página siguiente
        </button>
      </nav>
    </section>
  );
}
