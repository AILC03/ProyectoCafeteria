import { fireEvent, render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { server } from '../../../test/server';
import { PinRecoveryRequestPage } from './PinRecoveryRequestPage';

function renderPage() {
  render(<MemoryRouter><PinRecoveryRequestPage /></MemoryRouter>);
}

beforeEach(() => setCsrfToken('recovery-test'));
afterEach(() => {
  invalidateCsrfToken();
  server.resetHandlers();
});

describe('solicitud de recuperación de NIP', () => {
  test('muestra la cuenta y solo envía el enlace después de confirmar', async () => {
    const requests: Array<{ path: string; body: unknown }> = [];
    server.use(
      http.post('/api/v1/auth/pin-recovery/lookup', async ({ request }) => {
        requests.push({ path: 'lookup', body: await request.json() });
        return HttpResponse.json({ data: { name: 'Ana García', customerNumber: 'C000105' } });
      }),
      http.post('/api/v1/auth/pin-recovery', async ({ request }) => {
        requests.push({ path: 'send', body: await request.json() });
        return HttpResponse.json({ data: { accepted: true } }, { status: 202 });
      }),
    );
    renderPage();
    fireEvent.change(screen.getByLabelText('Correo de recuperación'), {
      target: { value: 'Ana@Example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar cuenta' }));
    expect(await screen.findByText('Ana García')).toBeInTheDocument();
    expect(screen.getByText('C000105')).toBeInTheDocument();
    expect(requests).toEqual([{ path: 'lookup', body: { email: 'ana@example.com' } }]);

    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace de recuperación' }));
    expect(await screen.findByText(/Vence en 15 minutos/i)).toBeInTheDocument();
    expect(requests[1]).toEqual({ path: 'send', body: { identifier: 'ana@example.com' } });
  });

  test('no revela una cuenta inexistente y permite corregir el correo', async () => {
    server.use(
      http.post('/api/v1/auth/pin-recovery/lookup', () =>
        HttpResponse.json({ code: 'NOT_FOUND' }, { status: 404 }),
      ),
    );
    renderPage();
    fireEvent.change(screen.getByLabelText('Correo de recuperación'), {
      target: { value: 'nadie@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar cuenta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No encontramos una cuenta con ese correo de recuperación.',
    );
    expect(screen.queryByText('C000105')).not.toBeInTheDocument();
  });

  test('valida el correo antes de consultar la API', async () => {
    let called = false;
    server.use(
      http.post('/api/v1/auth/pin-recovery/lookup', () => {
        called = true;
        return HttpResponse.json({ data: { name: 'Ana', customerNumber: 'C000105' } });
      }),
    );
    renderPage();
    fireEvent.change(screen.getByLabelText('Correo de recuperación'), {
      target: { value: 'sin-arroba' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar cuenta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('correo de recuperación válido');
    expect(called).toBe(false);
  });
});
