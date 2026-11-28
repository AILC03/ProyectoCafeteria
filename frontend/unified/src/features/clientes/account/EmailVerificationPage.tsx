import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/client';
import { confirmEmail } from './accountApi';
import { removeHashFromAddressBar, tokenFromHash } from './recoveryLinks';

function message(error: unknown): string {
  if (error instanceof ApiError && error.status === 404)
    return 'El enlace venció o ya fue utilizado. Solicita uno nuevo desde tu cuenta.';
  if (error instanceof ApiError && error.status === 429)
    return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
  if (error instanceof ApiError && error.status === 0)
    return 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
  return 'No fue posible verificar el correo. Solicita un enlace nuevo.';
}

export function EmailVerificationPage() {
  const [status, setStatus] = useState<'working' | 'success' | 'error'>('working');
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = tokenFromHash(window.location.hash);
    removeHashFromAddressBar();
    if (token === null) {
      setStatus('error');
      setError('El enlace no contiene un código válido. Solicita uno nuevo desde tu cuenta.');
      return;
    }
    void confirmEmail(token)
      .then(() => setStatus('success'))
      .catch((reason: unknown) => {
        setStatus('error');
        setError(message(reason));
      });
  }, []);

  return (
    <section className="client-auth" aria-labelledby="page-title">
      <h1 id="page-title">Verificar correo</h1>
      <div className="auth-card">
        {status === 'working' && <p role="status">Verificando tu correo…</p>}
        {status === 'success' && (
          <>
            <h2>Correo verificado</h2>
            <p role="status">Tu correo quedó verificado. Ya puedes usarlo para recuperar tu NIP.</p>
            <div className="auth-actions">
              <Link to="/cliente/cuenta">Ir a mi cuenta</Link>
              <Link to="/cliente/menu">Volver al menú</Link>
            </div>
          </>
        )}
        {status === 'error' && (
          <>
            <h2>No se pudo verificar</h2>
            {error !== null && <p role="alert" className="form-alert">{error}</p>}
            <p>Inicia sesión y solicita un enlace nuevo desde «Correo de recuperación».</p>
            <div className="auth-actions">
              <Link to="/cliente/iniciar-sesion">Iniciar sesión</Link>
              <Link to="/cliente/cuenta">Ir a mi cuenta</Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
