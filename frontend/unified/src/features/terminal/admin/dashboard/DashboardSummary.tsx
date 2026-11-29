import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../../shared/api/client';
import { formatMxnCents } from '../../../../shared/utils/money';
import {
  getCurrentCashSession,
  UnverifiableCashSessionResponseError,
  type CashSession,
} from '../../cash/cashApi';
import {
  formatSalesError,
  formatTicketError,
  listSales,
  reprintSaleTicket,
  type Sale,
} from '../../sales/salesApi';
import { ProtectedTicket } from '../../payment/ProtectedTicket';
import type { Ticket } from '../../payment/paymentApi';
import {
  BUSINESS_TIME_ZONE,
  type PeriodRange,
} from './periods';
import {
  formatDashboardSummaryError,
  getDashboardSummary,
  type DashboardSummary as DashboardSummaryData,
} from './summaryApi';
import { useDashboardPeriodFilter, type SummaryMethod } from './periodFilter';
import { PeriodFilters } from './PeriodFilters';
import { SummaryCards } from './SummaryCards';
import { CategoryParticipation } from '../analytics/CategoryParticipation';
import { NoMovementProducts } from '../analytics/NoMovementProducts';
import { ProductRanking } from '../analytics/ProductRanking';
import { SalesSeries } from '../analytics/SalesSeries';
import { CsvDownloadButton } from '../downloads/CsvDownloadButton';
import { buildSalesCsvRequest, canExportRange } from '../downloads/csvDownload';

function dateTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function formatCashStatusError(error: unknown): string {
  if (error instanceof UnverifiableCashSessionResponseError) {
    return 'La respuesta de caja no se puede verificar.';
  }
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Tu sesión venció. Vuelve a acceder.';
    if (error.status === 403) return 'No tienes permiso para consultar la caja.';
    if (error.status === 429) return 'Demasiadas consultas. Inténtalo más tarde.';
    if (error.status === 0 || error.status >= 500) {
      return 'No fue posible consultar la caja. El resumen de ventas sigue disponible.';
    }
  }
  return 'No fue posible consultar la caja.';
}

