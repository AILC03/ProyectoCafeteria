import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import {
  lookupPinRecovery,
  requestPinRecovery,
  type RecoveryAccount,
} from './accountApi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function recoveryError(error: unknown): string {
  if (error instanceof ApiError && error.status === 404)
    return 'No encontramos una cuenta con ese correo de recuperación.';
  if (error instanceof ApiError && error.status === 429)
    return 'Demasiadas solicitudes. Espera unos minutos antes de reintentar.';
  if (error instanceof ApiError && error.status === 400)
    return 'El correo no es válido.';
  if (error instanceof ApiError && error.status === 0)
    return 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
  return 'No fue posible procesar la solicitud. Inténtalo de nuevo.';
}

export function PinRecoveryRequestPage() {
  const [email, setEmail] = useState('');
  const [account, setAccount] = useState<RecoveryAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function findAccount(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    setError(null);
    setNotice(null);
    if (!EMAIL_PATTERN.test(value) || value.length > 254) {
      setError('Escribe un correo de recuperación válido.');
      return;
    }
    setBusy(true);
    try {
      setAccount(await lookupPinRecovery(value));
    } catch (reason) {
      setAccount(null);
      setError(recoveryError(reason));
    } finally {
      setBusy(false);
    }
  }

  async function sendLink(): Promise<void> {
    if (account === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await requestPinRecovery(email.trim().toLowerCase());
      setNotice(
        'Enviamos el enlace de recuperación. Vence en 15 minutos y solo puede usarse una vez. Revisa también la carpeta de spam.',
      );
    } catch (reason) {
      setError(recoveryError(reason));
    } finally {
      setBusy(false);
    }
  }

  if (notice !== null) {
    return (
      <section className="client-auth" aria-labelledby="page-title">
        <h1 id="page-title">Recuperar NIP</h1>
        <div className="auth-card">
          <h2>Revisa tu correo</h2>
          <p role="status">{notice}</p>
          <p className="field-hint">Correo: {email.trim().toLowerCase()}</p>
          <div className="auth-actions">
            <Link to="/cliente/iniciar-sesion">Volver a iniciar sesión</Link>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setNotice(null);
                setAccount(null);
                setEmail('');
              }}
            >
              Buscar otro correo
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="client-auth" aria-labelledby="page-title">
      <h1 id="page-title">Recuperar NIP</h1>
      <div className="auth-card">
        {account === null ? (
          <>
            <h2>Busca tu cuenta</h2>
            <p>
              Escribe el correo de recuperación registrado. Si pertenece a una cuenta activa,
              mostraremos el nombre y el número de cliente para que confirmes antes de enviar el
              enlace.
            </p>
            <form onSubmit={(event) => { void findAccount(event); }} noValidate>
              <div className="form-field">
                <label htmlFor="recovery-email">Correo de recuperación</label>
                <input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nombre@correo.com"
                  disabled={busy}
                />
              </div>
              <button type="submit" disabled={busy}>
                {busy ? 'Buscando…' : 'Buscar cuenta'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h2>¿Es tu cuenta?</h2>
            <p>Revisa que el nombre y el número de cliente correspondan a tu cuenta.</p>
            <dl className="client-recovery-account">
              <div>
                <dt>Nombre</dt>
                <dd>{account.name}</dd>
              </div>
              <div>
                <dt>Número de cliente</dt>
                <dd>{account.customerNumber}</dd>
              </div>
            </dl>
            <div className="auth-actions">
              <button type="button" disabled={busy} onClick={() => { void sendLink(); }}>
                {busy ? 'Enviando…' : 'Enviar enlace de recuperación'}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busy}
                onClick={() => {
                  setAccount(null);
                  setError(null);
                }}
              >
                Buscar otro correo
              </button>
            </div>
          </>
        )}

        {error !== null && <p role="alert" className="form-alert">{error}</p>}
        <div className="auth-actions">
          <Link to="/cliente/iniciar-sesion">Volver a iniciar sesión</Link>
        </div>
      </div>
    </section>
  );
}
