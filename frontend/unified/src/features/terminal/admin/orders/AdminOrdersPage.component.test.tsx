import { fireEvent, render, screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import { AdminOrdersPage } from './AdminOrdersPage';

const fixedNow = () => new Date('2026-11-27T18:00:00.000Z');

const order = {
  id: '7',
  folio: 'A000007',
  source: 'CASHIER',
  status: 'PENDIENTE_PAGO',
  paymentMethod: 'CASH',
  totalCents: '6500',
  customerId: null,
  customerName: null,
  guestName: 'Ana',
  paymentExpiresAt: '2026-11-27T18:30:00.000Z',
  paidAt: null,
  readyAt: null,
  createdAt: '2026-11-27T18:00:00.000Z',
};

const detail = {
  ...order,
  customerId: null,
  guestName: 'Ana',
  readyByEmployeeId: null,
  items: [
    {
      id: '1',
      productId: '10',
      productName: 'Latte',
      basePriceCents: '6500',
      unitPriceCents: '6500',
      quantity: 1,
      lineTotalCents: '6500',
      options: [
        { optionValueId: '5', groupName: 'Tamaño', optionName: 'Grande', surchargeCents: '0' },
      ],
    },
  ],
};

const adminTicket = {
  saleId: '9',
  saleNumber: 'V000009',
  orderFolio: 'A000007',
  soldAt: '2026-11-27T18:01:00.000Z',
  currency: 'MXN',
  totalCents: '6500',
  cashReceivedCents: '7000',
  changeCents: '500',
  items: [{ productName: 'Latte', quantity: 1, unitPriceCents: '6500', lineTotalCents: '6500' }],
  registration: null,
};

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => {
  invalidateCsrfToken();
  server.resetHandlers();
});

describe('Administración → Pedidos', () => {
  test('lista órdenes del periodo sin ofrecer acciones de cobro o cancelación', async () => {
    const requests: string[] = [];
    server.use(
      http.get('/api/v1/admin/orders', ({ request }) => {
        requests.push(request.url);
        return HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } });
      }),
    );
    render(<AdminOrdersPage now={fixedNow} />);

    expect(await screen.findByRole('heading', { name: 'Pedidos' })).toBeInTheDocument();
    expect(await screen.findByText('A000007')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Pedidos del periodo seleccionado' });
    expect(within(table).getByText('Pendiente de pago')).toBeInTheDocument();
    expect(within(table).getByText('Caja')).toBeInTheDocument();
    expect(within(table).getByText('$65.00')).toBeInTheDocument();
    expect(requests.every((url) => url.includes('/admin/orders'))).toBe(true);
    expect(screen.queryByRole('button', { name: /cobrar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument();
  });

  test('abre el detalle autorizado con productos y opciones', async () => {
    server.use(
      http.get('/api/v1/admin/orders', () =>
        HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } }),
      ),
      http.get('/api/v1/orders/7', () => HttpResponse.json({ data: detail })),
    );
    render(<AdminOrdersPage now={fixedNow} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Detalle' }));
    const region = await screen.findByRole('region', { name: 'Pedido A000007' });
    expect(within(region).getByText('Invitado: Ana')).toBeInTheDocument();
    expect(within(region).getByText('1 × Latte')).toBeInTheDocument();
    expect(within(region).getByText('Tamaño: Grande')).toBeInTheDocument();
  });

  test('muestra el ticket administrativo sin QR ni acciones de cobro', async () => {
    server.use(
      http.get('/api/v1/admin/orders', () =>
        HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } }),
      ),
      http.get('/api/v1/orders/7', () => HttpResponse.json({ data: detail })),
      http.get('/api/v1/admin/orders/7/ticket', () => HttpResponse.json({ data: adminTicket })),
    );
    render(<AdminOrdersPage now={fixedNow} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Detalle' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver ticket' }));
    expect((await screen.findAllByRole('heading', { name: 'Ticket V000009' })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('img', { name: /código qr para registrar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Imprimir ticket' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cobrar/i })).not.toBeInTheDocument();
  });

  test('sin pedidos muestra un estado vacío verificable', async () => {
    server.use(
      http.get('/api/v1/admin/orders', () =>
        HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } }),
      ),
    );
    render(<AdminOrdersPage now={fixedNow} />);
    expect(
      await screen.findByText('No hay pedidos que coincidan con el periodo y los filtros.'),
    ).toBeInTheDocument();
  });

  test('los filtros reinician la página y llegan al contrato', async () => {
    const requests: string[] = [];
    server.use(
      http.get('/api/v1/admin/orders', ({ request }) => {
        requests.push(request.url);
        return HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } });
      }),
    );
    render(<AdminOrdersPage now={fixedNow} />);
    await screen.findByText('A000007');

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'EN_PREPARACION' } });
    fireEvent.change(screen.getByLabelText('Origen'), { target: { value: 'MOBILE' } });
    fireEvent.change(screen.getByLabelText('Pago'), { target: { value: 'STRIPE' } });

    expect(await screen.findByText('A000007')).toBeInTheDocument();
    const last = new URL(requests.at(-1)!);
    expect(last.searchParams.get('status')).toBe('EN_PREPARACION');
    expect(last.searchParams.get('source')).toBe('MOBILE');
    expect(last.searchParams.get('method')).toBe('STRIPE');
  });

  test('un fallo de permisos no muestra datos parciales', async () => {
    server.use(
      http.get('/api/v1/admin/orders', () =>
        HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 }),
      ),
    );
    render(<AdminOrdersPage now={fixedNow} />);
    expect(
      await screen.findByText('No tienes permiso para consultar las órdenes.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('A000007')).not.toBeInTheDocument();
  });
});
