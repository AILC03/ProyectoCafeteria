import { useEffect, useRef, useState } from 'react';
import {
  formatDashboardSummaryError,
  getDashboardSummary,
  type DashboardSummary as DashboardSummaryData,
} from './summaryApi';
import { useDashboardPeriodFilter } from './periodFilter';
import { PeriodFilters } from './PeriodFilters';
import { SummaryCards } from './SummaryCards';
import { HomeCharts } from './HomeCharts';
import { HomeSalesView } from './HomeSalesView';
import { HomeProductsView } from './HomeProductsView';
import { HomeCategoriesView } from './HomeCategoriesView';
import { useSearchParams } from 'react-router-dom';
import { ADMIN_SPACES, adminSectionHref, resolveAdminSection } from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';

const INICIO_SPACE = ADMIN_SPACES.inicio;
const INICIO_SECTIONS = INICIO_SPACE.sections.map((section) => ({ id: section.id, label: section.label, href: adminSectionHref(INICIO_SPACE, section.id) }));

/**
 * Inicio administrativo (DA2-02/09).
 *
 * Conserva el bloque de resumen del periodo y muestra gráficas ejecutivas.
 * Las tablas operativas, la caja y el historial viven en sus módulos.
 */
export function DashboardSummary({ now = () => new Date() }: { now?: () => Date } = {}) {
  const filter = useDashboardPeriodFilter(now);
  const { period, method } = filter;
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [searchParams] = useSearchParams();
  const section = resolveAdminSection(INICIO_SPACE, searchParams).section;
  const request = useRef(0);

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
    <section aria-labelledby="admin-dashboard-title" className="admin-dashboard">
      <div className="dashboard-heading">
        <div>
          <h2 id="admin-dashboard-title">Resumen del periodo</h2>
          <p>Ventas registradas de la API. Importe bruto; no descuenta reembolsos.</p>
        </div>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={loading}>
          {loading ? 'Consultando…' : 'Actualizar resumen'}
        </button>
      </div>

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

      <SectionNav ariaLabel={INICIO_SPACE.navLabel} items={INICIO_SECTIONS} activeId={section} />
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
