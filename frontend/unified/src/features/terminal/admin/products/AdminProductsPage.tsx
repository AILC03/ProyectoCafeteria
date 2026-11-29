import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PeriodFilters } from '../dashboard/PeriodFilters';
import { useAdminPeriodUrl } from '../dashboard/useAdminPeriodUrl';
import { parseAdminFilters } from '../navigation/adminSections';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  buildAdminHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';
import { NoMovementProducts } from '../analytics/NoMovementProducts';
import { ProductRanking } from '../analytics/ProductRanking';

const PRODUCTOS_SPACE = ADMIN_SPACES.productos;

/**
 * Productos (DA2-06): catálogo CRUD, ranking y productos sin movimiento.
 *
 * Los filtros de periodo/método solo envuelven las secciones analíticas; el
 * catálogo nunca se filtra silenciosamente por ellos.
 */
export function AdminProductsPage({
  now = () => new Date(),
  catalog,
}: {
  now?: () => Date;
  /** Catálogo CRUD existente, inyectado para evitar dependencias circulares. */
  catalog: ReactNode;
} = { catalog: null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = useAdminPeriodUrl(PRODUCTOS_SPACE, now);
  const parsed = parseAdminFilters(searchParams);
  const resolved = resolveAdminSection(PRODUCTOS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  const metricFromUrl = parsed.filters.metric;
  const initialMetric: 'amount' | 'units' = metricFromUrl === 'amount' ? 'amount' : 'units';
  const initialDirection = parsed.filters.direction ?? 'top';
  const initialTop = parsed.filters.top ?? '5';
  const filtersForLinks = {
    from: filter.period.from,
    to: filter.period.to,
    ...(filter.method === 'ALL' ? {} : { method: filter.method }),
    metric: initialMetric,
    direction: initialDirection,
    top: initialTop,
  };
  const sectionItems = PRODUCTOS_SPACE.sections.map((item) => ({
    id: item.id,
    label: item.label,
    href: buildAdminHref(PRODUCTOS_SPACE, item.id, filtersForLinks),
  }));

  return (
    <div className="admin-products-space">
      <SectionNav
        ariaLabel={PRODUCTOS_SPACE.navLabel}
        items={sectionItems}
        activeId={section}
      />

      {section === 'catalogo' ? (
        catalog
      ) : (
        <>
          <h2 id="admin-products-analysis-title" className="admin-products-analysis-title">
            Análisis de productos
          </h2>
          <PeriodFilters
            period={filter.period}
            method={filter.method}
            customStart={filter.customStart}
            customEnd={filter.customEnd}
            filterError={filter.filterError}
            onChoosePreset={filter.choosePreset}
            onCustomStartChange={filter.changeCustomStart}
            onCustomEndChange={filter.changeCustomEnd}
            onApply={() => {
              filter.applyCustom();
            }}
            onMethodChange={filter.changeMethod}
          />
          {section === 'ranking' ? (
            <ProductRanking
              from={filter.period.from}
              to={filter.period.to}
              method={filter.method}
              initialMetric={initialMetric}
              initialDirection={initialDirection}
              initialTop={initialTop}
              onFiltersChange={(next) => {
                filter.setFilters({
                  metric: next.metric,
                  direction: next.direction,
                  top: next.top,
                });
              }}
            />
          ) : (
            <NoMovementProducts
              from={filter.period.from}
              to={filter.period.to}
              method={filter.method}
            />
          )}
        </>
      )}
    </div>
  );
}
