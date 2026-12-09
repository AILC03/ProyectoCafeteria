import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, FileSpreadsheet, FileText, X } from 'lucide-react';
import { downloadReportFile, formatExecutiveReportError } from './reportsApi';

type ToastState = {
  kind: 'success' | 'error';
  message: string;
} | null;

export function SectionExportButtons({
  pdfEndpoint,
  xlsxEndpoint,
  query,
  fallbackBase,
}: {
  pdfEndpoint: string;
  xlsxEndpoint: string;
  query: string;
  fallbackBase: string;
}) {
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleDownload(format: 'pdf' | 'xlsx') {
    if (busy !== null) return;
    setBusy(format);
    setToast(null);
    try {
      const endpoint = format === 'pdf' ? pdfEndpoint : xlsxEndpoint;
      const result = await downloadReportFile(endpoint, query, format, fallbackBase);
      setToast({ kind: 'success', message: `Descargado: ${result.filename}` });
    } catch (err) {
      setToast({ kind: 'error', message: formatExecutiveReportError(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="report-export-actions">
        <button
          type="button"
          className="report-export-btn report-export-btn-primary"
          disabled={busy !== null}
          onClick={() => void handleDownload('pdf')}
        >
          <FileText size={15} aria-hidden="true" />
          <span>{busy === 'pdf' ? 'Generando PDF…' : 'Descargar PDF'}</span>
        </button>
        <button
          type="button"
          className="report-export-btn"
          disabled={busy !== null}
          onClick={() => void handleDownload('xlsx')}
        >
          <FileSpreadsheet size={15} aria-hidden="true" />
          <span>{busy === 'xlsx' ? 'Generando Excel…' : 'Descargar Excel'}</span>
        </button>
      </div>

      {toast &&
        createPortal(
          <div
            className={`report-toast report-toast-${toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
          >
            {toast.kind === 'success' ? (
              <CheckCircle2 size={18} className="report-toast-icon" aria-hidden="true" />
            ) : (
              <AlertCircle size={18} className="report-toast-icon" aria-hidden="true" />
            )}
            <span className="report-toast-text">{toast.message}</span>
            <button
              type="button"
              className="report-toast-close"
              aria-label="Cerrar notificación"
              onClick={() => setToast(null)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
