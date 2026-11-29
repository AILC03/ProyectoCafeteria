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
import { CategoryParticipation } from '../analytics/CategoryParticipation';

const CATEGORIAS_SPACE = ADMIN_SPACES.categorias;
const CATEGORIAS_SECTION_ITEMS = CATEGORIAS_SPACE.sections.map((section) => ({
  id: section.id,
  label: section.label,
  href: adminSectionHref(CATEGORIAS_SPACE, section.id),
}));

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
  const resolved = resolveAdminSection(CATEGORIAS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);


  return (
    <div className="admin-categories-space">
      <SectionNav
        ariaLabel={CATEGORIAS_SPACE.navLabel}
        items={CATEGORIAS_SECTION_ITEMS}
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
          />
        </>
      )}
    </div>
  );
}
