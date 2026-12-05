import { useEffect, useRef, useState } from 'react';
import { formatMxnCents } from '../../../../shared/utils/money';
import {
  formatSalesError,
  formatTicketError,
  listSales,
  reprintSaleTicket,
  type Sale,
} from '../../sales/salesApi';
import { ProtectedTicket } from '../../payment/ProtectedTicket';
import type { Ticket } from '../../payment/paymentApi';
import { CsvDownloadButton } from '../downloads/CsvDownloadButton';
import { buildSalesCsvRequest, buildSalesReportCsvRequest, canExportRange } from '../downloads/csvDownload';
import { BUSINESS_TIME_ZONE } from '../dashboard/periods';
import type { SummaryMethod } from '../dashboard/periodFilter';

export const SALES_PAGE_LIMITS = [10, 20, 50] as const;
export type SalesPageLimit = (typeof SALES_PAGE_LIMITS)[number];

function dateTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

type SalesQuery = { cursors: Array<string | null>; index: number };
const INITIAL_QUERY: SalesQuery = { cursors: [null], index: 0 };

/** Historial administrativo paginado (DA2-04). No cobra ni emite accesos. */
export function AdminSalesHistory({
  from,
  to,
  method,
  limit,
  onLimitChange,
}: {
  from: string;
  to: string;
  method: SummaryMethod;
  limit: SalesPageLimit;
  onLimitChange: (limit: SalesPageLimit) => void;
}) {
  const [query, setQuery] = useState<SalesQuery>(INITIAL_QUERY);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const request = useRef(0);
  const ticketRequest = useRef(0);
  const focusReturn = useRef<HTMLButtonElement | null>(null);
  const ticketHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const id = request.current + 1;
    request.current = id;
    const controller = new AbortController();
    setSales(null);
    setLoading(true);
    setError(null);
    try {
      listSales(
        {
          from,
          to,
          order: 'desc',
          limit,
          ...(method === 'ALL' ? {} : { method }),
        },
        query.cursors[query.index] ?? undefined,
        controller.signal,
      )
        .then((page) => {
          if (request.current !== id || controller.signal.aborted) return;
          setSales(page.items);
          setNextCursor(page.nextCursor);
          setLoading(false);
        })
        .catch((reason: unknown) => {
          if (request.current !== id || controller.signal.aborted) return;
          setError(formatSalesError(reason));
          setLoading(false);
        });
    } catch (reason) {
      setError(formatSalesError(reason));
      setLoading(false);
    }
    return () => controller.abort();
  }, [from, to, method, limit, query]);

  useEffect(() => {
    if (ticket !== null) ticketHeading.current?.focus();
  }, [ticket]);

  function resetTicket(): void {
    ticketRequest.current += 1;
    focusReturn.current = null;
    setTicket(null);
    setTicketError(null);
    setTicketBusy(false);
  }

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

  function goNext(): void {
    if (loading || nextCursor === null) return;
    resetTicket();
    setQuery((previous) => ({
      cursors: [...previous.cursors.slice(0, previous.index + 1), nextCursor],
      index: previous.index + 1,
    }));
  }

  function goPrevious(): void {
    if (loading || query.index === 0) return;
    resetTicket();
    setQuery((previous) => ({ ...previous, index: previous.index - 1 }));
  }

  const csvRequest = canExportRange(from, to)
    ? buildSalesCsvRequest({ from, to, method })
    : null;
  const reportRequest = canExportRange(from, to)
    ? buildSalesReportCsvRequest({ from, to, method })
    : null;
  const rows = sales ?? [];

  return (
    <div className="admin-sales-section">
      <div className="admin-sales-toolbar">
        <label>
          Por página
          <select
            value={limit}
            onChange={(event) => {
              resetTicket();
              setQuery(INITIAL_QUERY);
              onLimitChange(Number(event.target.value) as SalesPageLimit);
            }}
          >
            {SALES_PAGE_LIMITS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <CsvDownloadButton
          request={csvRequest}
          buttonLabel="Descargar ventas (CSV)"
          panelLabel="las ventas del periodo"
          formatError={formatSalesError}
        />
        {reportRequest !== null && (
          <CsvDownloadButton
            request={reportRequest}
            buttonLabel="Reporte de ventas (CSV)"
            panelLabel="el reporte de ventas"
            formatError={formatSalesError}
          />
        )}
        <p className="admin-sales-hint">
          La exportación incluye todas las ventas filtradas, no solo la página visible.
        </p>
      </div>

      {loading && <p role="status">Consultando ventas del periodo…</p>}
      {error !== null && <p role="alert">{error}</p>}
      {!loading && error === null && rows.length === 0 && (
        <p role="status">No hay ventas en el periodo seleccionado.</p>
      )}

      {!loading && error === null && rows.length > 0 && (
        <div className="history-table-wrap">
          <table className="admin-sales-table">
            <caption>Ventas del periodo seleccionado</caption>
            <thead>
              <tr>
                <th scope="col">Venta</th>
                <th scope="col">Orden</th>
                <th scope="col">Fecha</th>
                <th scope="col">Método</th>
                <th scope="col">Importe</th>
                <th scope="col">
                  <span className="sr-only">Ticket</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sale) => (
                <tr key={sale.id}>
                  <td>{sale.saleNumber}</td>
                  <td>#{sale.orderId}</td>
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

      <nav className="history-pagination" aria-label="Paginación de ventas">
        <button
          type="button"
          className="secondary-button"
          onClick={goPrevious}
          disabled={loading || query.index === 0}
        >
          Página anterior
        </button>
        <span>Página {query.index + 1}</span>
        <button
          type="button"
          className="secondary-button"
          onClick={goNext}
          disabled={loading || nextCursor === null}
        >
          Página siguiente
        </button>
      </nav>

      {ticketBusy && <p role="status">Recuperando ticket…</p>}
      {ticketError !== null && <p role="alert">{ticketError}</p>}
      {ticket !== null && (
        <section className="history-ticket" aria-labelledby="admin-sales-ticket-title">
          <h2 id="admin-sales-ticket-title" ref={ticketHeading} tabIndex={-1}>
            Ticket reimpreso
          </h2>
          <p>Lectura autorizada: no se realizó ningún cobro ni se emitió un nuevo acceso.</p>
          <ProtectedTicket ticket={ticket} />
          <button type="button" className="secondary-button" onClick={closeTicket}>
            Cerrar ticket
          </button>
        </section>
      )}
    </div>
  );
}
