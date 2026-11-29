import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMxnCents } from '../../../../shared/utils/money';
import { formatInteger } from './periods';
import type { DashboardSummary as DashboardSummaryData } from './summaryApi';
import type { SummaryMethod } from './periodFilter';
import { getSalesSeries, hourSeriesAllowed, type SalesSeries } from '../analytics/seriesApi';
import { getProductRanking, type ProductRanking } from '../analytics/rankingApi';
import {
  getCategoryParticipation,
  type DashboardCategoryParticipation,
} from '../analytics/categoriesApi';
import { ADMIN_SPACES, buildAdminHref } from '../navigation/adminSections';
import {
  repeatedHourKeys,
  seriesBucketLabel,
  seriesBucketNote,
} from '../analytics/seriesDisplay';
import { BarChart } from '../charts/BarChart';
import { DonutChart } from '../charts/DonutChart';
import { LineChart } from '../charts/LineChart';

type Resource<T> = { data: T | null; error: string | null; loading: boolean };

function initial<T>(): Resource<T> {
  return { data: null, error: null, loading: true };
}

function seriesError(): string {
  return 'La serie no está disponible. Inténtalo de nuevo.';
}

/**
 * Gráficas ejecutivas de Inicio (DA2-09).
 *
 * Cada panel consulta su propio recurso y muestra su estado de forma
 * independiente: una caída no invalida los demás paneles ni el resumen.
 */
export function HomeCharts({
  from,
  to,
  method,
  summary,
  refresh,
}: {
  from: string;
  to: string;
  method: SummaryMethod;
  summary: DashboardSummaryData | null;
  refresh: number;
}) {
  const [series, setSeries] = useState<Resource<SalesSeries>>(initial);
  const [ranking, setRanking] = useState<Resource<ProductRanking>>(initial);
  const [categories, setCategories] = useState<Resource<DashboardCategoryParticipation>>(
    initial,
  );
  const [seriesRetry, setSeriesRetry] = useState(0);
  const [rankingRetry, setRankingRetry] = useState(0);
  const [categoriesRetry, setCategoriesRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setSeries(initial());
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
        if (!controller.signal.aborted) setSeries({ data, error: null, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSeries({ data: null, error: seriesError(), loading: false });
        }
      });
    return () => controller.abort();
  }, [from, to, method, refresh, seriesRetry]);

  useEffect(() => {
    const controller = new AbortController();
    setRanking(initial());
    getProductRanking(
      {
        from,
        to,
        metric: 'units',
        direction: 'top',
        top: '5',
        ...(method === 'ALL' ? {} : { method }),
      },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) setRanking({ data, error: null, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRanking({
            data: null,
            error: 'El ranking no está disponible. Inténtalo de nuevo.',
            loading: false,
          });
        }
      });
    return () => controller.abort();
  }, [from, to, method, refresh, rankingRetry]);

  useEffect(() => {
    const controller = new AbortController();
    setCategories(initial());
    getCategoryParticipation({ from, to, metric: 'amount', method }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCategories({ data, error: null, loading: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCategories({
            data: null,
            error: 'La participación no está disponible. Inténtalo de nuevo.',
            loading: false,
          });
        }
      });
    return () => controller.abort();
  }, [from, to, method, refresh, categoriesRetry]);

  const filters = { from, to, ...(method === 'ALL' ? {} : { method }) };
  const ventasHref = buildAdminHref(ADMIN_SPACES.ventas, 'analitica', {
    ...filters,
    metric: 'amount',
    granularity: 'hour',
  });
  const productosHref = buildAdminHref(ADMIN_SPACES.productos, 'ranking', {
    ...filters,
    metric: 'units',
    direction: 'top',
    top: '5',
  });
  const categoriasHref = buildAdminHref(ADMIN_SPACES.categorias, 'participacion', {
    ...filters,
    metric: 'amount',
  });

  const repeated =
    series.data === null ? new Set<string>() : repeatedHourKeys(series.data.buckets);
  const seriesPoints =
    series.data === null
      ? []
      : series.data.buckets.map((bucket) => ({
          label: seriesBucketLabel(bucket.localStart, series.data!.granularity),
          value: bucket.totalCents,
          note: seriesBucketNote(bucket, series.data!.granularity, repeated),
        }));

  return (
    <div className="dashboard-charts">
      <div className="dashboard-chart-panel dashboard-chart-panel-wide">
        {series.loading && <p role="status">Consultando la serie de ventas…</p>}
        {series.error !== null && (
          <div role="alert" className="dashboard-error">
            <p>{series.error}</p>
            <button type="button" onClick={() => setSeriesRetry((value) => value + 1)}>
              Reintentar serie
            </button>
          </div>
        )}
        {series.data !== null && (
          <LineChart
            title="Comportamiento de ventas"
            description="Importe bruto por intervalo. Datos exactos en «Ver datos»."
            valueLabel="Importe bruto (MXN)"
            formatValue={formatMxnCents}
            points={seriesPoints}
          />
        )}
        <p className="dashboard-chart-link">
          <Link to={ventasHref}>Ver analítica de ventas</Link>
        </p>
      </div>

      <div className="dashboard-chart-panel">
        {summary !== null && (
          <DonutChart
            title="Métodos de pago"
            description="Participación por importe del periodo."
            valueLabel="Importe"
            formatValue={formatMxnCents}
            centerLabel={formatMxnCents(summary.totalCents)}
            items={[
              { label: 'Efectivo', value: summary.paymentMix.cashCents },
              { label: 'Tarjeta registrada', value: summary.paymentMix.stripeCents },
            ]}
          />
        )}
      </div>

      <div className="dashboard-chart-panel">
        {ranking.loading && <p role="status">Consultando productos más vendidos…</p>}
        {ranking.error !== null && (
          <div role="alert" className="dashboard-error">
            <p>{ranking.error}</p>
            <button type="button" onClick={() => setRankingRetry((value) => value + 1)}>
              Reintentar ranking
            </button>
          </div>
        )}
        {ranking.data !== null && (
          <BarChart
            title="Productos más vendidos"
            description="Top 5 por unidades vendidas."
            valueLabel="Unidades"
            formatValue={formatInteger}
            items={ranking.data.items.map((item) => ({
              label: item.name,
              value: item.unitsSold,
            }))}
          />
        )}
        <p className="dashboard-chart-link">
          <Link to={productosHref}>Ver ranking completo</Link>
        </p>
      </div>

      <div className="dashboard-chart-panel">
        {categories.loading && <p role="status">Consultando categorías…</p>}
        {categories.error !== null && (
          <div role="alert" className="dashboard-error">
            <p>{categories.error}</p>
            <button type="button" onClick={() => setCategoriesRetry((value) => value + 1)}>
              Reintentar categorías
            </button>
          </div>
        )}
        {categories.data !== null && (
          <BarChart
            title="Participación por categorías"
            description="Importe bruto por categoría vigente."
            valueLabel="Importe"
            formatValue={formatMxnCents}
            items={categories.data.items.map((item) => ({
              label: item.name,
              value: item.totalCents,
            }))}
          />
        )}
        <p className="dashboard-chart-link">
          <Link to={categoriasHref}>Ver participación completa</Link>
        </p>
      </div>
    </div>
  );
}
