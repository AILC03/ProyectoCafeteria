import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import { confirmPinRecovery, requestPinRecovery } from './accountApi';
import { removeHashFromAddressBar, tokenFromHash } from './recoveryLinks';

function requestMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return 'Demasiadas solicitudes. Espera unos minutos antes de reintentar.';
  if (error instanceof ApiError && error.status === 0)
    return 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
  return 'No fue posible procesar la solicitud. Inténtalo de nuevo.';
}

function confirmMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404)
    return 'El enlace venció o ya fue utilizado. Solicita uno nuevo.';
  if (error instanceof ApiError && error.status === 429)
    return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
  if (error instanceof ApiError && error.status === 0)
    return 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
  return 'No fue posible cambiar el NIP. Solicita un enlace nuevo.';
}

const validIdentifier = (value: string) => /^C\d{1,18}$/i.test(value) || /^\d{10}$/.test(value);
const validPin = (value: string) => /^\d{4}$/.test(value);

export function PinRecoveryPage() {
  const [token, setToken] = useState<string | null>(() => tokenFromHash(window.location.hash));
  const [identifier, setIdentifier] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestNotice, setRequestNotice] = useState<string | null>(null);
  const [newPin, setNewPin] = useState('');
  const [repeatPin, setRepeatPin] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    removeHashFromAddressBar();
  }, []);

  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    const value = identifier.trim().toUpperCase();
    if (!validIdentifier(value)) {
      setRequestError('Escribe el teléfono de 10 dígitos o el número de cliente (ej. C000105).');
      setRequestNotice(null);
      return;
    }
    setRequestBusy(true); setRequestError(null); setRequestNotice(null);
    try {
      await requestPinRecovery(value);
      setRequestNotice('Si los datos coinciden con una cuenta con correo verificado, recibirás un enlace para cambiar el NIP. Revisa también la carpeta de spam.');
    } catch (error) {
      setRequestError(requestMessage(error));
    } finally {
      setRequestBusy(false);
    }
  }

  async function submitConfirm(event: FormEvent) {
    event.preventDefault();
    if (token === null) return;
    if (!validPin(newPin) || !validPin(repeatPin)) {
      setConfirmError('El NIP debe tener exactamente 4 dígitos numéricos.');
      return;
    }
    if (newPin !== repeatPin) {
      setConfirmError('Los dos NIP no coinciden.');
      return;
    }
    setConfirmBusy(true); setConfirmError(null);
    try {
      await confirmPinRecovery(token, newPin);
      setSuccess(true);
      setNewPin(''); setRepeatPin(''); setToken(null);
    } catch (error) {
      setConfirmError(confirmMessage(error));
    } finally {
      setConfirmBusy(false);
    }
  }

  if (success) {
    return (
      <section className="client-auth" aria-labelledby="page-title">
        <h1 id="page-title">Recuperar NIP</h1>
        <div className="auth-card">
          <h2>NIP actualizado</h2>
          <p role="status">Tu NIP cambió correctamente. Inicia sesión con el nuevo NIP.</p>
          <div className="auth-actions"><Link to="/cliente/iniciar-sesion">Iniciar sesión</Link></div>
        </div>
      </section>
    );
  }

  if (token !== null) {
    return (
      <section className="client-auth" aria-labelledby="page-title">
        <h1 id="page-title">Recuperar NIP</h1>
        <div className="auth-card">
          <h2>Elige un NIP nuevo</h2>
          <p>El enlace es de un solo uso. Al confirmar, se cerrarán las sesiones abiertas de la cuenta.</p>
          <form onSubmit={(event) => { void submitConfirm(event); }}>
            <div className="form-field">
              <label htmlFor="recovery-new-pin">Nuevo NIP (4 dígitos)</label>
              <input id="recovery-new-pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={newPin} onChange={(event) => setNewPin(event.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="recovery-repeat-pin">Repite el NIP</label>
              <input id="recovery-repeat-pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={repeatPin} onChange={(event) => setRepeatPin(event.target.value)} />
            </div>
            <button type="submit" disabled={confirmBusy}>{confirmBusy ? 'Guardando…' : 'Cambiar NIP'}</button>
          </form>
          {confirmError !== null && <p role="alert" className="form-alert">{confirmError}</p>}
        </div>
      </section>
    );
  }

  return (
    <section className="client-auth" aria-labelledby="page-title">
      <h1 id="page-title">Recuperar NIP</h1>
      <div className="auth-card">
        <h2>Solicitar enlace</h2>
        <p>Escribe el teléfono o número de cliente. Solo se enviará si la cuenta tiene un correo verificado.</p>
        <form onSubmit={(event) => { void submitRequest(event); }}>
          <div className="form-field">
            <label htmlFor="recovery-identifier">Teléfono o número de cliente</label>
            <input id="recovery-identifier" type="text" autoComplete="username" maxLength={20} value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="5512345678 o C000105" />
          </div>
          <button type="submit" disabled={requestBusy}>{requestBusy ? 'Enviando…' : 'Enviar enlace'}</button>
        </form>
        {requestError !== null && <p role="alert" className="form-alert">{requestError}</p>}
        {requestNotice !== null && <p role="status">{requestNotice}</p>}
        <div className="auth-actions"><Link to="/cliente/iniciar-sesion">Volver a iniciar sesión</Link></div>
      </div>
    </section>
  );
}
