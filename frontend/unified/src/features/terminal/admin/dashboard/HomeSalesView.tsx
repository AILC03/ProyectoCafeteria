import { useEffect, useState } from 'react';
import { formatMxnCents } from '../../../../shared/utils/money';
import { BarChart } from '../charts/BarChart';
import { ColumnChart } from '../charts/ColumnChart';
import { LineChart } from '../charts/LineChart';
import { formatInteger } from './periods';
import type { SummaryMethod } from './periodFilter';
import type { DashboardSummary } from './summaryApi';
import { seriesBucketLabel } from './HomeCharts';
import { getSalesSeries, hourSeriesAllowed, type SalesSeries } from '../analytics/seriesApi';

type Metric = 'amount' | 'tickets' | 'units';

const METRICS: Record<Metric, { label: string; format: (value: string) => string; value: (s: SalesSeries) => string[] }> = {
  amount: { label: 'Importe bruto', format: formatMxnCents, value: (s) => s.buckets.map((b) => b.totalCents) },
  tickets: { label: 'Tickets', format: formatInteger, value: (s) => s.buckets.map((b) => b.ticketCount) },
  units: { label: 'Unidades', format: formatInteger, value: (s) => s.buckets.map((b) => b.unitsSold) },
};

/** Vista Ventas de Inicio (DA2-10): evolución, actividad y comparación. */
export function HomeSalesView({
  from,
  to,
  method,
  summary,
  refresh,
}: {
  from: string;
  to: string;
  method: SummaryMethod;
  summary: DashboardSummary | null;
  refresh: number;
}) {
  const [metric, setMetric] = useState<Metric>('amount');
  const [series, setSeries] = useState<SalesSeries | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSeries(null);
    setError(null);
    setLoading(true);
    getSalesSeries(
      {
        from,
        to,
        granularity: hourSeriesAllowed(from, to) ? 'hour' : 'day',
        ...(method === 'ALL' ? {} : { method }),
      },
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setSeries(data);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError('La serie no está disponible. Inténtalo de nuevo.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [from, to, method, refresh, retry]);

  const config = METRICS[metric];
  const values = series === null ? [] : config.value(series);
  const points =
    series === null
      ? []
      : values.map((value, index) => ({
          label: seriesBucketLabel(series.buckets[index]!.localStart),
          value,
        }));
  const tickets =
    series === null
      ? []
      : series.buckets.map((bucket) => ({
          label: seriesBucketLabel(bucket.localStart),
          value: bucket.ticketCount,
        }));
  const comparison =
    summary === null
      ? []
      : metric === 'amount'
        ? [
            { label: 'Periodo actual', value: summary.totalCents },
            { label: 'Periodo anterior', value: summary.comparison.totalCents.previous },
          ]
        : metric === 'tickets'
          ? [
              { label: 'Periodo actual', value: summary.ticketCount },
              { label: 'Periodo anterior', value: summary.comparison.ticketCount.previous },
            ]
          : [
              { label: 'Periodo actual', value: summary.unitsSold },
              { label: 'Periodo anterior', value: summary.comparison.unitsSold.previous },
            ];
  const comparisonFormat = metric === 'amount' ? formatMxnCents : formatInteger;

  return (
    <div className="dashboard-charts">
      <div className="dashboard-chart-panel dashboard-chart-panel-wide">
        <label className="dashboard-view-control">
          Métrica
          <select value={metric} onChange={(event) => setMetric(event.target.value as Metric)}>
            <option value="amount">Importe bruto</option>
            <option value="tickets">Tickets</option>
            <option value="units">Unidades</option>
          </select>
        </label>
        {loading && <p role="status">Consultando la serie…</p>}
        {error !== null && (
          <div role="alert" className="dashboard-error">
            <p>{error}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              Reintentar serie
            </button>
          </div>
        )}
        {series !== null && (
          <LineChart
            title="Evolución de ventas"
            description={`${config.label} por intervalo del periodo.`}
            valueLabel={config.label}
            formatValue={config.format}
            points={points}
          />
        )}
      </div>

      <div className="dashboard-chart-panel">
        {series !== null && (
          <ColumnChart
            title="Actividad por intervalo"
            description="Tickets pagados por intervalo."
            valueLabel="Tickets"
            formatValue={formatInteger}
            items={tickets}
          />
        )}
      </div>

      <div className="dashboard-chart-panel">
        {summary !== null && (
          <BarChart
            title="Comparación del periodo"
            description="Periodo actual frente al anterior para la métrica elegida."
            valueLabel={config.label}
            formatValue={comparisonFormat}
            items={comparison}
          />
        )}
      </div>
    </div>
  );
}
