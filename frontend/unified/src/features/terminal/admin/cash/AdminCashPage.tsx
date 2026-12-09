import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CashSessionPanel } from '../../cash/CashSessionPanel';
import {
  ADMIN_SECTION_PARAM,
  ADMIN_SPACES,
  adminSectionHref,
  resolveAdminSection,
} from '../navigation/adminSections';
import { SectionNav } from '../navigation/SectionNav';
import { CashHistory } from './CashHistory';
import { SectionExportButtons } from '../reports/SectionExportButtons';
import { defaultPeriod, periodQuery } from '../dashboard/periods';
import { buildCashReportQuery } from '../reports/reportsApi';

const CAJA_SPACE = ADMIN_SPACES.caja;
const CAJA_SECTION_ITEMS = CAJA_SPACE.sections.map((section) => ({
  id: section.id,
  label: section.label,
  href: adminSectionHref(CAJA_SPACE, section.id),
}));

/**
 * Caja administrativa (DA2-08).
 *
 * Solo se monta la sección activa: Historial no consulta al abrir el turno y el
 * turno no ejecuta la consulta del historial. La entrada por defecto sigue
 * siendo Historial.
 */
export function AdminCashPage({ now = () => new Date() }: { now?: () => Date } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const resolved = resolveAdminSection(CAJA_SPACE, searchParams);
  const section = resolved.section;
  const isTurn = section === 'turno';

  useEffect(() => {
    if (!resolved.invalid) return;
    const next = new URLSearchParams(searchParams);
    next.delete(ADMIN_SECTION_PARAM);
    setSearchParams(next, { replace: true });
  }, [resolved.invalid, searchParams, setSearchParams]);

  return (
    <section className="admin-panel admin-cash report-section-panel" aria-labelledby="admin-cash-title">
      <header className="admin-cash-header report-section-header">
        <div>
          <p className="admin-cash-eyebrow">Supervisión de efectivo</p>
          <h2 id="admin-cash-title">{isTurn ? 'Caja del turno' : 'Historial de caja'}</h2>
          <p className="report-section-help">
            {isTurn
              ? 'Abre, consulta o cierra la caja activa. El servidor confirma cada importe.'
              : 'Consulta cierres, faltantes y sobrantes. La operación de caja se realiza en «Caja del turno».'}
          </p>
        </div>
        {!isTurn && (
          <SectionExportButtons
            pdfEndpoint="/admin/reports/cash/export.pdf"
            xlsxEndpoint="/admin/reports/cash/export.xlsx"
            query={buildCashReportQuery(periodQuery(defaultPeriod(now())))}
            fallbackBase="reporte-caja"
          />
        )}
      </header>

      <SectionNav ariaLabel={CAJA_SPACE.navLabel} items={CAJA_SECTION_ITEMS} activeId={section} />

      {isTurn ? <CashSessionPanel /> : <CashHistory now={now} />}
    </section>
  );
}
