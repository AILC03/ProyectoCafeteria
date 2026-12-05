import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { invalidateCsrfToken, setCsrfToken } from '../../../../shared/api/client';
import { server } from '../../../../test/server';
import {
  correctAdminCustomer,
  getAdminCustomer,
  resetAdminCustomerPin,
  searchAdminCustomer,
  UnverifiableAdminCustomerError,
} from './adminCustomersApi';

const search = { id: '10', name: 'Ana', customerNumber: 'C000010' };
const detail = {
  ...search,
  phone: '+526641234567',
  recoveryEmail: null,
  recoveryEmailVerifiedAt: null,
  recentSale: { id: '9', saleNumber: 'V000009', soldAt: '2026-11-27T18:00:00.000Z' },
};

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => {
  invalidateCsrfToken();
  server.resetHandlers();
});

describe('API administrativa de clientes', () => {
  test('busca por identificador mediante POST y datos mínimos', async () => {
    let body: unknown;
    server.use(
      http.post('/api/v1/cashier/customers/search', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ data: { ...search, phone: '+526641234567' } });
      }),
    );
    await expect(searchAdminCustomer(' C000010 ')).resolves.toEqual(search);
    expect(body).toEqual({ identifier: 'C000010' });
  });

  test('normaliza teléfonos con espacios antes de buscar', async () => {
    let body: unknown;
    server.use(
      http.post('/api/v1/cashier/customers/search', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ data: search });
      }),
    );
    await searchAdminCustomer('664 123 4567');
    expect(body).toEqual({ identifier: '+526641234567' });
  });

  test('consulta el detalle mínimo con teléfono y última venta', async () => {
    server.use(http.get('/api/v1/admin/customers/10', () => HttpResponse.json({ data: detail })));
    await expect(getAdminCustomer('10')).resolves.toEqual(detail);
  });

  test('rechaza un detalle no verificable', async () => {
    server.use(
      http.get('/api/v1/admin/customers/10', () =>
        HttpResponse.json({ data: { ...detail, email: 'ana@example.com' } }),
      ),
    );
    await expect(getAdminCustomer('10')).rejects.toBeInstanceOf(UnverifiableAdminCustomerError);
  });

  test('corrige datos normalizando teléfono y enviando motivo', async () => {
    let body: unknown;
    server.use(
      http.patch('/api/v1/admin/customers/10', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: {
            ...search,
            name: 'Ana María',
            phone: '+526641234567',
            recoveryEmail: 'ana@example.com',
            recoveryEmailVerifiedAt: '2026-11-27T18:00:00.000Z',
          },
        });
      }),
    );
    const result = await correctAdminCustomer('10', {
      name: 'Ana María',
      phone: '6641234567',
      email: 'Ana@Example.com',
      reason: 'Corrección presencial',
    });
    expect(body).toEqual({
      name: 'Ana María',
      phone: '+526641234567',
      email: 'ana@example.com',
      reason: 'Corrección presencial',
    });
    expect(result.name).toBe('Ana María');
    expect(result.recoveryEmail).toBe('ana@example.com');
  });

  test('exige un cambio y un motivo en la corrección', async () => {
    await expect(correctAdminCustomer('10', { reason: 'Motivo' })).rejects.toThrow(TypeError);
    await expect(correctAdminCustomer('10', { name: 'Ana', reason: ' ' })).rejects.toThrow(
      TypeError,
    );
  });

  test('envía el reset con el NIP nuevo y su confirmación, sin devolver NIP', async () => {
    let body: unknown;
    server.use(
      http.post('/api/v1/admin/customers/10/pin-reset', async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await resetAdminCustomerPin('10', { newPin: '0073', confirmPin: '0073' });
    expect(body).toEqual({ newPin: '0073', confirmPin: '0073' });
  });

  test('rechaza NIP inválido o confirmación distinta antes de llamar a la API', async () => {
    await expect(
      resetAdminCustomerPin('10', { newPin: '73', confirmPin: '73' }),
    ).rejects.toThrow(TypeError);
    await expect(
      resetAdminCustomerPin('10', { newPin: '0073', confirmPin: '0074' }),
    ).rejects.toThrow(TypeError);
  });
});
