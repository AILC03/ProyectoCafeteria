import { useEffect, useRef, useState } from 'react';
import {
  formatDashboardSummaryError,
  getDashboardSummary,
  type DashboardSummary as DashboardSummaryData,
} from './summaryApi';
import { useAdminPeriodUrl } from './useAdminPeriodUrl';
import { PeriodFilters } from './PeriodFilters';
import { SummaryCards } from './SummaryCards';
import { HomeCharts } from './HomeCharts';
import { HomeSalesView } from './HomeSalesView';
import { HomeProductsView } from './HomeProductsView';
import { HomeCategoriesView } from './HomeCategoriesView';
import { useSearchParams } from 'react-router-dom';
import { SectionExportButtons } from '../reports/SectionExportButtons';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  buildAdminHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';

const INICIO_SPACE = ADMIN_SPACES.inicio;

/**
 * Inicio administrativo (DA2-02/09).
 *
 * Conserva el bloque de resumen del periodo y muestra gráficas ejecutivas.
 * Las tablas operativas, la caja y el historial viven en sus módulos.
 */
export function DashboardSummary({ now = () => new Date() }: { now?: () => Date } = {}) {
  const filter = useAdminPeriodUrl(INICIO_SPACE, now);
  const { period, method } = filter;
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const resolved = resolveAdminSection(INICIO_SPACE, searchParams);
  const section = resolved.section;
  const request = useRef(0);

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  const filtersForLinks = {
    from: period.from,
    to: period.to,
    ...(method === 'ALL' ? {} : { method }),
  };
  const sectionItems = INICIO_SPACE.sections.map((item) => ({
    id: item.id,
    label: item.label,
    href: buildAdminHref(INICIO_SPACE, item.id, filtersForLinks),
  }));

  useEffect(() => {
    const id = request.current + 1;
    request.current = id;
    const controller = new AbortController();
    setSummary(null);
    setLoadError(null);
    setLoading(true);
    getDashboardSummary(
      {
        from: period.from,
        to: period.to,
        ...(method === 'ALL' ? {} : { method }),
      },
      controller.signal,
    )
      .then((data) => {
        if (request.current === id && !controller.signal.aborted) {
          setSummary(data);
          setLoading(false);
        }
      })
      .catch((reason: unknown) => {
        if (request.current !== id || controller.signal.aborted) return;
        setLoadError(formatDashboardSummaryError(reason));
        setLoading(false);
      });
    return () => controller.abort();
  }, [period, method, refresh]);

  function changeFilter(next: () => void): void {
    setSummary(null);
    setLoading(true);
    next();
  }

  return (
    <section aria-labelledby="admin-dashboard-title" className="admin-panel admin-dashboard report-section-panel">
      <div className="dashboard-heading report-section-header">
        <div>
          <p className="report-section-eyebrow">Resumen ejecutivo</p>
          <h2 id="admin-dashboard-title">Resumen del periodo</h2>
          <p className="report-section-help">
            Ventas registradas de la API. Importe bruto; no descuenta reembolsos.
          </p>
        </div>
        <div className="report-section-actions">
          <button type="button" className="report-export-btn" onClick={() => setRefresh((value) => value + 1)} disabled={loading}>
            {loading ? 'Consultando…' : 'Actualizar resumen'}
          </button>
          <SectionExportButtons
            pdfEndpoint="/admin/reports/export.pdf"
            xlsxEndpoint="/admin/reports/export.xlsx"
            query={`?${new URLSearchParams({
              from: period.from,
              to: period.to,
              ...(method === 'ALL' ? {} : { method }),
            }).toString()}`}
            fallbackBase="reporte-general"
          />
        </div>
      </div>

      <SectionNav ariaLabel={INICIO_SPACE.navLabel} items={sectionItems} activeId={section} />

      <PeriodFilters
        period={filter.period}
        method={filter.method}
        customStart={filter.customStart}
        customEnd={filter.customEnd}
        filterError={filter.filterError}
        onChoosePreset={(preset) => changeFilter(() => filter.choosePreset(preset))}
        onCustomStartChange={filter.changeCustomStart}
        onCustomEndChange={filter.changeCustomEnd}
        onApply={() => {
          if (!filter.applyCustom()) return;
          setSummary(null);
          setLoading(true);
        }}
        onMethodChange={(next) => changeFilter(() => filter.changeMethod(next))}
      />

      {loadError !== null && (
        <div role="alert" className="dashboard-error">
          <p>{loadError}</p>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {loading && <p role="status">Consultando resumen del periodo…</p>}

      {!loading && summary !== null && <SummaryCards summary={summary} />}

      {section === 'ventas' ? (
        <HomeSalesView from={period.from} to={period.to} method={method} summary={summary} refresh={refresh} />
      ) : section === 'productos' ? (
        <HomeProductsView from={period.from} to={period.to} method={method} refresh={refresh} />
      ) : section === 'categorias' ? (
        <HomeCategoriesView from={period.from} to={period.to} method={method} refresh={refresh} />
      ) : (
        <HomeCharts from={period.from} to={period.to} method={method} summary={summary} refresh={refresh} />
      )}
    </section>
  );
}
