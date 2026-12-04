import { ChartFrame } from './ChartFrame';
import { donutArcs } from './exactScale';

const RADIUS = 60;
const STROKE = 22;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export type DonutItem = {
  label: string;
  value: string;
  /** Participación ya calculada por el backend; no se recalcula aquí. */
  sharePercent?: string;
};

/**
 * Dona de composición (DA2-03). Los ángulos usan magnitudes exactas y las
 * participaciones mostradas conservan el valor del servidor cuando existe.
 */
export function DonutChart({
  items,
  formatValue,
  valueLabel,
  title,
  description,
  centerLabel,
}: {
  items: readonly DonutItem[];
  formatValue: (value: string) => string;
  valueLabel: string;
  title: string;
  description?: string;
  centerLabel?: string;
}) {
  const arcs = items.length === 0 ? [] : donutArcs(items.map((item) => item.value), CIRCUMFERENCE);
  const empty = arcs.every((arc) => arc.length === 0);
  const summary = empty
    ? `${title}: sin base para graficar.`
    : `${title}: ${items.length} segmentos; total ${valueLabel}.`;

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
              {items.some((item) => item.sharePercent !== undefined) && (
                <th scope="col">Participación</th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.label}-${index}`}>
                <th scope="row">{item.label}</th>
                <td>{formatValue(item.value)}</td>
                {items.some((entry) => entry.sharePercent !== undefined) && (
                  <td>{item.sharePercent === undefined ? '—' : `${item.sharePercent} %`}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {empty ? (
        <p className="admin-chart-empty" role="status">
          Sin base para graficar.
        </p>
      ) : (
        <div className="admin-donut-wrap">
          <div className="admin-donut-chart">
            <svg
              className="admin-chart-svg admin-donut"
              viewBox="0 0 160 160"
              aria-hidden="true"
              focusable="false"
            >
              <circle
                cx="80"
                cy="80"
                r={RADIUS}
                fill="none"
                strokeWidth={STROKE}
                className="admin-donut-track"
              />
              {arcs.map((arc, index) =>
                arc.length <= 0 ? null : (
                  <circle
                    key={items[index]!.label}
                    cx="80"
                    cy="80"
                    r={RADIUS}
                    fill="none"
                    strokeWidth={STROKE}
                    className={`admin-donut-segment admin-chart-series-${(index % 6) + 1}`}
                    strokeDasharray={`${arc.length} ${CIRCUMFERENCE - arc.length}`}
                    strokeDashoffset={-arc.start}
                    transform="rotate(-90 80 80)"
                  />
                ),
              )}
            </svg>
            {centerLabel !== undefined && <p className="admin-donut-center">{centerLabel}</p>}
          </div>
          <ul className="admin-donut-legend">
            {items.map((item, index) => (
              <li key={`${item.label}-${index}`}>
                <span
                  className={`admin-donut-swatch admin-chart-series-${(index % 6) + 1}`}
                  aria-hidden="true"
                />
                <span className="admin-donut-label">{item.label}</span>
                <span className="admin-donut-value">
                  {formatValue(item.value)}
                  {item.sharePercent === undefined ? '' : ` · ${item.sharePercent} %`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartFrame>
  );
}
