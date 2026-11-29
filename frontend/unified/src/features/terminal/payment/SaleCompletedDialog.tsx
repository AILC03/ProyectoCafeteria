import { useEffect, useState } from 'react';
import { formatMxnCents } from '../../../shared/utils/money';
import { PosDialog } from '../pos/PosDialog';
import type { Ticket } from './paymentApi';
import { ProtectedTicket } from './ProtectedTicket';

type SaleCompletedDialogProps = {
  totalCents: string;
  changeCents: string | null;
  ticket: Ticket | null;
  ticketError: string | null;
  onRetryTicket?: () => void;
  retryBusy?: boolean;
  onAccept: () => void;
};

/**
 * Minimal confirmation modal. The full receipt is rendered only in the print
 * area so the cashier sees a short summary instead of the whole ticket.
 */
export function SaleCompletedDialog({
  totalCents,
  changeCents,
  ticket,
  ticketError,
  onRetryTicket,
  retryBusy = false,
  onAccept,
}: SaleCompletedDialogProps) {
  const [showTicket, setShowTicket] = useState(false);
  useEffect(() => {
    document.body.classList.add('sale-completed-print-mode');
    return () => {
      document.body.classList.remove('sale-completed-print-mode');
    };
  }, []);

  return (
    <PosDialog
      titleId="sale-completed-title"
      title="Pago confirmado"
      description="La compra quedó registrada y la orden pasó a preparación."
      onClose={onAccept}
      hideClose
      dismissible={false}
      className="sale-completed-dialog"
    >
      {!showTicket && (
        <div className="sale-completed-summary" role="status">
          <p className="sale-completed-check" aria-hidden="true">✓</p>
          <p className="sale-completed-message">Compra confirmada</p>
          <dl>
            <div><dt>Total</dt><dd>{formatMxnCents(totalCents)}</dd></div>
            <div><dt>Cambio</dt><dd>{changeCents === null ? 'Pendiente' : formatMxnCents(changeCents)}</dd></div>
          </dl>
        </div>
      )}
      {ticketError !== null && (
        <div className="payment-notice payment-notice-error" role="alert">
          <p>{ticketError}</p>
          {onRetryTicket !== undefined && (
            <button type="button" className="secondary-button" onClick={onRetryTicket} disabled={retryBusy}>
              {retryBusy ? 'Reintentando…' : 'Reintentar ticket'}
            </button>
          )}
        </div>
      )}
      {showTicket && ticket !== null ? (
        <div className="sale-completed-ticket-view">
          <ProtectedTicket ticket={ticket} showPrintButton={false} />
          <div className="sale-completed-actions">
            <button type="button" className="secondary-button" onClick={() => setShowTicket(false)}>Volver</button>
            <button type="button" className="secondary-button" onClick={() => window.print()}>Imprimir ticket</button>
            <button type="button" onClick={onAccept}>Aceptar</button>
          </div>
        </div>
      ) : (
        <div className="sale-completed-actions">
          <button type="button" className="secondary-button" onClick={() => setShowTicket(true)} disabled={ticket === null}>
            Ver ticket
          </button>
          <button type="button" onClick={onAccept}>Aceptar</button>
        </div>
      )}
      {ticket !== null && (
        <div className="sale-completed-print" aria-hidden="true">
          <ProtectedTicket ticket={ticket} showPrintButton={false} />
        </div>
      )}
    </PosDialog>
  );
}
