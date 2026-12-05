import { useEffect, useState } from 'react';
import { apiFetch } from '../../../shared/api/client';
import { buildPreparationQuery, formatKitchenError, UnverifiableKitchenResponseError } from './kitchenApi';

type CompletedOrder = {
  id: string;
  folio: string;
  customerName: string | null;
  guestName: string | null;
  readyAt: string;
  items: Array<{ productName: string; quantity: number; options: Array<{ groupName: string; optionName: string }> }>;
};
type HistoryPage = { data: CompletedOrder[]; page: { limit: number; nextCursor: string | null } };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseKitchenHistory(value: unknown): HistoryPage {
  if (!record(value) || !Array.isArray(value.data) || !record(value.page)
    || !Number.isInteger(value.page.limit) || Number(value.page.limit) < 1 || Number(value.page.limit) > 100
    || !(value.page.nextCursor === null || typeof value.page.nextCursor === 'string' && value.page.nextCursor.length > 0)) {
    throw new UnverifiableKitchenResponseError();
  }
  for (const order of value.data) {
    if (!record(order) || typeof order.id !== 'string' || !/^[1-9][0-9]{0,18}$/.test(order.id)
      || typeof order.folio !== 'string' || !/^A[0-9]{6,}$/.test(order.folio)
      || !(order.customerName === null || typeof order.customerName === 'string' && order.customerName.length > 0 && order.customerName.length <= 120)
      || !(order.guestName === null || typeof order.guestName === 'string' && order.guestName.length > 0 && order.guestName.length <= 120)
      || typeof order.readyAt !== 'string' || !Number.isFinite(Date.parse(order.readyAt))
      || !Array.isArray(order.items) || order.items.length < 1) throw new UnverifiableKitchenResponseError();
    for (const item of order.items) {
      if (!record(item) || typeof item.productName !== 'string' || !Number.isInteger(item.quantity)
        || Number(item.quantity) < 1 || Number(item.quantity) > 99 || !Array.isArray(item.options)) throw new UnverifiableKitchenResponseError();
      for (const option of item.options) {
        if (!record(option) || typeof option.groupName !== 'string' || typeof option.optionName !== 'string') throw new UnverifiableKitchenResponseError();
      }
    }
  }
  return value as HistoryPage;
}

export function KitchenHistory() {
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [index, setIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPage(null);
    void apiFetch<unknown>(`/preparation/orders/history${buildPreparationQuery(20, cursors[index] ?? undefined)}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setPage(parseKitchenHistory(result)); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(formatKitchenError(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cursors, index, revision]);

  // Reconsultar la ventana móvil: nunca mantener indefinidamente pedidos que ya salieron de las 2h.
  useEffect(() => {
    const timer = window.setInterval(() => { setCursors([null]); setIndex(0); setRevision((current) => current + 1); }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return <section className="kitchen-history" aria-labelledby="kitchen-history-title">
    <header className="kitchen-page-header kitchen-history-header">
      <div><h2 id="kitchen-history-title">Pedidos anteriores</h2>
        <p>Los pedidos que ya terminaste, en un solo lugar.</p></div>
      <button type="button" className="secondary-button" disabled={loading}
        onClick={() => { setCursors([null]); setIndex(0); setRevision((current) => current + 1); }}>Actualizar historial</button>
    </header>
    <div className="kitchen-history-context"><span className="kitchen-history-window"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.7" /><path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>Últimas 2 horas</span>
      <span>Solo consulta. Se actualiza cada minuto.</span></div>
    {loading && <p className="kitchen-history-empty" role="status">Consultando pedidos anteriores…</p>}
    {error !== null && <p role="alert">{error}</p>}
    {!loading && page?.data.length === 0 && <div className="kitchen-history-empty" role="status"><strong>Aún no hay pedidos terminados</strong><p>Los pedidos aparecerán aquí al marcarlos como LISTO y permanecerán durante 2 horas.</p></div>}
    <div className="kitchen-history-list">
      {page?.data.map((order) => <article className="kitchen-history-order" key={order.id}>
        <div className="kitchen-history-order-heading"><div><span className="kitchen-completed-label"><span aria-hidden="true">✓</span> Terminado</span><h3>Orden {order.folio}</h3><p>{order.customerName !== null ? `Cliente: ${order.customerName}` : order.guestName !== null ? `Invitado: ${order.guestName}` : 'Sin cliente'}</p></div>
          <time dateTime={order.readyAt} title={new Date(order.readyAt).toLocaleString('es-MX')}><span>Finalizado</span><strong>{new Date(order.readyAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })}</strong></time></div>
        <div className="kitchen-history-order-content"><ul className="kitchen-items">
          {order.items.map((item, i) => <li key={i}>
            <span>{item.quantity} × {item.productName}</span>
            {item.options.length > 0 && <small>{item.options.map((option) => `${option.groupName}: ${option.optionName}`).join(' · ')}</small>}
          </li>)}
        </ul></div>
      </article>)}
    </div>
    {!loading && page !== null && page.data.length > 0 && <nav className="kitchen-history-pagination" aria-label="Páginas de pedidos anteriores">
      <button type="button" className="secondary-button" disabled={loading || index === 0} onClick={() => setIndex((current) => current - 1)}>Página anterior</button>
      <span>Página {index + 1}</span>
      <button type="button" className="secondary-button" disabled={loading || page?.page.nextCursor == null} onClick={() => {
        if (!page?.page.nextCursor) return;
        setCursors((current) => [...current.slice(0, index + 1), page.page.nextCursor]);
        setIndex((current) => current + 1);
      }}>Página siguiente</button>
    </nav>}
  </section>;
}
