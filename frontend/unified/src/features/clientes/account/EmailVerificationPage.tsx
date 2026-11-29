import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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

/** Verifies the email token and always lands on login with the result message. */
export function EmailVerificationPage() {
  const navigate = useNavigate();
  const [status] = useState<'working' | 'success' | 'error'>('working');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = tokenFromHash(window.location.hash);
    removeHashFromAddressBar();
    const result = (next: 'success' | 'error', text: string) => {
      navigate('/cliente/iniciar-sesion', {
        replace: true,
        state: { emailVerification: { status: next, message: text } },
      });
    };
    if (token === null) {
      result('error', 'El enlace no contiene un código válido. Solicita uno nuevo desde tu cuenta.');
      return;
    }
    void confirmEmail(token)
      .then(() => result('success', 'Tu correo quedó verificado. Ya puedes iniciar sesión y usarlo para recuperar tu NIP.'))
      .catch((reason: unknown) => result('error', message(reason)));
  }, [navigate]);

  return (
    <section className="client-auth" aria-labelledby="page-title">
      <h1 id="page-title">Verificar correo</h1>
      <div className="auth-card">
        {status === 'working' && <p role="status">Verificando tu correo…</p>}
      </div>
    </section>
  );
}
