import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PosDialog } from '../../pos/PosDialog';
import {
  correctAdminCustomer,
  formatAdminCustomerError,
  getAdminCustomer,
  listAdminCustomers,
  resetAdminCustomerPin,
  type AdminCustomerDetail,
  type AdminCustomerListItem,
  type AdminCustomersPage as AdminCustomersListPage,
} from './adminCustomersApi';

function dateTimeLabel(value: string): string {
  return new Date(value).toLocaleString('es-MX', {
    timeZone: 'America/Tijuana',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
}

function normalizeCustomerSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function AdminCustomersPage() {
  const [query, setQuery] = useState('');
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const [listPage, setListPage] = useState<AdminCustomersListPage | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [customer, setCustomer] = useState<AdminCustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<AdminCustomerListItem | null>(null);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<{ id: string; message: string } | null>(null);

  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const mutationRequest = useRef(0);
  const currentCustomerId = useRef<string | null>(null);

  useEffect(() => {
    const request = listRequest.current + 1;
    listRequest.current = request;
    const controller = new AbortController();
    setListLoading(true);
    setListError(null);
    listAdminCustomers(cursors[pageIndex] ?? undefined, 50, controller.signal)
      .then((data) => {
        if (listRequest.current !== request || controller.signal.aborted) return;
        setListPage(data);
        setListLoading(false);
      })
      .catch((reason: unknown) => {
        if (listRequest.current !== request || controller.signal.aborted) return;
        setListError(formatAdminCustomerError(reason));
        setListLoading(false);
      });
    return () => controller.abort();
  }, [cursors, pageIndex, reloadTick]);

  const customers = listPage?.items ?? [];

  const filteredCustomers = useMemo(() => {
    const normalized = normalizeCustomerSearch(query);
    if (normalized === '') return customers;
    return customers.filter((item) => {
      const haystacks = [
        item.name,
        item.customerNumber,
        item.phone,
        item.recoveryEmail ?? '',
      ].map(normalizeCustomerSearch);
      return haystacks.some((text) => text.includes(normalized));
    });
  }, [customers, query]);

  function clearDetailState(): void {
    currentCustomerId.current = null;
    setCustomer(null);
    setDetailError(null);
    setName('');
    setPhone('');
    setEmail('');
    setCorrectionReason('');
    setCorrectionError(null);
    setCorrectionNotice(null);
  }

  async function toggleCustomer(item: AdminCustomerListItem): Promise<void> {
    if (correcting || resetting) return;
    if (expandedId === item.id) {
      setExpandedId(null);
      clearDetailState();
      return;
    }
    setExpandedId(item.id);
    const request = detailRequest.current + 1;
    detailRequest.current = request;
    mutationRequest.current += 1;
    setDetailLoading(true);
    clearDetailState();
    try {
      const detail = await getAdminCustomer(item.id);
      if (detailRequest.current !== request) return;
      currentCustomerId.current = detail.id;
      setCustomer(detail);
      setName(detail.name);
      setPhone(detail.phone);
      setEmail(detail.recoveryEmail ?? '');
    } catch (reason) {
      if (detailRequest.current === request) setDetailError(formatAdminCustomerError(reason));
    } finally {
      if (detailRequest.current === request) setDetailLoading(false);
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
      setListPage((current) =>
        current !== null
          ? {
              ...current,
              items: current.items.map((item) =>
                item.id === targetId
                  ? {
                      ...item,
                      name: updated.name,
                      phone: updated.phone,
                      recoveryEmail: updated.recoveryEmail,
                      recoveryEmailVerifiedAt: updated.recoveryEmailVerifiedAt,
                    }
                  : item,
              ),
            }
          : current,
      );
      setName(updated.name);
      setPhone(updated.phone);
      setEmail(updated.recoveryEmail ?? '');
      setCorrectionReason('');
      setCorrectionNotice('Datos del cliente corregidos y auditados.');
    } catch (reason) {
      if (mutationRequest.current === request && currentCustomerId.current === targetId) {
        setCorrectionError(formatAdminCustomerError(reason));
      }
    } finally {
      setCorrecting(false);
    }
  }

  function openResetDialog(item: AdminCustomerListItem): void {
    setResetError(null);
    setResetNotice(null);
    setNewPin('');
    setConfirmPin('');
    setResetTarget(item);
  }

  async function resetPin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (resetTarget === null || resetting) return;
    setResetError(null);
    setResetNotice(null);
    if (newPin !== confirmPin) {
      setResetError('La confirmación del NIP no coincide.');
      return;
    }
    const targetId = resetTarget.id;
    const request = mutationRequest.current + 1;
    mutationRequest.current = request;
    setResetting(true);
    try {
      await resetAdminCustomerPin(targetId, { newPin, confirmPin });
      if (mutationRequest.current !== request) return;
      setResetTarget(null);
      setNewPin('');
      setConfirmPin('');
      setResetNotice({
        id: targetId,
        message: 'NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.',
      });
    } catch (reason) {
      if (mutationRequest.current !== request) return;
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
    <section
      className="admin-panel admin-customers admin-customers-page"
      aria-labelledby="admin-customers-title"
    >
      <header className="admin-customers-header">
        <div>
          <p className="admin-customers-eyebrow">Atención presencial</p>
          <h2 id="admin-customers-title">Clientes</h2>
        </div>
        <p className="admin-customers-help">
          Consulta clientes registrados, corrige sus datos o asigna un nuevo NIP presencialmente. No
          se muestran favoritos ni historial personal.
        </p>
      </header>

      <div className="admin-customers-toolbar" role="search" aria-label="Filtros de clientes">
        <label className="admin-customers-search-field">
          Buscar clientes
          <input
            type="search"
            value={query}
            disabled={listLoading}
            placeholder="Nombre, teléfono, número de cliente o correo"
            aria-describedby="admin-customers-results"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="admin-customers-tools">
          <span id="admin-customers-results" className="admin-customers-count" role="status">
            {filteredCustomers.length} de {customers.length}{' '}
            {customers.length === 1 ? 'cliente' : 'clientes'}
          </span>
          <button
            type="button"
            className="secondary-button"
            disabled={listLoading || correcting || resetting}
            onClick={() => setReloadTick((tick) => tick + 1)}
          >
            Actualizar lista
          </button>
        </div>
      </div>

      {listLoading && <p role="status">Cargando clientes…</p>}
      {!listLoading && listError !== null && <p role="alert">{listError}</p>}

      {!listLoading && listError === null && filteredCustomers.length === 0 && (
        <div className="admin-customers-empty" role="status">
          <p>
            {query.trim() === ''
              ? 'Aún no hay clientes registrados.'
              : 'Ningún cliente coincide con la búsqueda.'}
          </p>
          {query.trim() !== '' && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setQuery('')}
            >
              Limpiar búsqueda
            </button>
          )}
        </div>
      )}

      {!listLoading && listError === null && filteredCustomers.length > 0 && (
        <>
          <ul className="admin-customers-accordion-list">
            {filteredCustomers.map((item) => {
              const isOpen = expandedId === item.id;
              const panelId = `customer-panel-${item.id}`;
              const headerId = `customer-header-${item.id}`;
              return (
                <li key={item.id} className="admin-customer-item">
                  <div className="admin-customer-item-header">
                    <h3>
                      <button
                        type="button"
                        className="admin-customer-toggle"
                        id={headerId}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => {
                          void toggleCustomer(item);
                        }}
                      >
                        <span className="admin-customer-chevron" aria-hidden="true">
                          {isOpen ? '▾' : '▸'}
                        </span>
                        <span className="admin-customer-name">{item.name}</span>
                        <span className="admin-customer-pills">
                          <span className="admin-customer-pill">{item.customerNumber}</span>
                          <span className="admin-customer-pill">{item.phone}</span>
                          <span
                            className={`admin-customer-pill${item.recoveryEmail === null || item.recoveryEmailVerifiedAt === null ? ' admin-customer-pill-muted' : ' admin-customer-pill-ok'}`}
                          >
                            {item.recoveryEmail === null
                              ? 'Sin correo'
                              : item.recoveryEmailVerifiedAt === null
                                ? 'Correo sin verificar'
                                : 'Correo verificado'}
                          </span>
                        </span>
                      </button>
                    </h3>
                    <div className="admin-customer-actions">
                      <button
                        type="button"
                        disabled={correcting || resetting}
                        aria-label={`Restablecer NIP de ${item.name}`}
                        onClick={() => openResetDialog(item)}
                      >
                        Restablecer NIP
                      </button>
                    </div>
                  </div>

                  {resetNotice !== null && resetNotice.id === item.id && (
                    <p className="admin-customers-notice admin-customer-inline-notice" role="status">
                      {resetNotice.message}
                    </p>
                  )}

                  <div
                    id={panelId}
                    className="admin-customer-panel"
                    role="region"
                    aria-labelledby={headerId}
                    hidden={!isOpen}
                  >
                    {isOpen && detailLoading && <p role="status">Cargando ficha del cliente…</p>}
                    {isOpen && !detailLoading && detailError !== null && (
                      <p role="alert">{detailError}</p>
                    )}
                    {isOpen && !detailLoading && customer !== null && customer.id === item.id && (
                      <>
                        <section
                          className="admin-customers-card"
                          aria-label={`Ficha de ${customer.customerNumber}`}
                        >
                          <dl>
                            <div>
                              <dt>Número de cliente</dt>
                              <dd>{customer.customerNumber}</dd>
                            </div>
                            <div>
                              <dt>Nombre</dt>
                              <dd>{customer.name}</dd>
                            </div>
                            <div>
                              <dt>Teléfono</dt>
                              <dd>{customer.phone}</dd>
                            </div>
                            <div>
                              <dt>Correo de recuperación</dt>
                              <dd>
                                {customer.recoveryEmail === null ? (
                                  <span className="admin-customers-muted">
                                    Sin correo registrado
                                  </span>
                                ) : (
                                  <span className="admin-customers-email">
                                    {customer.recoveryEmail}
                                    <span
                                      className={`admin-customers-badge${customer.recoveryEmailVerifiedAt === null ? ' admin-customers-badge-pending' : ''}`}
                                    >
                                      {customer.recoveryEmailVerifiedAt === null
                                        ? 'Sin verificar'
                                        : 'Verificado'}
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
                        </section>

                        <form
                          className="admin-customers-form"
                          onSubmit={correct}
                          aria-labelledby={`admin-customers-correct-${customer.id}`}
                        >
                          <h4 id={`admin-customers-correct-${customer.id}`}>Corregir datos</h4>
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
                          <label htmlFor={`admin-customer-email-${customer.id}`}>
                            Correo de recuperación
                          </label>
                          <input
                            id={`admin-customer-email-${customer.id}`}
                            type="email"
                            value={email}
                            maxLength={254}
                            autoComplete="off"
                            aria-describedby={`admin-customer-email-hint-${customer.id}`}
                            onChange={(event) => setEmail(event.target.value)}
                          />
                          <span
                            id={`admin-customer-email-hint-${customer.id}`}
                            className="field-hint admin-customers-hint"
                          >
                            Opcional. Al guardarlo queda verificado y el cliente podrá recibir el
                            enlace de recuperación de NIP.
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
                          <button
                            type="submit"
                            disabled={correcting || resetting || correctionUnchanged}
                          >
                            {correcting ? 'Guardando…' : 'Guardar corrección'}
                          </button>
                          {correctionError !== null && <p role="alert">{correctionError}</p>}
                          {correctionNotice !== null && <p role="status">{correctionNotice}</p>}
                        </form>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {(pageIndex > 0 || listPage?.hasMore) && (
            <div className="admin-customers-pagination">
              <button
                type="button"
                disabled={pageIndex === 0 || listLoading}
                onClick={() => {
                  setExpandedId(null);
                  clearDetailState();
                  setPageIndex((current) => Math.max(0, current - 1));
                }}
              >
                Anterior
              </button>
              <span>Página {pageIndex + 1}</span>
              <button
                type="button"
                disabled={!listPage?.hasMore || listPage?.nextCursor === null || listLoading}
                onClick={() => {
                  if (!listPage?.nextCursor) return;
                  setExpandedId(null);
                  clearDetailState();
                  const next = [...cursors.slice(0, pageIndex + 1), listPage.nextCursor];
                  setCursors(next);
                  setPageIndex(pageIndex + 1);
                }}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}

      {resetTarget !== null && (
        <PosDialog
          titleId="admin-customer-reset-title"
          title={`Restablecer NIP de ${resetTarget.name}`}
          description={`Cliente ${resetTarget.customerNumber}. Asigna el NIP nuevo que entregarás presencialmente; deberá cambiarlo al iniciar sesión.`}
          className="admin-customer-reset-dialog"
          onClose={() => {
            if (!resetting) setResetTarget(null);
          }}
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
              <button
                type="button"
                className="secondary-button"
                disabled={resetting}
                onClick={() => setResetTarget(null)}
              >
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
