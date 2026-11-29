import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession, useSessionManager } from '../../../shared/auth/SessionProvider';
import { invalidateCsrfToken } from '../../../shared/api/client';
import {
  clearPendingRegistrationToken,
  formatRegistrationError,
  normalizeRegistrationPhone,
  normalizeRegistrationToken,
  readRegistrationTokenFromHash,
  registerTicketCustomer,
  validRegistrationInput,
  validateRegistrationTicket,
} from './registrationApi';

type Access = 'checking' | 'allowed' | 'denied';
type RegistrationInput = { token: string; name: string; phone: string; pin: string };

export function TicketRegistrationPage() {
  const session = useSession();
  const manager = useSessionManager();
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [access, setAccess] = useState<Access>('checking');
  const [accessError, setAccessError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fromLink = readRegistrationTokenFromHash();
    if (!fromLink) {
      setAccess('denied');
      setAccessError('Abre el enlace del ticket para acceder al registro. No se muestra ni se escribe el código aquí.');
      return;
    }
    setToken(fromLink);
  }, []);

  useEffect(() => {
    if (!token) return;
    if (session.status === 'loading') {
      setAccess('checking');
      return;
    }
    if (session.status === 'authenticated' || session.status === 'pin-change-required') {
      setAccess('checking');
      return;
    }
    if (session.status !== 'anonymous') return;
    let cancelled = false;
    setAccess('checking');
    setAccessError(null);
    void validateRegistrationTicket(token)
      .then(() => {
        if (!cancelled) setAccess('allowed');
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setAccess('denied');
        setAccessError(formatRegistrationError(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [token, session.status]);

  async function sendRegistration(input: RegistrationInput): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await registerTicketCustomer(input);
      clearPendingRegistrationToken();
      navigate('/cliente/menu', {
        replace: true,
        state: {
          registrationResult: {
            status: 'success',
            message: 'Registro exitoso. Tu cuenta fue creada; ya puedes iniciar sesión.',
          },
        },
      });
    } catch (reason) {
      navigate('/cliente/menu', {
        replace: true,
        state: {
          registrationResult: {
            status: 'error',
            message: formatRegistrationError(reason),
          },
        },
      });
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const input = {
      token: normalizeRegistrationToken(token),
      name: name.trim(),
      phone: normalizeRegistrationPhone(phone),
      pin,
    };
    if (!validRegistrationInput(input)) {
      setError('Revisa el nombre, teléfono de 10 dígitos y NIP de 4 dígitos.');
      return;
    }
    if (session.status === 'authenticated' || session.status === 'pin-change-required') {
      setConfirm(true);
      return;
    }
    if (session.status !== 'anonymous') {
      setError('Espera a que se resuelva la sesión antes de registrar la cuenta.');
      return;
    }
    await sendRegistration(input);
  }

  async function logoutThenRegister(): Promise<void> {
    setBusy(true);
    setError(null);
    if (!await manager.logout({ preserveLocation: true })) {
      setBusy(false);
      setError('No fue posible cerrar la sesión actual. El registro no se envió.');
      return;
    }
    invalidateCsrfToken();
    setConfirm(false);
    setBusy(false);
  }

  const blocked = access !== 'allowed' || busy;
  const actorDescription = session.status === 'authenticated'
    ? `${session.actor.accountType === 'STAFF' ? 'personal de terminal' : 'cliente'} ${session.actor.name}`
    : 'la sesión restringida';

  return <section aria-labelledby="registration-title" className="registration-page">
    <h1 id="registration-title">Registro con ticket</h1>
    <p>El ticket se valida directamente con el servidor. El código no se muestra ni se guarda en este dispositivo.</p>
    {session.status === 'loading' && <p role="status">Comprobando sesión antes del registro…</p>}
    {session.status === 'recoverable-error' && <p role="alert">No se pudo resolver la sesión. <button type="button" onClick={() => { void manager.bootstrap(); }}>Reintentar verificación</button></p>}
    {token && access === 'checking' && session.status === 'anonymous' && <p role="status">Validando el ticket con el servidor…</p>}
    {access === 'denied' && <div role="alert" className="registration-access-error"><p>{accessError}</p><Link to="/cliente/iniciar-sesion">Volver a iniciar sesión</Link></div>}
    {error !== null && <p role="alert">{error}</p>}
    {access === 'allowed' && <form onSubmit={(event) => { void submit(event); }} noValidate className="auth-form">
      <label htmlFor="registration-name">Nombre</label>
      <input id="registration-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={blocked} />
      <label htmlFor="registration-phone">Teléfono</label>
      <input id="registration-phone" value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" maxLength={13} required disabled={blocked} />
      <label htmlFor="registration-pin">NIP de 4 dígitos</label>
      <input id="registration-pin" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" type="password" autoComplete="new-password" required disabled={blocked} />
      <button type="submit" disabled={blocked}>{busy ? 'Registrando…' : 'Registrar cuenta'}</button>
    </form>}
    {(session.status === 'authenticated' || session.status === 'pin-change-required') && !confirm && <button type="button" onClick={() => setConfirm(true)} disabled={busy}>Cerrar sesión para registrar</button>}
    {confirm && <section aria-labelledby="registration-confirm">
      <h2 id="registration-confirm">Cerrar sesión actual</h2>
      <p>Se cerrará {actorDescription} antes de registrar una cuenta con ticket.</p>
      <button type="button" onClick={() => { void logoutThenRegister(); }} disabled={busy}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión y continuar'}</button>
      <button type="button" className="secondary-button" onClick={() => setConfirm(false)} disabled={busy}>Cancelar</button>
    </section>}
  </section>;
}
