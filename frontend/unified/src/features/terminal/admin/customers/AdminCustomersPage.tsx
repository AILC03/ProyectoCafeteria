import { useRef, useState, type FormEvent } from 'react';
import { PosDialog } from '../../pos/PosDialog';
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
  const [email, setEmail] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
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
    setEmail('');
    setCorrectionReason('');
    setCorrectionError(null);
    setCorrectionNotice(null);
    setResetOpen(false);
    setNewPin('');
    setConfirmPin('');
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
      setEmail(detail.recoveryEmail ?? '');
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
      const nextEmail = email.trim() === '' ? null : email.trim();
      const updated = await correctAdminCustomer(targetId, {
        ...(name.trim() !== customer.name ? { name } : {}),
        ...(phone.trim() !== customer.phone ? { phone } : {}),
        ...(nextEmail !== customer.recoveryEmail ? { email: nextEmail } : {}),
        reason: correctionReason,
      });
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      setCustomer((current) =>
        current !== null && current.id === targetId
          ? {
              ...current,
              name: updated.name,
              phone: updated.phone,
              recoveryEmail: updated.recoveryEmail,
              recoveryEmailVerifiedAt: updated.recoveryEmailVerifiedAt,
            }
          : current,
      );
      setName(updated.name);
      setPhone(updated.phone);
      setEmail(updated.recoveryEmail ?? '');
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
    if (customer === null || resetting) return;
    setResetError(null);
    setResetNotice(null);
    if (newPin !== confirmPin) {
      setResetError('La confirmación del NIP no coincide.');
      return;
    }
    const targetId = customer.id;
    const request = mutationRequest.current + 1;
    mutationRequest.current = request;
    setResetting(true);
    try {
      await resetAdminCustomerPin(targetId, { newPin, confirmPin });
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      setResetOpen(false);
      setNewPin('');
      setConfirmPin('');
      setResetNotice('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.');
    } catch (reason) {
      if (mutationRequest.current !== request || currentCustomerId.current !== targetId) return;
      setResetError(formatAdminCustomerError(reason));
    } finally {
      setResetting(false);
    }
  }

  const correctionUnchanged =
    customer !== null &&
    name.trim() === customer.name &&
    phone.trim() === customer.phone &&
    (email.trim() === '' ? null : email.trim()) === customer.recoveryEmail;

  return (
    <section className="admin-panel admin-customers" aria-labelledby="admin-customers-title">
      <header className="admin-customers-header">
        <div>
          <p className="admin-customers-eyebrow">Atención presencial</p>
          <h2 id="admin-customers-title">Clientes</h2>
        </div>
        <p className="admin-customers-help">
          Busca por teléfono o número de cliente para corregir datos, registrar su correo de
          recuperación o asignar un nuevo NIP. No se muestran favoritos ni historial personal.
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
            <div className="admin-customers-card-header">
              <h3 id="admin-customers-result-title">Cliente {customer.customerNumber}</h3>
              <button type="button" disabled={correcting || resetting} onClick={() => { setResetError(null); setResetNotice(null); setResetOpen(true); }}>
                Restablecer NIP
              </button>
            </div>
            <dl>
              <div><dt>Nombre</dt><dd>{customer.name}</dd></div>
              <div><dt>Teléfono</dt><dd>{customer.phone}</dd></div>
              <div>
                <dt>Correo de recuperación</dt>
                <dd>
                  {customer.recoveryEmail === null ? (
                    <span className="admin-customers-muted">Sin correo registrado</span>
                  ) : (
                    <span className="admin-customers-email">
                      {customer.recoveryEmail}
                      <span className={`admin-customers-badge${customer.recoveryEmailVerifiedAt === null ? ' admin-customers-badge-pending' : ''}`}>
                        {customer.recoveryEmailVerifiedAt === null ? 'Sin verificar' : 'Verificado'}
                      </span>
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Última venta pagada</dt>
                <dd>
                  {customer.recentSale === null
                    ? 'Sin venta pagada asociada'
                    : `${customer.recentSale.saleNumber} · ${dateTimeLabel(customer.recentSale.soldAt)}`}
                </dd>
              </div>
            </dl>
            {resetNotice !== null && <p className="admin-customers-notice" role="status">{resetNotice}</p>}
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
            <label htmlFor="admin-customer-email">Correo de recuperación</label>
            <input
              id="admin-customer-email"
              type="email"
              value={email}
              maxLength={254}
              autoComplete="off"
              aria-describedby="admin-customer-email-hint"
              onChange={(event) => setEmail(event.target.value)}
            />
            <span id="admin-customer-email-hint" className="field-hint admin-customers-hint">
              Opcional. Al guardarlo queda verificado y el cliente podrá recibir el enlace de
              recuperación de NIP.
            </span>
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
        </>
      )}

      {customer !== null && resetOpen && (
        <PosDialog
          titleId="admin-customer-reset-title"
          title={`Restablecer NIP de ${customer.name}`}
          description={`Cliente ${customer.customerNumber}. Asigna el NIP nuevo que entregarás presencialmente; deberá cambiarlo al iniciar sesión.`}
          className="admin-customer-reset-dialog"
          onClose={() => { if (!resetting) setResetOpen(false); }}
          hideClose={resetting}
          dismissible={!resetting}
        >
          <form className="admin-customers-form" onSubmit={resetPin}>
            <label>
              Nuevo NIP
              <input
                type="password"
                value={newPin}
                maxLength={4}
                minLength={4}
                pattern="[0-9]{4}"
                inputMode="numeric"
                autoComplete="new-password"
                required
                autoFocus
                onChange={(event) => setNewPin(event.target.value)}
              />
            </label>
            <label>
              Confirma el nuevo NIP
              <input
                type="password"
                value={confirmPin}
                maxLength={4}
                minLength={4}
                pattern="[0-9]{4}"
                inputMode="numeric"
                autoComplete="new-password"
                required
                onChange={(event) => setConfirmPin(event.target.value)}
              />
            </label>
            <p className="field-hint admin-customers-hint">
              Cuatro dígitos. No se muestra de nuevo después de cerrar esta ventana.
            </p>
            {resetError !== null && <p role="alert">{resetError}</p>}
            <div className="admin-customer-reset-actions">
              <button type="button" className="secondary-button" disabled={resetting} onClick={() => setResetOpen(false)}>
                Cancelar
              </button>
              <button type="submit" disabled={resetting}>
                {resetting ? 'Restableciendo…' : 'Restablecer NIP'}
              </button>
            </div>
          </form>
        </PosDialog>
      )}
    </section>
  );
}
