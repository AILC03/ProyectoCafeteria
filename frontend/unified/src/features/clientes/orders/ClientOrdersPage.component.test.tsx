import { fireEvent, render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestRouter } from '../../../app/router';
import { SessionProvider } from '../../../shared/auth/SessionProvider';
import { idempotencyOperations } from '../../../shared/api/idempotency';
import { server } from '../../../test/server';
import { cashReceipts } from '../orders/cashReceipts';

const actor = { id: '42', name: 'Ana', role: 'CLIENTE', accountType: 'CUSTOMER', mustChangePin: false };
const order = {
  id: '12',
  folio: 'A000012',
  status: 'PENDIENTE_PAGO',
  paymentMethod: 'CASH',
  totalCents: '2000',
  createdAt: '2026-11-09T12:00:00.000Z',
  paymentExpiresAt: '2099-11-09T12:10:00.000Z',
  paidAt: null,
  readyAt: null,
};
const detail = {
  ...order,
  source: 'MOBILE',
  items: [{ productName: 'Agua', quantity: 1, unitPriceCents: '2000', lineTotalCents: '2000' }],
};
const preview = {
  sourceOrderId: '12',
  canCreateOrder: true,
  totalCents: '2000',
  items: [{ productId: '9', productName: 'Agua', quantity: 1, optionValueIds: [], currentUnitPriceCents: '2000', currentLineTotalCents: '2000' }],
  warnings: [],
};

function mockHistory() {
  server.use(
    http.get('/api/v1/auth/me', () => HttpResponse.json({ data: actor })),
    http.get('/api/v1/auth/csrf', () => HttpResponse.json({ data: { csrfToken: 'csrf-orders' } })),
    http.get('/api/v1/customers/me/orders', () => HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } })),
    http.get('/api/v1/orders/12', () => HttpResponse.json({ data: detail })),
    http.post('/api/v1/customers/me/orders/12/cash-qr', () =>
      HttpResponse.json({
        data: {
          purpose: 'CASH_PAYMENT',
          token: 'A'.repeat(43),
          qrPayload: `cafeteria:cash:${'A'.repeat(43)}`,
          expiresAt: '2099-11-09T12:30:00.000Z',
        },
      }),
    ),
    http.post('/api/v1/customers/me/orders/12/repeat-preview', () => HttpResponse.json({ data: preview })),
    http.get('/api/v1/categories', () => HttpResponse.json({ data: [], page: { limit: 100, nextCursor: null } })),
    http.get('/api/v1/products', () => HttpResponse.json({
      data: [{ id: '9', categoryId: '1', name: 'Agua', description: null, imageUrl: null, basePriceCents: '2000', isAvailable: true }],
      page: { limit: 100, nextCursor: null },
    })),
    http.get('/api/v1/products/9', () => HttpResponse.json({
      data: { id: '9', categoryId: '1', name: 'Agua', description: null, imageUrl: null, basePriceCents: '2000', isAvailable: true },
    })),
    http.get('/api/v1/products/9/options', () => HttpResponse.json({ data: [] })),
  );
}

function mount() {
  render(<SessionProvider><RouterProvider router={createTestRouter(['/cliente/pedidos'])} /></SessionProvider>);
}

beforeEach(() => { localStorage.clear(); idempotencyOperations.clear(); cashReceipts.clear(); });
afterEach(() => { localStorage.clear(); idempotencyOperations.clear(); cashReceipts.clear(); });

describe('customer order history', () => {
  test('shows articles, payment status and historical total with a repeat action', async () => {
    mockHistory();
    mount();
    expect(await screen.findByRole('heading', { name: 'Pedidos anteriores' })).toBeInTheDocument();
    expect(await screen.findByText('1 × Agua')).toBeInTheDocument();
    expect(screen.getByText('Pendiente de pago')).toBeInTheDocument();
    expect(screen.getAllByText('$20.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Los precios pueden cambiar/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Repetir pedido' }));
    const cart = await screen.findByRole('dialog', { name: 'Tu carrito' });
    expect(await within(cart).findByText(/1 × Agua/)).toBeInTheDocument();
  });

  test('opens the order dialog and shows the payment QR for a pending cash order', async () => {
    mockHistory();
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Ver orden A000012' }));
    const dialog = await screen.findByRole('dialog', { name: 'Orden A000012' });
    expect(within(dialog).getByText('1 × Agua')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mostrar QR de pago' }));
    expect(await within(dialog).findByRole('img', { name: /código qr para pagar/i })).toBeInTheDocument();
  });
});
