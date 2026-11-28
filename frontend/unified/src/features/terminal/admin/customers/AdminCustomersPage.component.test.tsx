import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminCustomersPage } from './AdminCustomersPage';

const search = { id: '10', name: 'Ana', customerNumber: 'C000010' };
const detail = {
  ...search,
  phone: '+526641234567',
  recentSale: { id: '9', saleNumber: 'V000009', soldAt: '2026-11-27T18:00:00.000Z' },
};

function baseHandlers() {
  server.use(
    http.post('/api/v1/cashier/customers/search', () => HttpResponse.json({ data: search })),
    http.get('/api/v1/admin/customers/10', () => HttpResponse.json({ data: detail })),
  );
}

async function findCustomer(): Promise<void> {
  render(<AdminCustomersPage />);
  fireEvent.change(screen.getByLabelText('Teléfono o número de cliente'), {
    target: { value: 'C000010' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar cliente' }));
  expect(await screen.findByRole('heading', { name: 'Cliente C000010' })).toBeInTheDocument();
}

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => {
  invalidateCsrfToken();
  server.resetHandlers();
});

describe('Administración → Clientes', () => {
  test('busca y muestra solo los datos mínimos autorizados', async () => {
    baseHandlers();
    await findCustomer();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('+526641234567')).toBeInTheDocument();
    expect(screen.getByText(/V000009/)).toBeInTheDocument();
    expect(screen.queryByText('ana@example.com')).not.toBeInTheDocument();
  });

  test('corrige el nombre con motivo y actualiza la ficha', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.patch('/api/v1/admin/customers/10', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: { ...search, name: 'Ana María', phone: '+526641234567' },
        });
      }),
    );
    await findCustomer();
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana María' } });
    fireEvent.change(screen.getByLabelText('Motivo de la corrección'), {
      target: { value: 'Corrección presencial' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar corrección' }));

    expect(
      await screen.findByText('Datos del cliente corregidos y auditados.'),
    ).toBeInTheDocument();
    expect(body).toEqual({ name: 'Ana María', reason: 'Corrección presencial' });
    expect(screen.getByText('Ana María')).toBeInTheDocument();
  });

  test('restablece el NIP con la última venta y limpia el secreto de la pantalla', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await findCustomer();
    const pin = screen.getByLabelText('NIP temporal');
    const confirmation = screen.getByLabelText('Confirmar NIP temporal');
    fireEvent.change(pin, { target: { value: '0073' } });
    fireEvent.change(confirmation, { target: { value: '0073' } });
    fireEvent.change(screen.getByLabelText('Verificación presencial'), {
      target: { value: 'Identidad y compra contrastadas' },
    });
    fireEvent.change(screen.getByLabelText('Motivo del reset'), {
      target: { value: 'Olvido de NIP' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));

    expect(
      await screen.findByText('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.'),
    ).toBeInTheDocument();
    expect(body).toEqual({
      temporaryPin: '0073',
      reason: 'Olvido de NIP',
      verificationSummary: 'Identidad y compra contrastadas',
      recentSaleId: '9',
    });
    expect(pin).toHaveValue('');
    expect(confirmation).toHaveValue('');
    expect(document.body.textContent).not.toContain('0073');
  });

  test('sin venta pagada reciente no permite restablecer el NIP', async () => {
    baseHandlers();
    server.use(
      http.get('/api/v1/admin/customers/10', () =>
        HttpResponse.json({ data: { ...detail, recentSale: null } }),
      ),
    );
    await findCustomer();
    expect(
      screen.getByText('No hay una venta pagada reciente para verificar el reset.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restablecer NIP' })).toBeDisabled();
  });

  test('un cliente inexistente no deja datos parciales', async () => {
    server.use(
      http.post('/api/v1/cashier/customers/search', () =>
        HttpResponse.json({ code: 'NOT_FOUND' }, { status: 404 }),
      ),
    );
    render(<AdminCustomersPage />);
    fireEvent.change(screen.getByLabelText('Teléfono o número de cliente'), {
      target: { value: 'C999999' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar cliente' }));
    expect(
      await screen.findByText('No existe un cliente activo con esos datos.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Cliente C/ })).not.toBeInTheDocument();
  });

  test('bloquea reset mientras una corrección está en vuelo', async () => {
    baseHandlers();
    server.use(
      http.patch('/api/v1/admin/customers/10', async () => {
        await delay(100);
        return HttpResponse.json({
          data: { ...search, name: 'Ana María', phone: '+526641234567' },
        });
      }),
    );
    await findCustomer();
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana María' } });
    fireEvent.change(screen.getByLabelText('Motivo de la corrección'), {
      target: { value: 'Corrección presencial' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar corrección' }));
    expect(screen.getByRole('button', { name: 'Restablecer NIP' })).toBeDisabled();
    expect(await screen.findByText('Datos del cliente corregidos y auditados.')).toBeInTheDocument();
  });

  test('un 409 del reset reconsulta y limpia el NIP sin ocultar el conflicto', async () => {
    baseHandlers();
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', () =>
        HttpResponse.json({ code: 'CASH_CONFLICT' }, { status: 409 }),
      ),
    );
    await findCustomer();
    fireEvent.change(screen.getByLabelText('NIP temporal'), { target: { value: '0073' } });
    fireEvent.change(screen.getByLabelText('Confirmar NIP temporal'), {
      target: { value: '0073' },
    });
    fireEvent.change(screen.getByLabelText('Verificación presencial'), {
      target: { value: 'Identidad contrastada' },
    });
    fireEvent.change(screen.getByLabelText('Motivo del reset'), {
      target: { value: 'Olvido' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    expect(
      await screen.findByText(
        'La última venta pagada cambió o no coincide. Vuelve a consultar el cliente antes de reintentar.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('NIP temporal')).toHaveValue('');
    expect(screen.getByLabelText('Confirmar NIP temporal')).toHaveValue('');
  });

  test('la confirmación distinta del NIP no llama a la API', async () => {
    baseHandlers();
    await findCustomer();
    fireEvent.change(screen.getByLabelText('NIP temporal'), { target: { value: '0073' } });
    fireEvent.change(screen.getByLabelText('Confirmar NIP temporal'), {
      target: { value: '0074' },
    });
    fireEvent.change(screen.getByLabelText('Verificación presencial'), {
      target: { value: 'Identidad contrastada' },
    });
    fireEvent.change(screen.getByLabelText('Motivo del reset'), {
      target: { value: 'Olvido' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    await waitFor(() =>
      expect(screen.getByText('La confirmación del NIP no coincide.')).toBeInTheDocument(),
    );
  });
});
