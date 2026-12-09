import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type PeriodRange } from '../dashboard/periods';
import { useAdminPeriodUrl } from '../dashboard/useAdminPeriodUrl';
import { PeriodFilters } from '../dashboard/PeriodFilters';
import { parseAdminFilters } from '../navigation/adminSections';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  buildAdminHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';
import { SectionExportButtons } from '../reports/SectionExportButtons';
import { AdminSalesAnalytics, type SeriesMetric } from './AdminSalesAnalytics';
import { AdminSalesHistory, type SalesPageLimit } from './AdminSalesHistory';

const VENTAS_SPACE = ADMIN_SPACES.ventas;

/**
 * Ventas administrativas (DA2-04/05): historial y analítica comparten el mismo
 * periodo y método; solo la sección activa se monta y consulta.
 */
export function AdminSalesPage({ now = () => new Date() }: { now?: () => Date } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = useAdminPeriodUrl(VENTAS_SPACE, now);
  const parsed = parseAdminFilters(searchParams);
  const [limit, setLimit] = useState<SalesPageLimit>(20);
  const resolved = resolveAdminSection(VENTAS_SPACE, searchParams);
  const section = resolved.section;

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  const metricFromUrl = parsed.filters.metric;
  const initialMetric: SeriesMetric =
    metricFromUrl === 'tickets' || metricFromUrl === 'units' || metricFromUrl === 'amount'
      ? metricFromUrl
      : 'amount';
  const initialGranularity = parsed.filters.granularity ?? 'hour';
  const filtersForLinks = {
    from: filter.period.from,
    to: filter.period.to,
    ...(filter.method === 'ALL' ? {} : { method: filter.method }),
    metric: initialMetric,
    granularity: initialGranularity,
  };
  const sectionItems = VENTAS_SPACE.sections.map((item) => ({
    id: item.id,
    label: item.label,
    href: buildAdminHref(VENTAS_SPACE, item.id, filtersForLinks),
  }));

  // Cambiar periodo o método remonta la sección activa: reinicia cursor,
  // detalle de ticket y descarta respuestas anteriores.
  const filterKey = `${filter.period.from}|${filter.period.to}|${filter.method}`;
  const period: PeriodRange = filter.period;
  const method = filter.method;

  return (
    <section className="admin-panel admin-sales report-section-panel" aria-labelledby="admin-sales-title">
      <header className="admin-sales-header report-section-header">
        <div>
          <p className="admin-sales-eyebrow">Operación de ventas</p>
          <h2 id="admin-sales-title">Ventas</h2>
          <p className="report-section-help">
            Consulta el historial paginado o la analítica del mismo periodo. El detalle de una orden se abre en Pedidos.
          </p>
        </div>
        <SectionExportButtons
          pdfEndpoint="/admin/reports/export.pdf"
          xlsxEndpoint="/admin/reports/export.xlsx"
          query={`?${new URLSearchParams({
            from: period.from,
            to: period.to,
            granularity: initialGranularity,
            sections: 'resumen,serie,ventas',
            title: 'Reporte de Ventas',
            ...(method === 'ALL' ? {} : { method }),
          }).toString()}`}
          fallbackBase="reporte-ventas"
        />
      </header>

      <SectionNav
        ariaLabel={VENTAS_SPACE.navLabel}
        items={sectionItems}
        activeId={section}
      />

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

      {section === 'analitica' ? (
        <AdminSalesAnalytics
          from={period.from}
          to={period.to}
          method={method}
          initialMetric={initialMetric}
          initialGranularity={initialGranularity}
          onMetricChange={(next) => filter.setFilters({ metric: next })}
          onGranularityChange={(next) => filter.setFilters({ granularity: next })}
        />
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
