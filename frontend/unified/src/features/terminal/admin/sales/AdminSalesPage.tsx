import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type PeriodRange } from '../dashboard/periods';
import { useDashboardPeriodFilter } from '../dashboard/periodFilter';
import { PeriodFilters } from '../dashboard/PeriodFilters';
import { parseAdminFilters } from '../navigation/adminSections';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  adminSectionHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';
import { SalesSeries } from '../analytics/SalesSeries';
import { AdminSalesHistory, type SalesPageLimit } from './AdminSalesHistory';

const VENTAS_SPACE = ADMIN_SPACES.ventas;
const VENTAS_SECTION_ITEMS = VENTAS_SPACE.sections.map((section) => ({
  id: section.id,
  label: section.label,
  href: adminSectionHref(VENTAS_SPACE, section.id),
}));

/**
 * Ventas administrativas (DA2-04/05): historial y analítica comparten el mismo
 * periodo y método; solo la sección activa se monta y consulta.
 */
export function AdminSalesPage({ now = () => new Date() }: { now?: () => Date } = {}) {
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
  const [limit, setLimit] = useState<SalesPageLimit>(20);
  const resolved = resolveAdminSection(VENTAS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  // Cambiar periodo o método remonta la sección activa: reinicia cursor,
  // detalle de ticket y descarta respuestas anteriores.
  const filterKey = `${filter.period.from}|${filter.period.to}|${filter.method}`;
  const period: PeriodRange = filter.period;
  const method = filter.method;

  return (
    <section className="admin-panel admin-sales" aria-labelledby="admin-sales-title">
      <header className="admin-sales-header">
        <div>
          <p className="admin-sales-eyebrow">Operación de ventas</p>
          <h2 id="admin-sales-title">Ventas</h2>
        </div>
        <p className="admin-sales-help">
          Consulta el historial paginado o la analítica del mismo periodo. Consultar un ticket no
          cobra ni emite un acceso nuevo; el detalle de una orden se abre en Pedidos.
        </p>
      </header>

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

      <SectionNav
        ariaLabel={VENTAS_SPACE.navLabel}
        items={VENTAS_SECTION_ITEMS}
        activeId={section}
      />

      {section === 'analitica' ? (
        <SalesSeries from={period.from} to={period.to} method={method} />
      ) : (
        <AdminSalesHistory
          key={filterKey}
          from={period.from}
          to={period.to}
          method={method}
          limit={limit}
          onLimitChange={setLimit}
        />
      )}
    </section>
  );
}
