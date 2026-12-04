import type { ReactNode } from 'react';

/**
 * Marco accesible de una gráfica (DA2-03).
 *
 * La representación visual queda descrita por `summary` (role="img") y los datos
 * exactos se ofrecen plegados en una tabla, sin una segunda consulta.
 */
export function ChartFrame({
  title,
  description,
  summary,
  table,
  children,
}: {
  title: string;
  description?: string;
  summary: string;
  table: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="admin-chart-frame">
      <figcaption className="admin-chart-heading">
        <span className="admin-chart-title">{title}</span>
        {description !== undefined && (
          <span className="admin-chart-description">{description}</span>
        )}
      </figcaption>
      <div className="admin-chart-visual" role="img" aria-label={summary}>
        {children}
      </div>
      <details className="admin-chart-data">
        <summary>Ver datos</summary>
        {table}
      </details>
    </figure>
  );
}
