import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestRouter } from '../../app/router';
import { invalidateCsrfToken } from '../../shared/api/client';
import { SessionProvider } from '../../shared/auth/SessionProvider';
import { server } from '../../test/server';

const pinActor = {
  id: 'customer-1',
  name: 'Cliente',
  role: 'CLIENTE',
  accountType: 'CUSTOMER',
  mustChangePin: true,
};

function renderRestricted() {
  return render(
    <SessionProvider>
      <RouterProvider router={createTestRouter(['/cambiar-nip'])} />
    </SessionProvider>,
  );
}

function fill(current: string, next: string, confirm = next) {
  fireEvent.change(screen.getByLabelText('NIP actual'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('Nuevo NIP'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Confirmar nuevo NIP'), {
    target: { value: confirm },
  });
}

beforeEach(() => {
  server.use(
    http.get('/api/v1/auth/me', () => HttpResponse.json({ data: pinActor })),
    http.get('/api/v1/auth/csrf', () => HttpResponse.json({ data: { csrfToken: 'pin-csrf' } })),
    http.get('/api/v1/theme', () => HttpResponse.json({ data: {} })),
  );
});

afterEach(() => {
  invalidateCsrfToken();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('cambio obligatorio de NIP', () => {
  test('envía el NIP actual y el nuevo con CSRF y vuelve al login', async () => {
    let body: unknown;
    let csrf: string | null = null;
    server.use(
      http.patch('/api/v1/auth/pin', async ({ request }) => {
        csrf = request.headers.get('X-CSRF-Token');
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRestricted();
    expect(await screen.findByRole('heading', { name: 'Cambio de NIP obligatorio' })).toBeInTheDocument();

    fill('1234', '5678');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    await waitFor(() => expect(window.location.pathname).toBe('/cliente/iniciar-sesion'));
    expect(csrf).toBe('pin-csrf');
    expect(body).toEqual({ currentPin: '1234', newPin: '5678' });
    expect(JSON.stringify(localStorage)).not.toContain('5678');
    expect(JSON.stringify(sessionStorage)).not.toContain('5678');
  });

  test('no envía si el nuevo NIP y la confirmación no coinciden', async () => {
    let calls = 0;
    server.use(
      http.patch('/api/v1/auth/pin', () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRestricted();
    await screen.findByRole('heading', { name: 'Cambio de NIP obligatorio' });

    fill('1234', '5678', '9999');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('no coinciden');
    expect(calls).toBe(0);
  });

  test('rechaza NIP fuera de cuatro dígitos sin llamar a la API', async () => {
    let calls = 0;
    server.use(
      http.patch('/api/v1/auth/pin', () => {
        calls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRestricted();
    await screen.findByRole('heading', { name: 'Cambio de NIP obligatorio' });

    fill('12', '5678');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('4 dígitos');
    expect(calls).toBe(0);
  });

  test('muestra error seguro cuando el NIP actual es incorrecto', async () => {
    server.use(
      http.patch('/api/v1/auth/pin', () =>
        HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 }),
      ),
    );
    renderRestricted();
    await screen.findByRole('heading', { name: 'Cambio de NIP obligatorio' });

    fill('0000', '5678');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar NIP' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('NIP actual no es correcto');
    expect(window.location.pathname).not.toBe('/cliente/iniciar-sesion');
  });
});
