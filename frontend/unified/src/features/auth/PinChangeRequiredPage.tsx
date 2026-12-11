import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { changeRequiredPin } from '../../shared/auth/pinChangeApi';
import { useSession, useSessionManager } from '../../shared/auth/SessionProvider';

const PIN_PATTERN = /^\d{4}$/;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CSRF_INVALID')
      return 'La sesión de seguridad expiró. Cierra sesión e inicia de nuevo.';
    if (error.status === 429) return 'Demasiados intentos. Espera unos minutos antes de reintentar.';
    if (error.status === 401 || error.status === 403)
      return 'El NIP actual no es correcto o la sesión ya no está autorizada.';
    if (error.status === 400) return 'Revisa el NIP actual y el nuevo NIP de 4 dígitos.';
  }
  return 'No fue posible cambiar el NIP. Inténtalo de nuevo.';
}

export function PinChangeRequiredPage() {
  const session = useSession();
  const manager = useSessionManager();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (session.status === 'pin-change-required') headingRef.current?.focus();
  }, [session.status]);

  async function logout(): Promise<void> {
    if (!await manager.logout()) setError('No fue posible cerrar la sesión. Inténtalo de nuevo.');
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (!PIN_PATTERN.test(currentPin) || !PIN_PATTERN.test(newPin)) {
      setError('El NIP actual y el nuevo deben tener exactamente 4 dígitos.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('El nuevo NIP y su confirmación no coinciden.');
      return;
    }
    setBusy(true);
    try {
      await changeRequiredPin(currentPin, newPin);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      manager.completePinChange();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (session.status !== 'pin-change-required')
    return (
      <main id="main-content" tabIndex={-1} className="status-page">
        <h1>Ruta no disponible</h1>
      </main>
    );

  return (
    <main id="main-content" tabIndex={-1} className="status-page">
      <section className="status-card" aria-labelledby="pin-change-title">
        <p className="status-eyebrow">Sesión restringida</p>
        <h1 id="pin-change-title" ref={headingRef} tabIndex={-1}>Cambio de NIP obligatorio</h1>
        <p role="status">
          Tu sesión está restringida hasta cambiar el NIP o cerrar sesión. Al cambiarlo se cerrarán
          todas tus sesiones y deberás iniciar sesión de nuevo.
        </p>
        <form onSubmit={(event) => { void submit(event); }} noValidate className="auth-form">
          <div className="form-field">
            <label className="field-label" htmlFor="current-pin">NIP actual</label>
            <input
              id="current-pin"
              name="currentPin"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="off"
              value={currentPin}
              onChange={(event) => setCurrentPin(event.target.value)}
              disabled={busy}
              required
              aria-invalid={error !== null}
              aria-describedby={error !== null ? 'pin-change-error' : undefined}
            />
          </div>
          <div className="form-field">
            <label className="field-label" htmlFor="new-pin">Nuevo NIP</label>
            <input
              id="new-pin"
              name="newPin"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="new-password"
              value={newPin}
              onChange={(event) => setNewPin(event.target.value)}
              disabled={busy}
              required
              aria-invalid={error !== null}
              aria-describedby={error !== null ? 'pin-change-error' : 'new-pin-hint'}
            />
            <span id="new-pin-hint" className="field-hint">Exactamente 4 dígitos.</span>
          </div>
          <div className="form-field">
            <label className="field-label" htmlFor="confirm-pin">Confirmar nuevo NIP</label>
            <input
              id="confirm-pin"
              name="confirmPin"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="new-password"
              value={confirmPin}
              onChange={(event) => setConfirmPin(event.target.value)}
              disabled={busy}
              required
              aria-invalid={error !== null}
              aria-describedby={error !== null ? 'pin-change-error' : undefined}
            />
          </div>
          {error !== null && <p role="alert" id="pin-change-error" className="form-alert">{error}</p>}
          <div className="auth-actions">
            <button type="submit" disabled={busy}>
              {busy ? 'Cambiando NIP…' : 'Cambiar NIP'}
            </button>
            <button type="button" className="status-action" onClick={() => { void logout(); }} disabled={busy}>
              Cerrar sesión
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
