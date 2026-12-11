import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { server } from '../../../test/server';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { PinRecoveryPage } from './PinRecoveryPage';

const token = 'b'.repeat(43);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cliente/recuperar-nip']}>
      <Routes>
        <Route path="/cliente/recuperar-nip" element={<PinRecoveryPage />} />
        <Route path="/cliente/recuperar-nip/solicitar" element={<p>Solicitar enlace</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  setCsrfToken('pin-recovery-test');
  window.history.replaceState(null, '', `/cliente/recuperar-nip#token=${token}`);
});

afterEach(() => {
  invalidateCsrfToken();
  window.history.replaceState(null, '', '/');
});

describe('confirmación de recuperación de NIP', () => {
  test('cambia el NIP con el token de un solo uso y limpia la URL', async () => {
    let body: unknown;
    server.use(
      http.post('/api/v1/auth/pin-recovery/confirm', async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Nuevo NIP (4 dígitos)'), { target: { value: '5678' } });
    fireEvent.change(screen.getByLabelText('Confirma el nuevo NIP'), { target: { value: '5678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByText('NIP actualizado')).toBeInTheDocument();
    expect(body).toEqual({ token, newPin: '5678' });
    expect(window.location.hash).toBe('');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute(
      'href',
      '/cliente/iniciar-sesion',
    );
  });

  test('informa enlace vencido o ya utilizado sin filtrar detalles', async () => {
    server.use(
      http.post('/api/v1/auth/pin-recovery/confirm', () =>
        HttpResponse.json({ code: 'NOT_FOUND', detail: 'private' }, { status: 404 }),
      ),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Nuevo NIP (4 dígitos)'), { target: { value: '5678' } });
    fireEvent.change(screen.getByLabelText('Confirma el nuevo NIP'), { target: { value: '5678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('venció o ya fue utilizado');
    expect(screen.queryByText('private')).not.toBeInTheDocument();
  });

  test('no envía si los NIP no coinciden y conserva el token', async () => {
    let calls = 0;
    server.use(
      http.post('/api/v1/auth/pin-recovery/confirm', () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Nuevo NIP (4 dígitos)'), { target: { value: '5678' } });
    fireEvent.change(screen.getByLabelText('Confirma el nuevo NIP'), { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('no coinciden');
    expect(calls).toBe(0);
  });

  test('sin token redirige a solicitar un enlace nuevo', async () => {
    window.history.replaceState(null, '', '/cliente/recuperar-nip');
    renderPage();
    await waitFor(() => expect(screen.getByText('Solicitar enlace')).toBeInTheDocument());
  });
});
