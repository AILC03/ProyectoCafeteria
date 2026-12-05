import { fireEvent, render, screen, within } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminCustomersPage } from './AdminCustomersPage';

const search = { id: '10', name: 'Ana', customerNumber: 'C000010' };
const detail = {
  ...search,
  phone: '+526641234567',
  recoveryEmail: null,
  recoveryEmailVerifiedAt: null,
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
    expect(screen.getByText('Sin correo registrado')).toBeInTheDocument();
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
          data: {
            ...search,
            name: 'Ana María',
            phone: '+526641234567',
            recoveryEmail: null,
            recoveryEmailVerifiedAt: null,
          },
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

  test('registra o modifica el correo de recuperación desde la ficha', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.patch('/api/v1/admin/customers/10', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: {
            ...search,
            phone: '+526641234567',
            recoveryEmail: 'ana@example.com',
            recoveryEmailVerifiedAt: '2026-11-27T18:00:00.000Z',
          },
        });
      }),
    );
    await findCustomer();
    fireEvent.change(screen.getByLabelText(/Correo de recuperación/), {
      target: { value: 'Ana@Example.com' },
    });
    fireEvent.change(screen.getByLabelText('Motivo de la corrección'), {
      target: { value: 'Alta de correo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar corrección' }));
    expect(await screen.findByText('ana@example.com')).toBeInTheDocument();
    expect(body).toEqual({ email: 'ana@example.com', reason: 'Alta de correo' });
  });

  test('abre el reset en ventana emergente y asigna solo el NIP nuevo con confirmación', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await findCustomer();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restablecer NIP de Ana' });
    expect(within(dialog).getAllByLabelText(/NIP/)).toHaveLength(2);
    expect(within(dialog).getByLabelText('Nuevo NIP')).toHaveValue('');
    expect(within(dialog).getByLabelText('Confirma el nuevo NIP')).toHaveValue('');
    fireEvent.change(within(dialog).getByLabelText('Nuevo NIP'), { target: { value: '0073' } });
    fireEvent.change(within(dialog).getByLabelText('Confirma el nuevo NIP'), {
      target: { value: '0073' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restablecer NIP' }));

    expect(
      await screen.findByText('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.'),
    ).toBeInTheDocument();
    expect(body).toEqual({ newPin: '0073', confirmPin: '0073' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('0073');
  });

  test('un cliente sin venta reciente también puede recibir un NIP nuevo', async () => {
    baseHandlers();
    server.use(
      http.get('/api/v1/admin/customers/10', () =>
        HttpResponse.json({ data: { ...detail, recentSale: null } }),
      ),
    );
    await findCustomer();
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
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
          data: {
            ...search,
            name: 'Ana María',
            phone: '+526641234567',
            recoveryEmail: null,
            recoveryEmailVerifiedAt: null,
          },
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

  test('un error del reset se muestra en el modal sin cerrarlo ni perder el NIP', async () => {
    baseHandlers();
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', () =>
        HttpResponse.json({ code: 'VALIDATION_ERROR' }, { status: 400 }),
      ),
    );
    await findCustomer();
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nuevo NIP'), { target: { value: '0073' } });
    fireEvent.change(within(dialog).getByLabelText('Confirma el nuevo NIP'), {
      target: { value: '0073' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restablecer NIP' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('la confirmación distinta del NIP no llama a la API', async () => {
    let called = false;
    baseHandlers();
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', () => {
        called = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await findCustomer();
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nuevo NIP'), { target: { value: '0073' } });
    fireEvent.change(within(dialog).getByLabelText('Confirma el nuevo NIP'), {
      target: { value: '0074' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restablecer NIP' }));
    expect(await within(dialog).findByText('La confirmación del NIP no coincide.')).toBeInTheDocument();
    expect(called).toBe(false);
  });
});
