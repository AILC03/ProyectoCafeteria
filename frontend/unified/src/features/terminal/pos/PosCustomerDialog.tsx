import { useEffect, useMemo, useState } from 'react';
import {
  formatPosError,
  listOrderCustomers,
  type OrderCustomerMinimum,
} from './posApi';
import { PosDialog } from './PosDialog';

export type FoundCustomer = OrderCustomerMinimum & { identifier: string };

type PosCustomerDialogProps = {
  initialCustomer: FoundCustomer | null;
  initialConfirmedName: string;
  onAccept: (customer: FoundCustomer, confirmedName: string) => void;
  onClose: () => void;
};

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-MX');
}

export function PosCustomerDialog({
  initialCustomer,
  initialConfirmedName,
  onAccept,
  onClose,
}: PosCustomerDialogProps) {
  const [search, setSearch] = useState(initialCustomer?.name ?? '');
  const [customers, setCustomers] = useState<FoundCustomer[]>([]);
  const [candidate, setCandidate] = useState<FoundCustomer | null>(initialCustomer);
  const [confirmedName, setConfirmedName] = useState(initialConfirmedName);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void listOrderCustomers(undefined, controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        setCustomers(found.map((customer) => ({ ...customer, identifier: customer.phone })));
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(formatPosError(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const filtered = useMemo(() => {
    const query = fold(search.trim());
    if (query.length === 0) return customers;
    const digits = query.replace(/\D/g, '');
    return customers.filter(
      (customer) =>
        fold(customer.name).includes(query) ||
        (digits.length > 0 && customer.phone.replace(/\D/g, '').includes(digits)),
    );
  }, [customers, search]);

  function choose(customer: FoundCustomer): void {
    setCandidate(customer);
    setConfirmedName(customer.name);
    setError(null);
  }

  function handleAccept(): void {
    if (candidate === null || confirmedName.trim().length < 1) {
      setError('Selecciona un cliente y confirma su nombre antes de continuar.');
      return;
    }
    onAccept(candidate, confirmedName.trim());
  }

  return (
    <PosDialog
      titleId="pos-customer-dialog-title"
      title="Buscar cliente"
      description="Escribe para filtrar por nombre o número de cliente. Se cargan los clientes registrados activos."
      onClose={onClose}
      className="pos-customer-dialog"
    >
      <form
        className="pos-dialog-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (filtered.length === 1 && filtered[0] !== undefined) choose(filtered[0]);
        }}
      >
        <div className="form-field">
          <label htmlFor="pos-customer-identifier">Nombre o número de cliente</label>
          <input
            id="pos-customer-identifier"
            type="search"
            inputMode="search"
            autoComplete="off"
            maxLength={120}
            value={search}
            autoFocus
            onChange={(event) => { setSearch(event.target.value); }}
          />
        </div>
      </form>

      {loading && <p role="status">Cargando clientes registrados…</p>}
      {error !== null && (
        <div role="alert" className="form-alert">
          <p>{error}</p>
          <button type="button" className="secondary-button" onClick={() => setRetry((value) => value + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {!loading && error === null && filtered.length === 0 && (
        <p role="status" className="field-hint">No hay clientes que coincidan.</p>
      )}
      {!loading && error === null && filtered.length > 0 && (
        <ul className="pos-customer-results" aria-label="Clientes encontrados">
          {filtered.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                className={candidate?.id === customer.id ? 'active' : ''}
                aria-pressed={candidate?.id === customer.id}
                onClick={() => choose(customer)}
              >
                <strong>{customer.name}</strong>
                <span>{customer.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {candidate !== null && (
        <div className="auth-confirm-box pos-dialog-result">
          <p><strong>{candidate.name}</strong> — {candidate.phone}</p>
          <div className="form-field">
            <label htmlFor="pos-confirmed-name">Nombre confirmado por el cliente</label>
            <input
              id="pos-confirmed-name"
              type="text"
              maxLength={120}
              value={confirmedName}
              onChange={(event) => { setConfirmedName(event.target.value); }}
            />
          </div>
        </div>
      )}

      <div className="auth-dialog-actions">
        <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
        <button type="button" disabled={candidate === null || confirmedName.trim().length < 1} onClick={handleAccept}>
          Aceptar
        </button>
      </div>
    </PosDialog>
  );
}
