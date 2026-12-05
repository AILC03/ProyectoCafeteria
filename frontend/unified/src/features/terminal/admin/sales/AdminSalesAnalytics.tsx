import { useEffect, useRef, useState } from 'react';
import { formatMxnCents } from '../../../../shared/utils/money';
import { LineChart } from '../charts/LineChart';
import {
  formatSalesSeriesError,
  getSalesSeries,
  hourSeriesAllowed,
  type SalesSeries,
  type SalesSeriesGranularity,
} from '../analytics/seriesApi';
import {
  repeatedHourKeys,
  seriesBucketLabel,
  seriesBucketNote,
} from '../analytics/seriesDisplay';
import { formatSeriesCount } from '../analytics/seriesCount';
import { CsvDownloadButton } from '../downloads/CsvDownloadButton';
import {
  buildSeriesCsvRequest,
  buildSeriesReportCsvRequest,
  buildSeriesXlsxRequest,
  canExportRange,
} from '../downloads/csvDownload';
import { BUSINESS_TIME_ZONE } from '../dashboard/periods';
import type { SummaryMethod } from '../dashboard/periodFilter';

export type SeriesMetric = 'amount' | 'tickets' | 'units';

const METRICS: Record<
  SeriesMetric,
  { label: string; valueLabel: string; format: (value: string) => string; pick: (series: SalesSeries) => string[] }
> = {
  amount: {
    label: 'Importe bruto',
    valueLabel: 'Importe bruto (MXN)',
    format: formatMxnCents,
    pick: (series) => series.buckets.map((bucket) => bucket.totalCents),
  },
  tickets: {
    label: 'Tickets',
    valueLabel: 'Tickets',
    format: formatSeriesCount,
    pick: (series) => series.buckets.map((bucket) => bucket.ticketCount),
  },
  units: {
    label: 'Unidades',
    valueLabel: 'Unidades',
    format: formatSeriesCount,
    pick: (series) => series.buckets.map((bucket) => bucket.unitsSold),
  },
};

export { seriesBucketLabel };

type SeriesState = {
  key: string;
  data: SalesSeries | null;
  error: string | null;
  loading: boolean;
};

