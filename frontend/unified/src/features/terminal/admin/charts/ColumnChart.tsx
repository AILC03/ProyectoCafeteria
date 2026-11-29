import { ChartFrame } from './ChartFrame';
import { maxExact, scaledLength } from './exactScale';

const COLUMN_HEIGHT = 160;

export type ColumnItem = {
  label: string;
  value: string;
};

/**
 * Columnas verticales desde cero (DA2-03). Pensadas para intervalos de tiempo
 * (por ejemplo tickets por hora); los valores exactos quedan en la tabla.
 */
export function ColumnChart({
  items,
  formatValue,
  valueLabel,
  title,
  description,
}: {
  items: readonly ColumnItem[];
  formatValue: (value: string) => string;
  valueLabel: string;
  title: string;
  description?: string;
}) {
  const max = maxExact(items.map((item) => item.value));
  const empty = max === '0' || items.length === 0;
  const summary = empty
    ? `${title}: sin valores en el periodo.`
    : `${title}: ${items.length} intervalos; máximo ${formatValue(max)}; unidad ${valueLabel}.`;

  return (
    <ChartFrame
      title={title}
      description={description}
      summary={summary}
      table={
        <table className="admin-chart-table">
          <caption>{title} — datos exactos</caption>
          <thead>
            <tr>
              <th scope="col">Intervalo</th>
              <th scope="col">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.label}-${index}`}>
                <th scope="row">{item.label}</th>
                <td>{formatValue(item.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {empty ? (
        <p className="admin-chart-empty" role="status">
          Sin valores para graficar.
        </p>
      ) : (
        <div className="admin-chart-columns-wrap">
          <p className="admin-chart-scale">
            {valueLabel}: 0 – {formatValue(max)}
          </p>
          <ul className="admin-columns">
            {items.map((item, index) => (
              <li key={`${item.label}-${index}`} className="admin-column">
                <span className="admin-column-track" aria-hidden="true">
                  <span
                    className={`admin-column-fill admin-chart-series-${(index % 6) + 1}`}
                    style={{
                      height: `${scaledLength(item.value, max, COLUMN_HEIGHT, 2).toFixed(2)}px`,
                    }}
                  />
                </span>
                {items.length <= 12 && (
                  <span className="admin-column-label">{item.label}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartFrame>
  );
}
