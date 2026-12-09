import { fireEvent, render, screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminCustomersPage } from './AdminCustomersPage';

const listItem = {
  id: '10',
  customerNumber: 'C000010',
  name: 'Ana',
  phone: '+526641234567',
  recoveryEmail: null,
  recoveryEmailVerifiedAt: null,
};

const detail = {
  ...listItem,
  recentSale: { id: '9', saleNumber: 'V000009', soldAt: '2026-11-27T18:00:00.000Z' },
};

function baseHandlers() {
  server.use(
    http.get('/api/v1/admin/customers', () =>
      HttpResponse.json({ data: [listItem], page: { limit: 50, nextCursor: null } }),
    ),
    http.get('/api/v1/admin/customers/10', () => HttpResponse.json({ data: detail })),
  );
}

async function expandCustomer(): Promise<void> {
  render(<AdminCustomersPage />);
  const toggle = await screen.findByRole('button', { name: /Ana.*C000010/ });
  fireEvent.click(toggle);
  expect(await screen.findByText(/V000009/)).toBeInTheDocument();
}

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => {
  invalidateCsrfToken();
  server.resetHandlers();
});

describe('Administración → Clientes', () => {
  test('lista clientes automáticamente sin botón de dar de baja y expande la ficha', async () => {
    baseHandlers();
    await expandCustomer();
    expect(screen.queryByRole('button', { name: /Dar de baja/i })).not.toBeInTheDocument();
    expect(screen.getByText('Sin correo registrado')).toBeInTheDocument();
    expect(screen.getByText(/V000009/)).toBeInTheDocument();
    expect(screen.queryByText('ana@example.com')).not.toBeInTheDocument();
  });

  test('filtra clientes en tiempo real desde el buscador y permite limpiar', async () => {
    server.use(
      http.get('/api/v1/admin/customers', () =>
        HttpResponse.json({
          data: [
            listItem,
            {
              id: '11',
              customerNumber: 'C000011',
              name: 'Luis',
              phone: '+526649998877',
              recoveryEmail: 'luis@example.com',
              recoveryEmailVerifiedAt: '2026-11-27T18:00:00.000Z',
            },
          ],
          page: { limit: 50, nextCursor: null },
        }),
      ),
    );
    render(<AdminCustomersPage />);
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Luis')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Buscar clientes');
    fireEvent.change(searchInput, { target: { value: 'C000011' } });
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
    expect(screen.getByText('Luis')).toBeInTheDocument();
    expect(screen.getByText('1 de 2 clientes')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'inexistente' } });
    expect(screen.getByText('Ningún cliente coincide con la búsqueda.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Luis')).toBeInTheDocument();
  });

  test('corrige el nombre con motivo y actualiza la tarjeta y la ficha', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.patch('/api/v1/admin/customers/10', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: {
            ...listItem,
            name: 'Ana María',
          },
        });
      }),
    );
    await expandCustomer();
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana María' } });
    fireEvent.change(screen.getByLabelText('Motivo de la corrección'), {
      target: { value: 'Corrección presencial' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar corrección' }));

    expect(
      await screen.findByText('Datos del cliente corregidos y auditados.'),
    ).toBeInTheDocument();
    expect(body).toEqual({ name: 'Ana María', reason: 'Corrección presencial' });
    expect(screen.getAllByText('Ana María').length).toBeGreaterThanOrEqual(1);
  });

  test('registra o modifica el correo de recuperación desde la ficha', async () => {
    let body: unknown;
    baseHandlers();
    server.use(
      http.patch('/api/v1/admin/customers/10', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: {
            ...listItem,
            recoveryEmail: 'ana@example.com',
            recoveryEmailVerifiedAt: '2026-11-27T18:00:00.000Z',
          },
        });
      }),
    );
    await expandCustomer();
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
    render(<AdminCustomersPage />);
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Restablecer NIP de Ana' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nuevo NIP'), { target: { value: '0073' } });
    fireEvent.change(within(dialog).getByLabelText('Confirma el nuevo NIP'), {
      target: { value: '0073' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restablecer NIP' }));

    expect(
      await screen.findByText('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.'),
    ).toBeInTheDocument();
    expect(body).toEqual({ newPin: '0073', confirmPin: '0073' });
  });

  test('pagina la lista de clientes con Anterior y Siguiente', async () => {
    server.use(
      http.get('/api/v1/admin/customers', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === 'cursor-2') {
          return HttpResponse.json({
            data: [
              {
                id: '11',
                customerNumber: 'C000011',
                name: 'Luis',
                phone: '+526649998877',
                recoveryEmail: null,
                recoveryEmailVerifiedAt: null,
              },
            ],
            page: { limit: 50, nextCursor: null },
          });
        }
        return HttpResponse.json({
          data: [listItem],
          page: { limit: 50, nextCursor: 'cursor-2' },
        });
      }),
    );

    render(<AdminCustomersPage />);
    expect(await screen.findByText('Ana')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Luis')).toBeInTheDocument();
    expect(screen.getByText('Página 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(await screen.findByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Página 1')).toBeInTheDocument();
  });
});
