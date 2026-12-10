import { useEffect, useState } from 'react';
import { KitchenHistory } from './KitchenHistory';
import { PreparationColumn } from './PreparationColumn';
import {
  formatKitchenError,
  listPreparationAreas,
  type PreparationAreaBoard,
} from './kitchenApi';

export function KitchenPage() {
  const [view, setView] = useState<'queue' | 'history'>('queue');
  const [areas, setAreas] = useState<PreparationAreaBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [selectedAreaId, setSelectedAreaId] = useState('');

  useEffect(() => {
    if (view !== 'queue') return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listPreparationAreas(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAreas(result);
        setSelectedAreaId((current) => result.some((area) => area.id === current)
          ? current
          : (result[0]?.id ?? ''));
      })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(formatKitchenError(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [view, refresh]);

  return (
    <section className="terminal-kitchen" aria-labelledby="kitchen-title">
      <div className="kitchen-workspace-heading">
        <div>
          <h1 id="kitchen-title">Pedidos</h1>
          <p>Comandas de todas las áreas de preparación, en un solo tablero.</p>
        </div>
      </div>
      <nav className="kitchen-view-switch" aria-label="Vistas de pedidos">
        <button type="button" aria-current={view === 'queue' ? 'page' : undefined} onClick={() => setView('queue')}>
          Tablero
        </button>
        <button type="button" aria-current={view === 'history' ? 'page' : undefined} onClick={() => setView('history')}>
          Pedidos anteriores
        </button>
      </nav>
      {view === 'history' ? <KitchenHistory /> : (
        <section aria-labelledby="kitchen-board-title">
          <header className="kitchen-page-header">
            <div>
              <h2 id="kitchen-board-title" tabIndex={-1}>Tablero de preparación</h2>
              <p>Elige un área para ver sus comandas. Cerrar la última parte marca la orden como lista.</p>
            </div>
            <button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>
              Actualizar tablero
            </button>
          </header>
          {loading && <p className="kitchen-empty" role="status">Consultando áreas de preparación…</p>}
          {error !== null && <p className="kitchen-feedback" role="alert">{error}</p>}
          {!loading && areas.length === 0 && error === null && (
            <p className="kitchen-empty" role="status">No hay áreas de preparación habilitadas.</p>
          )}
          {!loading && areas.length > 0 && (
            <>
              <label className="kitchen-area-selector">
                Área de preparación
                <select value={selectedAreaId} onChange={(event) => setSelectedAreaId(event.target.value)}>
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>{area.name} ({area.pendingParts})</option>
                  ))}
                </select>
              </label>
              {areas.filter((area) => area.id === selectedAreaId).map((area) => (
                <PreparationColumn key={`${area.id}-${refresh}`} area={area} />
              ))}
            </>
          )}
        </section>
      )}
    </section>
  );
}
