import { ChartFrame } from './ChartFrame';
import { maxExact, scaledLength } from './exactScale';

const WIDTH = 800;
const HEIGHT = 240;

export type LinePoint = {
  label: string;
  value: string;
  /** Nota exacta del intervalo (parcial, hora repetida, etc.). */
  note?: string;
};

/**
 * Serie de línea con eje vertical desde cero (DA2-03). Un solo punto se dibuja
 * como marcador, nunca como una línea artificial entre dos valores.
 */
export function LineChart({
  points,
  formatValue,
  valueLabel,
  title,
  description,
}: {
  points: readonly LinePoint[];
  formatValue: (value: string) => string;
  valueLabel: string;
  title: string;
  description?: string;
}) {
  const max = maxExact(points.map((point) => point.value));
  const empty = max === '0' || points.length === 0;
  const xs = points.map((_, index) =>
    points.length === 1 ? WIDTH / 2 : (index / (points.length - 1)) * WIDTH,
  );
  const ys = points.map((point) => HEIGHT - scaledLength(point.value, max, HEIGHT));
  const path = points
    .map((_, index) => `${index === 0 ? 'M' : 'L'}${xs[index]!.toFixed(2)} ${ys[index]!.toFixed(2)}`)
    .join(' ');

  const summary = empty
    ? `${title}: sin valores en el periodo.`
    : `${title}: ${points.length} intervalos; máximo ${formatValue(max)}; unidad ${valueLabel}.`;
  const hasNotes = points.some((point) => point.note !== undefined);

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
              {hasNotes && <th scope="col">Nota</th>}
            </tr>
          </thead>
          <tbody>
            {points.map((point, index) => (
              <tr key={`${point.label}-${index}`}>
                <th scope="row">{point.label}</th>
                <td>{formatValue(point.value)}</td>
                {hasNotes && <td>{point.note ?? 'Completo'}</td>}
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
        <div className="admin-chart-line-wrap">
          <p className="admin-chart-scale">
            {valueLabel}: 0 – {formatValue(max)}
          </p>
          <svg
            className="admin-chart-svg admin-chart-line"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <line
              x1="0"
              y1={HEIGHT - 0.5}
              x2={WIDTH}
              y2={HEIGHT - 0.5}
              className="admin-chart-axis"
              vectorEffect="non-scaling-stroke"
            />
            {points.length === 1 ? (
              <circle cx={xs[0]} cy={ys[0]} r="5" className="admin-chart-line-point" />
            ) : (
              <path d={path} className="admin-chart-line-path" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
        </div>
      )}
    </ChartFrame>
  );
}
