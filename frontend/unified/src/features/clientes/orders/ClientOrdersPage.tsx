import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { formatMxnCents } from '../../../shared/utils/money';
import { ClientDialog } from '../../../shared/ui/ClientDialog';
import { ApiError } from '../../../shared/api/client';
import { clientCartStore } from '../cart/clientCartStore';
import {
  checkedPreview,
  getOrder,
  getOrders,
  getOwnCashQr,
  getPreview,
  type CashPaymentQr,
  type OrderDetail,
  type OrderSummary,
} from '../account/accountApi';

const message = (error: unknown) => error instanceof ApiError && error.status === 404
  ? 'No se encontró esta orden o ya no está disponible.'
  : error instanceof ApiError && error.status === 401 ? 'Sesión vencida. Inicia sesión nuevamente.'
  : error instanceof ApiError && error.status === 409 ? 'La orden ya no es cobrable en efectivo.'
  : 'No fue posible completar la solicitud. Inténtalo de nuevo.';

function paymentLabel(order: OrderSummary): string {
  if (order.paidAt !== null || order.status === 'EN_PREPARACION' || order.status === 'LISTO') return 'Pagada';
  if (order.status === 'EXPIRADA') return 'Expirada';
  return 'Pendiente de pago';
}

function cashQrAllowed(order: OrderDetail): boolean {
  return order.paymentMethod === 'CASH' && order.status === 'PENDIENTE_PAGO' && order.paidAt === null
    && Date.parse(order.paymentExpiresAt) > Date.now();
}

