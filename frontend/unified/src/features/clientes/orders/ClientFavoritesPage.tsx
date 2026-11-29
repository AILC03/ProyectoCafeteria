import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMxnCents } from '../../../shared/utils/money';
import { ApiError } from '../../../shared/api/client';
import { changeFavorite, getFavorites, type Favorite } from '../account/accountApi';

const message = (error: unknown) => error instanceof ApiError && error.status === 404
  ? 'Este producto ya no está disponible.'
  : error instanceof ApiError && error.status === 401 ? 'Sesión vencida. Inicia sesión nuevamente.'
  : 'No fue posible completar la solicitud. Inténtalo de nuevo.';

export function ClientFavoritesPage() {
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void getFavorites(undefined, controller.signal).then((page) => {
      if (controller.signal.aborted) return;
      setFavorites(page.data);
      setCursor(page.page.nextCursor);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(message(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function loadMore(): Promise<void> {
    if (cursor === null || moreLoading) return;
    setMoreLoading(true);
    try {
      const page = await getFavorites(cursor);
      setFavorites((current) => [...current, ...page.data]);
      setCursor(page.page.nextCursor);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setMoreLoading(false);
    }
  }

  async function remove(id: string): Promise<void> {
    if (busyId !== null) return;
    const before = favorites;
    setBusyId(id);
    setError(null);
    setFavorites((current) => current.filter((item) => item.productId !== id));
    try {
      await changeFavorite(id, false);
    } catch (reason) {
      setFavorites(before);
      setError(message(reason));
    } finally {
      setBusyId(null);
    }
  }

  return <section className="client-favorites" aria-labelledby="client-favorites-title">
    <header className="client-page-heading">
      <p className="client-page-eyebrow">Tus favoritos</p>
      <h1 id="client-favorites-title">Favoritos</h1>
      <p>Guarda tus productos preferidos y encuéntralos también en la categoría Favoritos del menú.</p>
    </header>
    {loading && <p role="status">Cargando favoritos…</p>}
    {error !== null && <p role="alert">{error}</p>}
    {!loading && error === null && favorites.length === 0 && <p>Aún no tienes favoritos. Marca productos con la estrella desde el menú.</p>}
    <ul className="client-favorite-list">
      {favorites.map((item) => <li key={item.productId} className="client-favorite-card">
        <div>
          <strong>{item.name}</strong>
          <p>{item.description ?? 'Especialidad de la cafetería.'}</p>
          <p><strong>{formatMxnCents(item.basePriceCents)}</strong> {item.isAvailable ? '' : '· Agotado'}</p>
        </div>
        <div className="client-order-actions">
          <Link to="/cliente/menu">Ver en el menú</Link>
          <button type="button" className="secondary-button" disabled={busyId !== null}
            onClick={() => { void remove(item.productId); }}>Quitar {item.name}</button>
        </div>
      </li>)}
    </ul>
    {cursor !== null && <button type="button" className="secondary-button" disabled={moreLoading} onClick={() => { void loadMore(); }}>
      {moreLoading ? 'Cargando…' : 'Más favoritos'}
    </button>}
  </section>;
}
