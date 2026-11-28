import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../../../shared/api/client';
import {
  correctAdminCustomer,
  formatAdminCustomerError,
  getAdminCustomer,
  resetAdminCustomerPin,
  searchAdminCustomer,
  type AdminCustomerDetail,
} from './adminCustomersApi';

function dateTimeLabel(value: string): string {
  return new Date(value).toLocaleString('es-MX', {
    timeZone: 'America/Tijuana',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
}

export function AdminCustomersPage() {
  const [identifier, setIdentifier] = useState('');
  const [customer, setCustomer] = useState<AdminCustomerDetail | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);
  const [temporaryPin, setTemporaryPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [verification, setVerification] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const searchRequest = useRef(0);
  const mutationRequest = useRef(0);
  const currentCustomerId = useRef<string | null>(null);

  function clearCustomerState(): void {
    currentCustomerId.current = null;
    setCustomer(null);
    setName('');
    setPhone('');
    setCorrectionReason('');
    setCorrectionError(null);
    setCorrectionNotice(null);
    setTemporaryPin('');
    setConfirmPin('');
    setResetReason('');
    setVerification('');
    setResetError(null);
    setResetNotice(null);
  }

  async function search(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (searching || correcting || resetting) return;
    const request = searchRequest.current + 1;
    searchRequest.current = request;
    mutationRequest.current += 1;
    setSearching(true);
    setSearchError(null);
    clearCustomerState();
    try {
      const found = await searchAdminCustomer(identifier);
      if (searchRequest.current !== request) return;
      const detail = await getAdminCustomer(found.id);
      if (searchRequest.current !== request) return;
      currentCustomerId.current = detail.id;
      setCustomer(detail);
      setName(detail.name);
      setPhone(detail.phone);
    } catch (reason) {
      if (searchRequest.current === request) setSearchError(formatAdminCustomerError(reason));
    } finally {
      if (searchRequest.current === request) setSearching(false);
    }
  }

  async function correct(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (customer === null || correcting) return;
    const targetId = customer.id;
    const request = mutationRequest.current + 1;
    mutationRequest.current = request;
    setCorrecting(true);
    setCorrectionError(null);
    setCorrectionNotice(null);
    try {
      const updated = await correctAdminCustomer(targetId, {
        ...(name.trim() !== customer.name ? { name } : {}),
        ...(phone.trim() !== customer.phone ? { phone } : {}),
        reason: correctionReason,
      });
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      setCustomer((current) =>
        current !== null && current.id === targetId
          ? { ...current, name: updated.name, phone: updated.phone }
          : current,
      );
      setName(updated.name);
      setPhone(updated.phone);
      setCorrectionReason('');
      setCorrectionNotice('Datos del cliente corregidos y auditados.');
    } catch (reason) {
      if (mutationRequest.current === request && currentCustomerId.current === targetId)
        setCorrectionError(formatAdminCustomerError(reason));
    } finally {
      setCorrecting(false);
    }
  }

  async function resetPin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (customer === null || resetting || customer.recentSale === null) return;
    setResetError(null);
    setResetNotice(null);
    if (temporaryPin !== confirmPin) {
      setResetError('La confirmación del NIP no coincide.');
      return;
    }
    const targetId = customer.id;
    const request = mutationRequest.current + 1;
    mutationRequest.current = request;
    setResetting(true);
    try {
      await resetAdminCustomerPin(targetId, {
        temporaryPin,
        reason: resetReason,
        verificationSummary: verification,
        recentSaleId: customer.recentSale.id,
      });
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      setResetReason('');
      setVerification('');
      setResetNotice('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.');
    } catch (reason) {
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      if (reason instanceof ApiError && reason.status === 409) {
        setResetError(
          'La última venta pagada cambió o no coincide. Vuelve a consultar el cliente antes de reintentar.',
        );
        try {
          const fresh = await getAdminCustomer(targetId);
          if (mutationRequest.current === request && currentCustomerId.current === targetId) {
            setCustomer(fresh);
            setName(fresh.name);
            setPhone(fresh.phone);
          }
        } catch {
          // El mensaje de conflicto ya indica que debe repetirse la consulta.
        }
      } else {
        setResetError(formatAdminCustomerError(reason));
      }
    } finally {
      setResetting(false);
      setTemporaryPin('');
      setConfirmPin('');
    }
  }

  const correctionUnchanged =
    customer !== null && name.trim() === customer.name && phone.trim() === customer.phone;

  return (
    <section className="admin-panel admin-customers" aria-labelledby="admin-customers-title">
      <header className="admin-customers-header">
        <div>
          <p className="admin-customers-eyebrow">Atención presencial</p>
          <h2 id="admin-customers-title">Clientes</h2>
        </div>
        <p className="admin-customers-help">
          Busca por teléfono o número de cliente para corregir datos o restablecer el NIP. No se
          muestran correo, favoritos ni historial personal.
        </p>
      </header>

      <form className="admin-customers-search" onSubmit={search} aria-label="Buscar cliente">
        <label>
          Teléfono o número de cliente
          <input
            value={identifier}
            maxLength={32}
            required
            autoComplete="off"
            onChange={(event) => setIdentifier(event.target.value)}
          />
        </label>
        <button type="submit" disabled={searching || correcting || resetting}>
          {searching ? 'Buscando…' : 'Buscar cliente'}
        </button>
      </form>
      {searchError !== null && <p role="alert">{searchError}</p>}

      {customer !== null && (
        <>
          <section className="admin-customers-card" aria-labelledby="admin-customers-result-title">
            <h3 id="admin-customers-result-title">Cliente {customer.customerNumber}</h3>
            <dl>
              <div><dt>Nombre</dt><dd>{customer.name}</dd></div>
              <div><dt>Teléfono</dt><dd>{customer.phone}</dd></div>
              <div>
                <dt>Última venta pagada</dt>
                <dd>
                  {customer.recentSale === null
                    ? 'Sin venta pagada asociada'
                    : `${customer.recentSale.saleNumber} · ${dateTimeLabel(customer.recentSale.soldAt)}`}
                </dd>
              </div>
            </dl>
          </section>

          <form className="admin-customers-form" onSubmit={correct} aria-labelledby="admin-customers-correct-title">
            <h3 id="admin-customers-correct-title">Corregir datos</h3>
            <label>
              Nombre
              <input
                value={name}
                maxLength={120}
                required
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Teléfono
              <input
                value={phone}
                maxLength={24}
                required
                inputMode="tel"
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <label>
              Motivo de la corrección
              <textarea
                value={correctionReason}
                maxLength={500}
                required
                rows={2}
                onChange={(event) => setCorrectionReason(event.target.value)}
              />
            </label>
            <button type="submit" disabled={correcting || resetting || correctionUnchanged}>
              {correcting ? 'Guardando…' : 'Guardar corrección'}
            </button>
            {correctionError !== null && <p role="alert">{correctionError}</p>}
            {correctionNotice !== null && <p role="status">{correctionNotice}</p>}
          </form>

          <form className="admin-customers-form" onSubmit={resetPin} aria-labelledby="admin-customers-reset-title">
            <h3 id="admin-customers-reset-title">Restablecer NIP presencial</h3>
            <p className="admin-customers-note">
              Confirma la identidad y la última venta mostrada. El NIP temporal no se muestra, no se
              guarda y obliga al cliente a cambiarlo al iniciar sesión.
            </p>
            {customer.recentSale === null && (
              <p role="status">No hay una venta pagada reciente para verificar el reset.</p>
            )}
            <label>
              NIP temporal
              <input
                type="password"
                value={temporaryPin}
                maxLength={4}
                minLength={4}
                pattern="[0-9]{4}"
                inputMode="numeric"
                autoComplete="new-password"
                required
                disabled={customer.recentSale === null}
                onChange={(event) => setTemporaryPin(event.target.value)}
              />
            </label>
            <label>
              Confirmar NIP temporal
              <input
                type="password"
                value={confirmPin}
                maxLength={4}
                minLength={4}
                pattern="[0-9]{4}"
                inputMode="numeric"
                autoComplete="new-password"
                required
                disabled={customer.recentSale === null}
                onChange={(event) => setConfirmPin(event.target.value)}
              />
            </label>
            <label>
              Verificación presencial
              <textarea
                value={verification}
                maxLength={500}
                required
                rows={2}
                disabled={customer.recentSale === null}
                onChange={(event) => setVerification(event.target.value)}
              />
            </label>
            <label>
              Motivo del reset
              <textarea
                value={resetReason}
                maxLength={500}
                required
                rows={2}
                disabled={customer.recentSale === null}
                onChange={(event) => setResetReason(event.target.value)}
              />
            </label>
            <button
              type="submit"
              disabled={resetting || correcting || customer.recentSale === null}
            >
              {resetting ? 'Restableciendo…' : 'Restablecer NIP'}
            </button>
            {resetError !== null && <p role="alert">{resetError}</p>}
            {resetNotice !== null && <p role="status">{resetNotice}</p>}
          </form>
        </>
      )}
    </section>
  );
}