export function ClientOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [details, setDetails] = useState<Record<string, OrderDetail>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repeatBusyId, setRepeatBusyId] = useState<string | null>(null);
  const [repeatError, setRepeatError] = useState<string | null>(null);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [cashQr, setCashQr] = useState<CashPaymentQr | null>(null);
  const [cashQrLoading, setCashQrLoading] = useState(false);
  const [cashQrError, setCashQrError] = useState<string | null>(null);
  const epoch = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const revision = epoch.current;
    const valid = () => !controller.signal.aborted && revision === epoch.current;
    setLoading(true);
    setError(null);
    void getOrders(undefined, controller.signal).then(async (page) => {
      if (!valid()) return;
      setOrders(page.data);
      setCursor(page.page.nextCursor);
      const results = await Promise.allSettled(page.data.map((order) => getOrder(order.id, controller.signal)));
      if (!valid()) return;
      const next: Record<string, OrderDetail> = {};
      for (const result of results) if (result.status === 'fulfilled') next[result.value.id] = result.value;
      setDetails(next);
    }).catch((reason: unknown) => {
      if (valid()) setError(message(reason));
    }).finally(() => {
      if (valid()) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  async function loadMore(): Promise<void> {
    if (cursor === null || moreLoading) return;
    const revision = epoch.current;
    setMoreLoading(true);
    setError(null);
    try {
      const page = await getOrders(cursor);
      if (revision !== epoch.current) return;
      setOrders((current) => [...current, ...page.data]);
      setCursor(page.page.nextCursor);
      const results = await Promise.allSettled(page.data.map((order) => getOrder(order.id)));
      if (revision !== epoch.current) return;
      setDetails((current) => {
        const next = { ...current };
        for (const result of results) if (result.status === 'fulfilled') next[result.value.id] = result.value;
        return next;
      });
    } catch (reason) {
      if (revision === epoch.current) setError(message(reason));
    } finally {
      if (revision === epoch.current) setMoreLoading(false);
    }
  }

  async function repeatOrder(id: string): Promise<void> {
    if (repeatBusyId !== null) return;
    setRepeatBusyId(id);
    setRepeatError(null);
    try {
      const preview = await getPreview(id);
      const items = checkedPreview(preview, id);
      clientCartStore.replaceItems(items);
      clientCartStore.open();
      navigate('/cliente/menu');
    } catch (reason) {
      setRepeatError(reason instanceof ApiError && reason.status === 0 ? reason.message : message(reason));
    } finally {
      setRepeatBusyId(null);
    }
  }

  async function openOrder(order: OrderSummary): Promise<void> {
    setDetailError(null);
    setCashQr(null);
    setCashQrError(null);
    setCashQrLoading(false);
    const known = details[order.id];
    if (known !== undefined) {
      setSelected(known);
      return;
    }
    setDetailLoading(true);
    try {
      const detail = await getOrder(order.id);
      setSelected(detail);
      setDetails((current) => ({ ...current, [order.id]: detail }));
    } catch (reason) {
      setDetailError(message(reason));
    } finally {
      setDetailLoading(false);
    }
  }

  async function showCashQr(): Promise<void> {
    if (selected === null || cashQrLoading) return;
    setCashQrLoading(true);
    setCashQrError(null);
    try {
      setCashQr(await getOwnCashQr(selected.id));
    } catch (reason) {
      setCashQrError(message(reason));
    } finally {
      setCashQrLoading(false);
    }
  }

  function closeDialog(): void {
    setSelected(null);
    setDetailError(null);
    setCashQr(null);
    setCashQrError(null);
  }

  return <section className="client-orders" aria-labelledby="client-orders-title">
    <header className="client-page-heading">
      <p className="client-page-eyebrow">Tus compras</p>
      <h1 id="client-orders-title">Pedidos anteriores</h1>
      <p>Consulta tus artículos y el estado de pago. Repetir un pedido lo agrega al carrito con los precios vigentes.</p>
    </header>

    {loading && <p role="status">Cargando historial…</p>}
    {error !== null && <p role="alert">{error}</p>}
    {!loading && error === null && orders.length === 0 && <p>No tienes órdenes registradas.</p>}

    <ul className="client-order-list">
      {orders.map((order) => {
        const detail = details[order.id];
        return <li key={order.id} className="client-order-card">
          <div className="client-order-card-header">
            <strong>{order.folio}</strong>
            <span className={`client-order-payment client-order-payment-${paymentLabel(order) === 'Pagada' ? 'paid' : 'pending'}`}>
              {paymentLabel(order)}
            </span>
          </div>
          {detail !== undefined ? <ul className="client-order-items" aria-label={`Artículos de ${order.folio}`}>
            {detail.items.map((item, index) => <li key={`${order.id}-${index}`}>
              <span>{item.quantity} × {item.productName}</span>
              <span>{formatMxnCents(item.lineTotalCents)}</span>
            </li>)}
          </ul> : <p className="field-hint">Consultando artículos…</p>}
          <p className="client-order-total">Total histórico: <strong>{formatMxnCents(order.totalCents)}</strong></p>
          <p className="field-hint">Los precios pueden cambiar al repetir el pedido.</p>
          <div className="client-order-actions">
            <button type="button" disabled={repeatBusyId !== null} onClick={() => { void repeatOrder(order.id); }}>
              {repeatBusyId === order.id ? 'Preparando carrito…' : 'Repetir pedido'}
            </button>
            <button type="button" className="secondary-button" onClick={() => { void openOrder(order); }}>
              Ver orden {order.folio}
            </button>
          </div>
        </li>;
      })}
    </ul>

    {cursor !== null && <button type="button" className="secondary-button" disabled={moreLoading} onClick={() => { void loadMore(); }}>
      {moreLoading ? 'Cargando…' : 'Más órdenes'}
    </button>}
    {repeatError !== null && <p role="alert">{repeatError}</p>}

    {(selected !== null || detailLoading || detailError !== null) && <ClientDialog
      titleId="client-order-detail-title"
      title={selected === null ? 'Detalle de la orden' : `Orden ${selected.folio}`}
      onClose={closeDialog}
    >
      {detailLoading && <p role="status">Consultando detalle…</p>}
      {detailError !== null && <p role="alert">{detailError}</p>}
      {selected !== null && <>
        <p><strong>Estado de pago:</strong> {paymentLabel(selected)}</p>
        <p><strong>Total histórico:</strong> {formatMxnCents(selected.totalCents)}</p>
        <ul className="client-order-items">{selected.items.map((item, index) => <li key={`${selected.id}-${index}`}>
          <span>{item.quantity} × {item.productName}</span>
          <span>{formatMxnCents(item.lineTotalCents)}</span>
        </li>)}</ul>
        {cashQrAllowed(selected) && <section className="client-order-qr" aria-labelledby="client-order-qr-title">
          <h3 id="client-order-qr-title">Pago en caja</h3>
          {cashQr === null && <>
            <p>Muestra el código QR al cajero para que cargue y cobre tu pedido.</p>
            <button type="button" disabled={cashQrLoading} onClick={() => { void showCashQr(); }}>
              {cashQrLoading ? 'Generando QR…' : 'Mostrar QR de pago'}
            </button>
          </>}
          {cashQr !== null && <>
            <QRCodeSVG value={cashQr.qrPayload} size={192} level="M" role="img" aria-label="Código QR para pagar la orden en caja" />
            <p>Vence: {new Date(cashQr.expiresAt).toLocaleString('es-MX')}</p>
            <p className="field-hint">Escanearlo no confirma el pago. Caja debe registrar el efectivo.</p>
          </>}
          {cashQrError !== null && <p role="alert">{cashQrError}</p>}
        </section>}
      </>}
    </ClientDialog>}
  </section>;
}
