import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMxnCents } from '../../../../shared/utils/money';
import { BarChart } from '../charts/BarChart';
import { DonutChart } from '../charts/DonutChart';
import { formatInteger } from './periods';
import type { SummaryMethod } from './periodFilter';
import {
  getCategoryParticipation,
  type CategoryParticipationMetric,
  type DashboardCategoryParticipation,
} from '../analytics/categoriesApi';
import { ADMIN_SPACES, buildAdminHref } from '../navigation/adminSections';

/** Vista Categorías de Inicio (DA2-12): una consulta para dona y barras. */
export function HomeCategoriesView({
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
  const [metric, setMetric] = useState<CategoryParticipationMetric>('units');
  const [data, setData] = useState<DashboardCategoryParticipation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError(null);
    getCategoryParticipation({ from, to, metric, method }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError('La participación no está disponible. Inténtalo de nuevo.');
        }
      });
    return () => controller.abort();
  }, [from, to, method, metric, refresh, retry]);

  const format = metric === 'units' ? formatInteger : formatMxnCents;
  const valueLabel = metric === 'units' ? 'Unidades' : 'Importe';
  const participacionHref = buildAdminHref(ADMIN_SPACES.categorias, 'participacion', {
    from,
    to,
    ...(method === 'ALL' ? {} : { method }),
    metric,
  });

  return (
    <div className="dashboard-charts">
      <div className="dashboard-chart-panel dashboard-chart-panel-wide">
        <label className="dashboard-view-control">
          Métrica
          <select
            value={metric}
            onChange={(event) => setMetric(event.target.value as CategoryParticipationMetric)}
          >
            <option value="units">Unidades</option>
            <option value="amount">Importe bruto</option>
          </select>
        </label>
        {error !== null && (
          <div role="alert" className="dashboard-error">
            <p>{error}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)}>
              Reintentar participación
            </button>
          </div>
        )}
      </div>

      {data !== null && (
        <>
          <div className="dashboard-chart-panel">
            <DonutChart
              title="Distribución por categoría"
              description="Participación según la métrica elegida."
              valueLabel={valueLabel}
              formatValue={format}
              items={data.items.map((item) => ({
                label: item.name,
                value: metric === 'units' ? item.unitsSold : item.totalCents,
                sharePercent: item.sharePercent,
              }))}
            />
          </div>
          <div className="dashboard-chart-panel">
            <BarChart
              title="Comparación de categorías"
              description={`${valueLabel} por categoría; el detalle exacto está en «Ver datos».`}
              valueLabel={valueLabel}
              formatValue={format}
              items={data.items.map((item) => ({
                label: item.name,
                value: metric === 'units' ? item.unitsSold : item.totalCents,
                caption: `${item.sharePercent} %`,
              }))}
            />
          </div>
        </>
      )}

      <p className="dashboard-chart-link">
        <Link to={participacionHref}>Ver participación completa</Link>
      </p>
    </div>
  );
}
