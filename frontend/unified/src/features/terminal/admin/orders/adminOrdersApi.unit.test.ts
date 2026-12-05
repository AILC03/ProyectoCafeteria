import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, test } from 'vitest';
import { server } from '../../../../test/server';
import {
  getAdminOrderDetail,
  getAdminOrders,
  UnverifiableAdminOrdersError,
} from './adminOrdersApi';
import type { PeriodRange } from '../dashboard/periods';

const period: PeriodRange = {
  preset: 'custom',
  from: '2026-11-01T08:00:00.000Z',
  to: '2026-11-27T08:00:00.000Z',
  label: '1 a 27 de noviembre',
};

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
  paymentExpiresAt: '2026-11-27T08:30:00.000Z',
  paidAt: null,
  readyAt: null,
  createdAt: '2026-11-27T08:00:00.000Z',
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

afterEach(() => server.resetHandlers());

describe('API administrativa de pedidos', () => {
  test('construye un query estricto con filtros, límite y cursor', async () => {
    let received = '';
    server.use(
      http.get('/api/v1/admin/orders', ({ request }) => {
        received = request.url;
        return HttpResponse.json({ data: [order], page: { limit: 20, nextCursor: null } });
      }),
    );
    const page = await getAdminOrders(
      period,
      { status: 'PENDIENTE_PAGO', source: 'CASHIER', method: 'CASH' },
      'abc',
      20,
    );
    const params = new URL(received).searchParams;
    expect(params.get('from')).toBe(period.from);
    expect(params.get('to')).toBe(period.to);
    expect(params.get('status')).toBe('PENDIENTE_PAGO');
    expect(params.get('source')).toBe('CASHIER');
    expect(params.get('method')).toBe('CASH');
    expect(params.get('limit')).toBe('20');
    expect(params.get('cursor')).toBe('abc');
    expect(page.items).toHaveLength(1);
  });

  test('rechaza rangos invertidos o mayores a un año antes de llamar a la API', async () => {
    await expect(getAdminOrders({ ...period, to: period.from }, {}, undefined, 20)).rejects.toThrow(
      TypeError,
    );
    await expect(
      getAdminOrders(
        { ...period, from: '2024-01-01T00:00:00.000Z', to: '2026-01-01T00:00:00.000Z' },
        {},
        undefined,
        20,
      ),
    ).rejects.toThrow(TypeError);
  });

  test('rechaza respuestas no verificables o con campos extra', async () => {
    server.use(
      http.get('/api/v1/admin/orders', () =>
        HttpResponse.json({ data: [{ ...order, extra: true }], page: { limit: 20, nextCursor: null } }),
      ),
    );
    await expect(getAdminOrders(period, {}, undefined, 20)).rejects.toBeInstanceOf(
      UnverifiableAdminOrdersError,
    );
  });

  test('valida el detalle y sus productos', async () => {
    server.use(http.get('/api/v1/orders/7', () => HttpResponse.json({ data: detail })));
    const parsed = await getAdminOrderDetail('7');
    expect(parsed.folio).toBe('A000007');
    expect(parsed.items[0].options[0].optionName).toBe('Grande');
  });

  test('rechaza un detalle sin productos verificables', async () => {
    server.use(
      http.get('/api/v1/orders/7', () =>
        HttpResponse.json({ data: { ...detail, items: [{ ...detail.items[0], quantity: 0 }] } }),
      ),
    );
    await expect(getAdminOrderDetail('7')).rejects.toBeInstanceOf(UnverifiableAdminOrdersError);
  });
});