export function DashboardSummary({ now = () => new Date() }: { now?: () => Date } = {}) {
  const filter = useDashboardPeriodFilter(now);
  const { period, method } = filter;
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [cash, setCash] = useState<CashSession | null>(null);
  const [cashLoading, setCashLoading] = useState(true);
  const [cashError, setCashError] = useState<string | null>(null);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const request = useRef(0);
  const cashRequest = useRef(0);
  const salesRequest = useRef(0);
  const ticketRequest = useRef(0);
  const focusReturn = useRef<HTMLButtonElement | null>(null);
  const ticketHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const id = cashRequest.current + 1;
    cashRequest.current = id;
    const controller = new AbortController();
    setCash(null);
    setCashLoading(true);
    setCashError(null);
    getCurrentCashSession(controller.signal)
      .then((data) => {
        if (cashRequest.current === id && !controller.signal.aborted) {
          setCash(data);
          setCashLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (cashRequest.current !== id || controller.signal.aborted) return;
        setCashError(formatCashStatusError(reason));
        setCashLoading(false);
      });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const id = salesRequest.current + 1;
    salesRequest.current = id;
    const controller = new AbortController();
    setSales(null);
    setSalesLoading(true);
    setSalesError(null);
    const filter = {
      from: period.from,
      to: period.to,
      order: 'desc' as const,
      limit: 5,
      ...(method === 'ALL' ? {} : { method }),
    };
    listSales(filter, undefined, controller.signal)
      .then((page) => {
        if (salesRequest.current === id && !controller.signal.aborted) {
          setSales(page.items);
          setSalesLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (salesRequest.current !== id || controller.signal.aborted) return;
        setSalesError(formatSalesError(reason));
        setSalesLoading(false);
      });
    return () => controller.abort();
  }, [period, method, refresh]);

  useEffect(() => {
    const id = request.current + 1;
    request.current = id;
    const controller = new AbortController();
    setSummary(null);
    setLoadError(null);
    setLoading(true);
    const filter = {
      from: period.from,
      to: period.to,
      ...(method === 'ALL' ? {} : { method }),
    };
    getDashboardSummary(filter, controller.signal)
      .then((data) => {
        if (request.current === id && !controller.signal.aborted) {
          setSummary(data);
          setLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (request.current !== id || controller.signal.aborted) return;
        setLoadError(formatDashboardSummaryError(reason));
        setLoading(false);
      });
    return () => controller.abort();
  }, [period, method, refresh]);

  useEffect(() => {
    if (ticket !== null) ticketHeading.current?.focus();
  }, [ticket]);

  async function openTicket(sale: Sale, trigger: HTMLButtonElement): Promise<void> {
    const id = ticketRequest.current + 1;
    ticketRequest.current = id;
    focusReturn.current = trigger;
    setTicket(null);
    setTicketError(null);
    setTicketBusy(true);
    try {
      const result = await reprintSaleTicket(sale.id);
      if (ticketRequest.current === id) setTicket(result);
    } catch (reason) {
      if (ticketRequest.current === id) setTicketError(formatTicketError(reason));
    } finally {
      if (ticketRequest.current === id) setTicketBusy(false);
    }
  }

  function closeTicket(): void {
    const trigger = focusReturn.current;
    focusReturn.current = null;
    ticketRequest.current += 1;
    setTicket(null);
    setTicketError(null);
    setTicketBusy(false);
    setTimeout(() => {
      if (trigger?.isConnected) trigger.focus();
    }, 0);
  }

  function resetTicket(): void {
    ticketRequest.current += 1;
    focusReturn.current = null;
    setTicket(null);
    setTicketError(null);
    setTicketBusy(false);
  }

  function choosePreset(preset: Exclude<PeriodRange['preset'], 'custom'>): void {
    resetTicket();
    setSummary(null);
    setSales(null);
    setLoading(true);
    setSalesLoading(true);
    filter.choosePreset(preset);
  }

  function changeMethod(next: SummaryMethod): void {
    resetTicket();
    setSummary(null);
    setSales(null);
    setLoading(true);
    setSalesLoading(true);
    filter.changeMethod(next);
  }

  function applyCustom(): void {
    if (!filter.applyCustom()) return;
    resetTicket();
    setSummary(null);
    setSales(null);
    setLoading(true);
    setSalesLoading(true);
  }

  const salesCsvRequest = canExportRange(period.from, period.to)
    ? buildSalesCsvRequest({
        from: period.from,
        to: period.to,
        method,
      })
    : null;

  return (
    <section aria-labelledby="admin-dashboard-title" className="admin-dashboard">
      <div className="dashboard-heading">
        <div>
          <h2 id="admin-dashboard-title">Resumen del periodo</h2>
          <p>Ventas registradas de la API. Importe bruto; no descuenta reembolsos.</p>
        </div>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={loading}>
          {loading ? 'Consultando…' : 'Actualizar resumen'}
        </button>
      </div>

      <PeriodFilters
        period={filter.period}
        method={filter.method}
        customStart={filter.customStart}
        customEnd={filter.customEnd}
        filterError={filter.filterError}
        onChoosePreset={choosePreset}
        onCustomStartChange={filter.changeCustomStart}
        onCustomEndChange={filter.changeCustomEnd}
        onApply={applyCustom}
        onMethodChange={changeMethod}
      />

      {loadError !== null && (
        <div role="alert" className="dashboard-error">
          <p>{loadError}</p>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {loading && <p role="status">Consultando resumen del periodo…</p>}

      {!loading && summary !== null && <SummaryCards summary={summary} />}

      <SalesSeries from={period.from} to={period.to} method={method} />

      <ProductRanking from={period.from} to={period.to} method={method} />

      <NoMovementProducts from={period.from} to={period.to} method={method} />

      <CategoryParticipation from={period.from} to={period.to} method={method} />

      <div className="dashboard-operational">
        <section aria-labelledby="dashboard-cash-title" className="dashboard-operational-card">
          <h3 id="dashboard-cash-title">Caja actual</h3>
          <p className="dashboard-updated">Consulta independiente del periodo y método seleccionados.</p>
          {cashLoading && <p role="status">Consultando caja…</p>}
          {cashError !== null && <p role="alert">{cashError}</p>}
          {!cashLoading && cashError === null && cash === null && (
            <p role="status">Sin caja abierta.</p>
          )}
          {!cashLoading && cash !== null && (
            <dl className="dashboard-cash">
              <div>
                <dt>Estado</dt>
                <dd>Abierta</dd>
              </div>
              <div>
                <dt>Responsable</dt>
                <dd>Empleado #{cash.employeeId}</dd>
              </div>
              <div>
                <dt>Fondo inicial</dt>
                <dd>{formatMxnCents(cash.openingAmountCents)}</dd>
              </div>
              <div>
                <dt>Ventas en efectivo</dt>
                <dd>{formatMxnCents(cash.cashSalesCents)}</dd>
              </div>
              <div>
                <dt>Esperado</dt>
                <dd>{formatMxnCents(cash.computedExpectedCashCents)}</dd>
              </div>
            </dl>
          )}
          <p><Link to="/terminal/pos">Ir a POS y caja</Link></p>
        </section>

        <section aria-labelledby="dashboard-sales-title" className="dashboard-operational-card">
          <div className="dashboard-sales-heading">
            <h3 id="dashboard-sales-title">Últimas ventas</h3>
            <CsvDownloadButton
              request={salesCsvRequest}
              buttonLabel="Descargar ventas (CSV)"
              panelLabel="las ventas del periodo"
              formatError={formatSalesError}
            />
            <p className="dashboard-download-hint">
              La exportación CSV incluye todas las ventas filtradas del periodo, no solo las 5
              visibles.
            </p>
          </div>
          <p className="dashboard-updated">Máximo 5 ventas del periodo y método seleccionados.</p>
          {salesLoading && <p role="status">Consultando últimas ventas…</p>}
          {salesError !== null && <p role="alert">{salesError}</p>}
          {!salesLoading && sales !== null && sales.length === 0 && (
            <p role="status">No hay ventas en este periodo.</p>
          )}
          {!salesLoading && sales !== null && sales.length > 0 && (
            <div className="dashboard-sales-wrap">
              <table className="dashboard-sales">
                <caption>Últimas ventas</caption>
                <thead>
                  <tr>
                    <th scope="col">Venta</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Método</th>
                    <th scope="col">Total</th>
                    <th scope="col">Ticket</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.saleNumber}</td>
                      <td>{dateTimeLabel(sale.soldAt)}</td>
                      <td>{sale.method === 'CASH' ? 'Efectivo' : 'Tarjeta'}</td>
                      <td>{formatMxnCents(sale.totalCents)}</td>
                      <td>
                        <button
                          type="button"
                          className="secondary-button"
                          aria-label={`Ver ticket ${sale.saleNumber}`}
                          onClick={(event) => {
                            void openTicket(sale, event.currentTarget);
                          }}
                        >
                          Ver ticket
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p><Link to="/terminal/historial">Ver historial completo</Link></p>
        </section>
      </div>

      {ticketBusy && <p role="status">Recuperando ticket…</p>}
      {ticketError !== null && <p role="alert">{ticketError}</p>}
      {ticket !== null && (
        <section className="history-ticket" aria-labelledby="dashboard-ticket-title">
          <h2 id="dashboard-ticket-title" ref={ticketHeading} tabIndex={-1}>
            Ticket reimpreso
          </h2>
          <p>Lectura autorizada: no se realizó ningún cobro ni se emitió un nuevo acceso.</p>
          <ProtectedTicket ticket={ticket} />
          <button type="button" className="secondary-button" onClick={closeTicket}>
            Cerrar ticket
          </button>
        </section>
      )}
    </section>
  );
}
