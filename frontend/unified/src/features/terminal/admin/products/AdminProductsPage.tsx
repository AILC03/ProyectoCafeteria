import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PeriodFilters } from '../dashboard/PeriodFilters';
import { useDashboardPeriodFilter } from '../dashboard/periodFilter';
import { parseAdminFilters } from '../navigation/adminSections';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  adminSectionHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';
import { NoMovementProducts } from '../analytics/NoMovementProducts';
import { ProductRanking } from '../analytics/ProductRanking';

const PRODUCTOS_SPACE = ADMIN_SPACES.productos;
const PRODUCTOS_SECTION_ITEMS = PRODUCTOS_SPACE.sections.map((section) => ({
  id: section.id,
  label: section.label,
  href: adminSectionHref(PRODUCTOS_SPACE, section.id),
}));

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
  const parsed = parseAdminFilters(searchParams);
  const initialFilter =
    parsed.error === null
      ? {
          from: parsed.filters.from,
          to: parsed.filters.to,
          method: parsed.filters.method ?? ('ALL' as const),
        }
      : {};
  const filter = useDashboardPeriodFilter(now, initialFilter);
  const resolved = resolveAdminSection(PRODUCTOS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);


  return (
    <div className="admin-products-space">
      <SectionNav
        ariaLabel={PRODUCTOS_SPACE.navLabel}
        items={PRODUCTOS_SECTION_ITEMS}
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
