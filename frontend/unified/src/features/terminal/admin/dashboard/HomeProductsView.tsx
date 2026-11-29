import { useEffect, useState } from 'react';
import { formatMxnCents } from '../../../../shared/utils/money';
import { BarChart } from '../charts/BarChart';
import { formatInteger } from './periods';
import type { SummaryMethod } from './periodFilter';
import {
  getProductRanking,
  type ProductRanking,
  type ProductRankingDirection,
  type ProductRankingMetric,
  type ProductRankingTop,
} from '../analytics/rankingApi';

type Resource = { data: ProductRanking | null; error: string | null };

/** Vista Productos de Inicio (DA2-11): más y menos vendidos con movimiento. */
export function HomeProductsView({
  from,
  to,
  method,
  refresh,
}: {
  from: string;
  to: string;
  method: SummaryMethod;
  refresh: number;
}) {
  const [metric, setMetric] = useState<ProductRankingMetric>('units');
  const [top, setTop] = useState<ProductRankingTop>('5');
  const [topResource, setTopResource] = useState<Resource>({ data: null, error: null });
  const [bottomResource, setBottomResource] = useState<Resource>({ data: null, error: null });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = (direction: ProductRankingDirection, set: (value: Resource) => void) => {
      set({ data: null, error: null });
      getProductRanking(
        {
          from,
          to,
          metric,
          direction,
          top,
          ...(method === 'ALL' ? {} : { method }),
        },
        controller.signal,
      )
        .then((data) => {
          if (!controller.signal.aborted) set({ data, error: null });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          set({
            data: null,
            error:
              direction === 'top'
                ? 'El ranking de más vendidos no está disponible.'
                : 'El ranking de menos vendidos no está disponible.',
          });
        });
    };
    load('top', setTopResource);
    load('bottom', setBottomResource);
    return () => controller.abort();
  }, [from, to, method, metric, top, refresh, retry]);

  const format = metric === 'amount' ? formatMxnCents : formatInteger;
  const valueLabel = metric === 'amount' ? 'Importe' : 'Unidades';

  return (
    <div className="dashboard-charts">
      <div className="dashboard-chart-panel dashboard-chart-panel-wide dashboard-view-controls">
        <label className="dashboard-view-control">
          Métrica
          <select
            value={metric}
            onChange={(event) => setMetric(event.target.value as ProductRankingMetric)}
          >
            <option value="units">Unidades</option>
            <option value="amount">Importe bruto</option>
          </select>
        </label>
        <label className="dashboard-view-control">
          Cantidad
          <select
            value={top}
            onChange={(event) => setTop(event.target.value as ProductRankingTop)}
          >
            <option value="5">5</option>
            <option value="10">10</option>
            <option value="20">20</option>
          </select>
        </label>
      </div>

      <div className="dashboard-chart-panel">
        {topResource.error !== null && <p role="alert">{topResource.error}</p>}
        {topResource.data !== null && (
          <BarChart
            title="Más vendidos"
            description={`Top ${top} por ${valueLabel.toLowerCase()}.`}
            valueLabel={valueLabel}
            formatValue={format}
            items={topResource.data.items.map((item) => ({
              label: item.name,
              value: metric === 'amount' ? item.totalCents : item.unitsSold,
            }))}
          />
        )}
      </div>

      <div className="dashboard-chart-panel">
        {bottomResource.error !== null && <p role="alert">{bottomResource.error}</p>}
        {bottomResource.data !== null && (
          <BarChart
            title="Menos vendidos con movimiento"
            description="Excluye productos sin ventas en el periodo."
            valueLabel={valueLabel}
            formatValue={format}
            items={bottomResource.data.items.map((item) => ({
              label: item.name,
              value: metric === 'amount' ? item.totalCents : item.unitsSold,
            }))}
          />
        )}
      </div>

      {(topResource.error !== null || bottomResource.error !== null) && (
        <button type="button" onClick={() => setRetry((value) => value + 1)}>
          Reintentar rankings
        </button>
      )}
    </div>
  );
}
