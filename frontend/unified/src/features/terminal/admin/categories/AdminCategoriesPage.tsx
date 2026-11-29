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
import { CategoryParticipation } from '../analytics/CategoryParticipation';

const CATEGORIAS_SPACE = ADMIN_SPACES.categorias;

/**
 * Categorías (DA2-07): catálogo CRUD y participación por categoría.
 *
 * El catálogo nunca se filtra por el periodo analítico; los filtros solo
 * envuelven la sección de participación.
 */
export function AdminCategoriesPage({
  now = () => new Date(),
  catalog,
}: {
  now?: () => Date;
  /** Catálogo CRUD existente, inyectado para evitar dependencias circulares. */
  catalog?: ReactNode;
} = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = useAdminPeriodUrl(CATEGORIAS_SPACE, now);
  const parsed = parseAdminFilters(searchParams);
  const resolved = resolveAdminSection(CATEGORIAS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  const metricFromUrl = parsed.filters.metric;
  const initialMetric: 'amount' | 'units' = metricFromUrl === 'amount' ? 'amount' : 'units';
  const filtersForLinks = {
    from: filter.period.from,
    to: filter.period.to,
    ...(filter.method === 'ALL' ? {} : { method: filter.method }),
    metric: initialMetric,
  };
  const sectionItems = CATEGORIAS_SPACE.sections.map((item) => ({
    id: item.id,
    label: item.label,
    href: buildAdminHref(CATEGORIAS_SPACE, item.id, filtersForLinks),
  }));

  return (
    <div className="admin-categories-space">
      <SectionNav
        ariaLabel={CATEGORIAS_SPACE.navLabel}
        items={sectionItems}
        activeId={section}
      />

      {section === 'catalogo' ? (
        catalog
      ) : (
        <>
          <h2 id="admin-categories-analysis-title" className="admin-categories-analysis-title">
            Análisis de categorías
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
          <CategoryParticipation
            from={filter.period.from}
            to={filter.period.to}
            method={filter.method}
            initialMetric={initialMetric}
            onMetricChange={(next) => filter.setFilters({ metric: next })}
          />
        </>
      )}
    </div>
  );
}
