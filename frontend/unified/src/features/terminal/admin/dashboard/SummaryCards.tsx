import {
  formatInteger,
  formatPercentChange,
  formatSignedInteger,
} from './periods';
import { formatMxnCents } from '../../../../shared/utils/money';
import { BUSINESS_TIME_ZONE } from './periods';
import type { DashboardSummary as DashboardSummaryData } from './summaryApi';

function dateTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

/**
 * Tarjetas, comparaciones y mezcla por importe del resumen (DA2-02).
 * Todos los valores provienen del DTO del backend; aquí solo se formatean.
 */
export function SummaryCards({ summary }: { summary: DashboardSummaryData }) {
  return (
    <div aria-live="polite">
      <p className="dashboard-updated">
        Actualizado:{' '}
        <time dateTime={summary.generatedAt}>{dateTimeLabel(summary.generatedAt)}</time>
      </p>
      {summary.ticketCount === '0' && (
        <p role="status">No hay ventas registradas en este periodo.</p>
      )}
      <dl className="dashboard-cards">
        <div className="dashboard-card">
          <dt>Ventas registradas</dt>
          <dd>
            {formatMxnCents(summary.totalCents)}
            <span className="dashboard-comparison">
              vs periodo anterior: {formatMxnCents(summary.comparison.totalCents.change)} (
              {formatPercentChange(summary.comparison.totalCents.changePercent)})
            </span>
          </dd>
        </div>
        <div className="dashboard-card">
          <dt>Tickets</dt>
          <dd>
            {formatInteger(summary.ticketCount)}
            <span className="dashboard-comparison">
              vs periodo anterior: {formatSignedInteger(summary.comparison.ticketCount.change)} (
              {formatPercentChange(summary.comparison.ticketCount.changePercent)})
            </span>
          </dd>
        </div>
        <div className="dashboard-card">
          <dt>Ticket promedio</dt>
          <dd>
            {formatMxnCents(summary.averageTicketCents)}
            <span className="dashboard-comparison">
              vs periodo anterior: {formatMxnCents(summary.comparison.averageTicketCents.change)}{' '}
              ({formatPercentChange(summary.comparison.averageTicketCents.changePercent)})
            </span>
          </dd>
        </div>
        <div className="dashboard-card">
          <dt>Unidades vendidas</dt>
          <dd>
            {formatInteger(summary.unitsSold)}
            <span className="dashboard-comparison">
              vs periodo anterior: {formatSignedInteger(summary.comparison.unitsSold.change)} (
              {formatPercentChange(summary.comparison.unitsSold.changePercent)})
            </span>
          </dd>
        </div>
      </dl>

      <section aria-labelledby="dashboard-mix-title" className="dashboard-mix-section">
        <h3 id="dashboard-mix-title">Mezcla por importe</h3>
        <dl className="dashboard-mix">
          <div>
            <dt>Efectivo</dt>
            <dd>{formatMxnCents(summary.paymentMix.cashCents)}</dd>
          </div>
          <div>
            <dt>Tarjeta registrada</dt>
            <dd>{formatMxnCents(summary.paymentMix.stripeCents)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