/** Analítica de Ventas (DA2-05): serie del periodo con datos exactos plegados. */
export function AdminSalesAnalytics({
  from,
  to,
  method,
  initialMetric = 'amount',
  initialGranularity = 'hour',
  onMetricChange,
  onGranularityChange,
}: {
  from: string;
  to: string;
  method: SummaryMethod;
  initialMetric?: SeriesMetric;
  initialGranularity?: SalesSeriesGranularity;
  onMetricChange?: (metric: SeriesMetric) => void;
  onGranularityChange?: (granularity: SalesSeriesGranularity) => void;
}) {
  const [metric, setMetric] = useState<SeriesMetric>(initialMetric);
  const [granularity, setGranularity] =
    useState<SalesSeriesGranularity>(initialGranularity);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    setMetric(initialMetric);
  }, [initialMetric]);

  useEffect(() => {
    setGranularity(initialGranularity);
  }, [initialGranularity]);

  const hourAllowed = hourSeriesAllowed(from, to);
  const activeGranularity: SalesSeriesGranularity = hourAllowed ? granularity : 'day';
  const key = `${from}|${to}|${method}|${activeGranularity}`;
  const [state, setState] = useState<SeriesState>({
    key,
    data: null,
    error: null,
    loading: true,
  });
  const request = useRef(0);

  useEffect(() => {
    const id = request.current + 1;
    request.current = id;
    const controller = new AbortController();
    setState({ key, data: null, error: null, loading: true });
    getSalesSeries(
      {
        from,
        to,
        granularity: activeGranularity,
        ...(method === 'ALL' ? {} : { method }),
      },
      controller.signal,
    )
      .then((data) => {
        if (request.current !== id || controller.signal.aborted) return;
        setState({ key, data, error: null, loading: false });
      })
      .catch((reason: unknown) => {
        if (request.current !== id || controller.signal.aborted) return;
        setState({ key, data: null, error: formatSalesSeriesError(reason), loading: false });
      });
    return () => controller.abort();
  }, [from, to, method, activeGranularity, refresh, key]);

  const current = state.key === key ? state : { key, data: null, error: null, loading: true };
  const series = current.data;
  const config = METRICS[metric];
  const csvRequest = canExportRange(from, to)
    ? buildSeriesCsvRequest({ from, to, granularity: activeGranularity, method })
    : null;
  const reportCsvRequest = canExportRange(from, to)
    ? buildSeriesReportCsvRequest({ from, to, granularity: activeGranularity, method })
    : null;
  const xlsxRequest = canExportRange(from, to)
    ? buildSeriesXlsxRequest({ from, to, granularity: activeGranularity, method })
    : null;
  const partialCount =
    series === null ? 0 : series.buckets.filter((bucket) => bucket.partial).length;
  const repeated = series === null ? new Set<string>() : repeatedHourKeys(series.buckets);

  const points =
    series === null
      ? []
      : config.pick(series).map((value, index) => ({
          label: seriesBucketLabel(series.buckets[index]!.localStart, series.granularity),
          value,
          note: seriesBucketNote(series.buckets[index]!, series.granularity, repeated),
        }));

  return (
    <div className="admin-sales-section">
      <div className="admin-sales-analytics-heading">
        <div>
          <h3 id="admin-sales-series-title">Serie de ventas</h3>
          <p className="admin-sales-hint">
            Agregados del backend con el mismo periodo y método. La línea y la tabla usan el
            periodo completo, no la página del historial.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefresh((value) => value + 1)}
          disabled={current.loading}
        >
          {current.loading ? 'Consultando…' : 'Actualizar serie'}
        </button>
      </div>

      <div className="admin-sales-toolbar">
        <label>
          Métrica
          <select
            value={metric}
            onChange={(event) => {
              const next = event.target.value as SeriesMetric;
              setMetric(next);
              onMetricChange?.(next);
            }}
          >
            <option value="amount">Importe bruto</option>
            <option value="tickets">Tickets</option>
            <option value="units">Unidades</option>
          </select>
        </label>
        <fieldset className="dashboard-series-granularity">
          <legend>Granularidad</legend>
          <button
            type="button"
            aria-pressed={activeGranularity === 'hour'}
            aria-describedby={!hourAllowed ? 'admin-sales-hour-limit' : undefined}
            disabled={!hourAllowed}
            onClick={() => {
              setGranularity('hour');
              onGranularityChange?.('hour');
            }}
          >
            Hora
          </button>
          <button
            type="button"
            aria-pressed={activeGranularity === 'day'}
            onClick={() => {
              setGranularity('day');
              onGranularityChange?.('day');
            }}
          >
            Día
          </button>
        </fieldset>
        <CsvDownloadButton
          request={csvRequest}
          buttonLabel="Descargar serie (CSV)"
          panelLabel="la serie del periodo"
          formatError={formatSalesSeriesError}
        />
        {reportCsvRequest !== null && (
          <CsvDownloadButton
            request={reportCsvRequest}
            buttonLabel="Reporte de serie (CSV)"
            panelLabel="el reporte de la serie"
            formatError={formatSalesSeriesError}
          />
        )}
        <CsvDownloadButton
          request={xlsxRequest}
          buttonLabel="Descargar reporte (Excel)"
          panelLabel="el reporte en Excel"
          formatError={formatSalesSeriesError}
        />
      </div>

      {!hourAllowed && (
        <p id="admin-sales-hour-limit" className="dashboard-series-limit">
          El rango supera el máximo de series por hora (31 días o 744 horas). Se muestran series
          diarias; Hora no está disponible para este periodo.
        </p>
      )}

      {current.loading && <p role="status">Consultando serie del periodo…</p>}
      {current.error !== null && (
        <div role="alert" className="dashboard-error">
          <p>{current.error}</p>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>
            Reintentar serie
          </button>
        </div>
      )}

      {series !== null && (
        <div aria-live="polite" className="admin-sales-series">
          <p className="dashboard-updated">
            Serie actualizada:{' '}
            <time dateTime={series.generatedAt}>
              {new Intl.DateTimeFormat('es-MX', {
                timeZone: BUSINESS_TIME_ZONE,
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(series.generatedAt))}
            </time>
          </p>
          <dl className="dashboard-series-metrics">
            <div>
              <dt>Importe de la serie</dt>
              <dd>{formatMxnCents(series.totals.totalCents)}</dd>
            </div>
            <div>
              <dt>Tickets</dt>
              <dd>{formatSeriesCount(series.totals.ticketCount)}</dd>
            </div>
            <div>
              <dt>Unidades vendidas</dt>
              <dd>{formatSeriesCount(series.totals.unitsSold)}</dd>
            </div>
            <div>
              <dt>Intervalos</dt>
              <dd>{formatSeriesCount(series.bucketCount)}</dd>
            </div>
          </dl>

          {partialCount > 0 && (
            <p className="dashboard-updated">
              {partialCount} intervalo(s) con cobertura parcial por el límite del periodo.
            </p>
          )}

          <LineChart
            title="Serie de ventas del periodo"
            description={`${config.label} por ${activeGranularity === 'hour' ? 'hora' : 'día'} local. Los datos exactos están en «Ver datos».`}
            valueLabel={config.valueLabel}
            formatValue={config.format}
            points={points}
          />
        </div>
      )}
    </div>
  );
}
