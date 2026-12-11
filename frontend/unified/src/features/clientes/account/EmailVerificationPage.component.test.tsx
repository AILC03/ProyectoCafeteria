import { render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { server } from '../../../test/server';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { EmailVerificationPage } from './EmailVerificationPage';

const token = 'a'.repeat(43);

function LocationProbe() {
  const location = useLocation();
  const state = location.state as { emailVerification?: { status: string; message: string } } | null;
  return (
    <div>
      <p>{location.pathname}</p>
      <p>{state?.emailVerification?.message ?? 'sin mensaje'}</p>
    </div>
  );
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cliente/verificar-correo']}>
      <Routes>
        <Route path="/cliente/verificar-correo" element={<EmailVerificationPage />} />
        <Route path="/cliente/iniciar-sesion" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  setCsrfToken('email-verification-test');
  window.history.replaceState(null, '', `/cliente/verificar-correo#token=${token}`);
});

afterEach(() => {
  invalidateCsrfToken();
  window.history.replaceState(null, '', '/');
});

describe('verificación de correo', () => {
  test('consume el token una vez, limpia el hash y vuelve al login con éxito', async () => {
    let received: unknown;
    server.use(
      http.post('/api/v1/auth/email-verification', async ({ request }) => {
        received = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await screen.findByText(/Tu correo quedó verificado/);
    expect(received).toEqual({ token });
    expect(window.location.hash).toBe('');
    expect(screen.getByText('/cliente/iniciar-sesion')).toBeInTheDocument();
  });

  test('muestra enlace vencido o reutilizado sin exponer detalles', async () => {
    server.use(
      http.post('/api/v1/auth/email-verification', () =>
        HttpResponse.json({ code: 'NOT_FOUND', detail: 'secret-detail' }, { status: 404 }),
      ),
    );
    renderPage();

    expect(await screen.findByText(/venció o ya fue utilizado/i)).toBeInTheDocument();
    expect(screen.queryByText('secret-detail')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  test('rechaza un enlace sin token y limpia la URL', async () => {
    let calls = 0;
    server.use(
      http.post('/api/v1/auth/email-verification', () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    window.history.replaceState(null, '', '/cliente/verificar-correo#token=invalido');
    renderPage();

    expect(await screen.findByText(/no contiene un código válido/i)).toBeInTheDocument();
    expect(calls).toBe(0);
    expect(window.location.hash).toBe('');
    await waitFor(() => expect(screen.getByText('/cliente/iniciar-sesion')).toBeInTheDocument());
  });
});
