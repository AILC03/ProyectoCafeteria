import { useEffect, useRef, useState } from 'react';
import {
  formatKitchenError,
  listPreparationParts,
  markPreparationPartReady,
  type PreparationAreaBoard,
  type PreparationPart,
} from './kitchenApi';

export function PreparationColumn({ area }: { area: PreparationAreaBoard }) {
  const [items, setItems] = useState<PreparationPart[]>([]);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [index, setIndex] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const request = useRef(0);
  const pendingParts = Number(area.pendingParts);

  useEffect(() => {
    const controller = new AbortController();
    const current = ++request.current;
    setLoading(true);
    setError(null);
    listPreparationParts(area.id, 20, cursors[index] ?? undefined, controller.signal)
      .then((page) => {
        if (controller.signal.aborted || current !== request.current) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted && current === request.current) setError(formatKitchenError(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted && current === request.current) setLoading(false);
      });
    return () => controller.abort();
  }, [area.id, cursors, index, refresh]);

  async function close(part: PreparationPart): Promise<void> {
    if (busy !== null) return;
    setBusy(part.id);
    setError(null);
    setNotice(null);
    try {
      await markPreparationPartReady(part.id);
      setNotice(`Parte de ${part.folio} completada.`);
      setItems((current) => current.filter((item) => item.id !== part.id));
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(formatKitchenError(reason));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="kitchen-area-column" aria-labelledby={`kitchen-area-${area.id}`}>
      <header className="kitchen-area-heading">
        <h3 id={`kitchen-area-${area.id}`}>{area.name}</h3>
        <span>{pendingParts} {pendingParts === 1 ? 'pendiente' : 'pendientes'}</span>
      </header>
      {loading && <p role="status">Consultando {area.name}…</p>}
      {error !== null && <p role="alert">{error}</p>}
      {notice !== null && <p role="status">{notice}</p>}
      {!loading && items.length === 0 && <p className="kitchen-empty" role="status">Sin pendientes.</p>}
      <ul className="kitchen-area-parts">
        {items.map((part) => (
          <li key={part.id} className="kitchen-area-part">
            <div className="kitchen-card-heading">
              <div>
                <h4>Orden {part.folio}</h4>
                <p className="kitchen-customer-name">{part.customerName ?? (part.guestName === null ? 'Sin cliente' : `Invitado: ${part.guestName}`)}</p>
              </div>
              <span className="kitchen-time">{new Date(part.paidAt).toLocaleTimeString('es-MX')}</span>
            </div>
            <ul className="kitchen-items">
              {part.items.map((item) => (
                <li key={item.orderItemId}>
                  <strong>{item.quantity} × {item.productName}</strong>
                  {item.options.length > 0 && <span>{item.options.map((option) => option.optionName).join(', ')}</span>}
                </li>
              ))}
            </ul>
            <button type="button" disabled={busy !== null} onClick={() => { void close(part); }}>
              {busy === part.id ? 'Cerrando…' : `Completar ${area.name}`}
            </button>
          </li>
        ))}
      </ul>
      <nav className="kitchen-pagination" aria-label={`Páginas de ${area.name}`}>
        <button type="button" disabled={loading || index === 0} onClick={() => setIndex((value) => value - 1)}>
          Anterior
        </button>
        <span>Página {index + 1}</span>
        <button
          type="button"
          disabled={loading || nextCursor === null}
          onClick={() => {
            if (nextCursor === null) return;
            setCursors((previous) => [...previous.slice(0, index + 1), nextCursor]);
            setIndex((value) => value + 1);
          }}
        >
          Siguiente
        </button>
      </nav>
    </section>
  );
}
