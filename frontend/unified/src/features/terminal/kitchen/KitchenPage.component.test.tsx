import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestRouter } from '../../../app/router';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { clearIdempotencyOperations } from '../../../shared/api/idempotency';
import { SessionProvider } from '../../../shared/auth/SessionProvider';
import { server } from '../../../test/server';

const preparacion = { id: '3', name: 'Cocina Uno', role: 'PREPARACION', accountType: 'STAFF', mustChangePin: false };
const cliente = { id: '1', name: 'Cliente', role: 'CLIENTE', accountType: 'CUSTOMER', mustChangePin: false };
const area = { id: '1', name: 'Principal', pendingParts: '1', pendingOrders: '1' };
const part = {
  id: '3', orderId: '7', folio: 'A000007', customerName: null, guestName: 'Ana',
  paidAt: '2099-01-01T12:05:00.000Z', createdAt: '2099-01-01T12:05:00.000Z',
  status: 'PENDING', items: [
    { orderItemId: '11', productName: 'Latte', quantity: 1, options: [{ groupName: 'Tamaño', optionName: 'Grande' }] },
  ],
};

function renderKitchen(actor = preparacion) {
  server.use(http.get('/api/v1/auth/me', () => HttpResponse.json({ data: actor })));
  render(<SessionProvider><RouterProvider router={createTestRouter(['/terminal/cocina'])} /></SessionProvider>);
}

function boardHandlers() {
  server.use(
    http.get('/api/v1/preparation/areas', () => HttpResponse.json({ data: [area] })),
    http.get('/api/v1/preparation/parts', () => HttpResponse.json({ data: [part], page: { limit: 20, nextCursor: null } })),
  );
}

beforeEach(() => { setCsrfToken('csrf-test'); });
afterEach(() => {
  invalidateCsrfToken();
  clearIdempotencyOperations();
  localStorage.clear();
});

describe('Terminal kitchen — tablero por área', () => {
  test('muestra áreas, partes y cierra una parte verificada', async () => {
    let posts = 0;
    boardHandlers();
    server.use(http.post('/api/v1/preparation/parts/3/ready', async ({ request }) => {
      posts += 1;
      expect(await request.json()).toEqual({});
      return HttpResponse.json({ data: {
        part: { id: '3', status: 'READY', readyAt: '2099-01-01T12:10:00.000Z' },
        order: { id: '7', folio: 'A000007', status: 'LISTO', readyAt: '2099-01-01T12:10:00.000Z' },
      } });
    }));
    renderKitchen();
    expect(await screen.findByRole('heading', { name: 'Principal' })).toBeInTheDocument();
    expect(await screen.findByText('1 × Latte')).toBeInTheDocument();
    expect(screen.getByText('Grande')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Completar Principal' }));
    expect(await screen.findByText(/Parte de A000007 completada/)).toBeInTheDocument();
    expect(posts).toBe(1);
  });

  test('muestra nombre registrado o invitado de la parte', async () => {
    boardHandlers();
    server.use(http.get('/api/v1/preparation/parts', () => HttpResponse.json({
      data: [{ ...part, guestName: null, customerName: 'Cliente Uno' }],
      page: { limit: 20, nextCursor: null },
    })));
    renderKitchen();
    expect(await screen.findByText('Cliente Uno')).toBeInTheDocument();
  });

  test('deniega clientes antes de consultar el tablero', async () => {
    let calls = 0;
    server.use(http.get('/api/v1/preparation/areas', () => { calls += 1; return HttpResponse.json({ data: [area] }); }));
    renderKitchen(cliente);
    expect(await screen.findByRole('heading', { name: 'Acceso no disponible' })).toBeInTheDocument();
    await waitFor(() => expect(calls).toBe(0));
  });
});
