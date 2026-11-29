import { ChartFrame } from './ChartFrame';
import { maxExact, scaledLength } from './exactScale';

export type BarItem = {
  label: string;
  value: string;
  /** Texto secundario opcional, por ejemplo categoría o posición. */
  caption?: string;
};

function withCaption(label: string, caption?: string): string {
  return caption === undefined ? label : `${label} · ${caption}`;
}

/**
 * Barras horizontales desde cero (DA2-03). Adecuado para rankings y categorías
 * con nombres largos; el nombre completo permanece en el texto y en la tabla.
 */
export function BarChart({
  items,
  formatValue,
  valueLabel,
  title,
  description,
}: {
  items: readonly BarItem[];
  formatValue: (value: string) => string;
  valueLabel: string;
  title: string;
  description?: string;
}) {
  const max = maxExact(items.map((item) => item.value));
  const empty = max === '0' || items.length === 0;
  const summary = empty
    ? `${title}: sin valores para graficar.`
    : `${title}: ${items.length} elementos; máximo ${formatValue(max)}; unidad ${valueLabel}.`;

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
              <th scope="col">Elemento</th>
              <th scope="col">{valueLabel}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.label}-${index}`}>
                <th scope="row">{withCaption(item.label, item.caption)}</th>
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
        <ul className="admin-bars">
          {items.map((item, index) => (
            <li key={`${item.label}-${index}`} className="admin-bar-row">
              <span className="admin-bar-label">{withCaption(item.label, item.caption)}</span>
              <span className="admin-bar-track" aria-hidden="true">
                <span
                  className={`admin-bar-fill admin-chart-series-${(index % 6) + 1}`}
                  style={{ width: `${scaledLength(item.value, max, 100, 2).toFixed(2)}%` }}
                />
              </span>
              <span className="admin-bar-value">{formatValue(item.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </ChartFrame>
  );
}
