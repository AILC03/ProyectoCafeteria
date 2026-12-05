import { beforeEach, describe, expect, test } from 'vitest';
import { HttpResponse, http } from 'msw';
import { ApiError, setCsrfToken } from '../../../shared/api/client';
import { server } from '../../../test/server';
import {
  UnverifiableAvailabilityResponseError,
  formatAvailabilityError,
  listAvailabilityCatalog,
  setCategoryAvailability,
  setOptionValueAvailability,
  setProductAvailability,
} from './availabilityApi';

const adminProduct = {
  id: '10', categoryId: '1', name: 'Latte', description: null,
  basePriceCents: '6500', imageUrl: null, imagePublicId: null, imageVersion: null,
  isAvailable: true, deletedAt: null,
  createdAt: '2099-01-01T12:00:00.000Z', updatedAt: '2099-01-01T12:00:00.000Z',
};
const catalog = {
  data: {
    categories: [{
      id: '1',
      name: 'Bebidas',
      isActive: true,
      products: [
        { id: '10', name: 'Latte', basePriceCents: '6500', isAvailable: true },
        { id: '11', name: 'Café', basePriceCents: '4500', isAvailable: false },
      ],
    }],
    optionGroups: [{
      id: '3',
      name: 'Leche',
      values: [{ id: '5', name: 'Entera', isAvailable: true }],
    }],
  },
};

beforeEach(() => { setCsrfToken('csrf-test'); });

describe('availability API (TASK-18)', () => {
  test('lists categories, products, option groups and values, including disabled ones', async () => {
    server.use(http.get('/api/v1/availability', () => HttpResponse.json(catalog)));
    const result = await listAvailabilityCatalog();
    expect(result.categories[0].products.map((product) => product.isAvailable)).toEqual([true, false]);
    expect(result.optionGroups[0].values[0]).toEqual({ id: '5', name: 'Entera', isAvailable: true });

    server.use(http.get('/api/v1/availability', () => HttpResponse.json({ ...catalog, surprise: true })));
    await expect(listAvailabilityCatalog()).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.get('/api/v1/availability', () => HttpResponse.json({
      data: { ...catalog.data, categories: [{ ...catalog.data.categories[0], extra: 'x' }] },
    })));
    await expect(listAvailabilityCatalog()).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.get('/api/v1/availability', () => HttpResponse.json({
      data: { ...catalog.data, optionGroups: [{ ...catalog.data.optionGroups[0], values: [{ id: '5', isAvailable: true }] }] },
    })));
    await expect(listAvailabilityCatalog()).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
  });

  test('sends exactly isAvailable with CSRF and applies only a verified product response', async () => {
    const bodies: unknown[] = [];
    const headers: Array<string | null> = [];
    server.use(http.patch('/api/v1/products/10/availability', async ({ request }) => {
      bodies.push(await request.json());
      headers.push(request.headers.get('X-CSRF-Token'));
      return HttpResponse.json({ data: { ...adminProduct, isAvailable: false } });
    }));
    const result = await setProductAvailability('10', false);
    expect(result.isAvailable).toBe(false);
    expect(bodies).toEqual([{ isAvailable: false }]);
    expect(headers).toEqual(['csrf-test']);

    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ data: adminProduct, extra: 'x' })));
    await expect(setProductAvailability('10', true)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ data: { ...adminProduct, isAvailable: 'false' } })));
    await expect(setProductAvailability('10', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ data: { ...adminProduct, id: '11', isAvailable: false } })));
    await expect(setProductAvailability('10', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ data: adminProduct })));
    await expect(setProductAvailability('10', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
  });

  test('disables a category with exactly isActive and verifies the response', async () => {
    const bodies: unknown[] = [];
    server.use(http.patch('/api/v1/categories/1/availability', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ data: { id: '1', name: 'Bebidas', isActive: false } });
    }));
    expect(await setCategoryAvailability('1', false)).toEqual({ id: '1', name: 'Bebidas', isActive: false });
    expect(bodies).toEqual([{ isActive: false }]);

    server.use(http.patch('/api/v1/categories/1/availability', () => HttpResponse.json({ data: { id: '1', name: 'Bebidas', isActive: true } })));
    await expect(setCategoryAvailability('1', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.patch('/api/v1/categories/1/availability', () => HttpResponse.json({ data: { id: '1', name: 'Bebidas', isActive: false, surprise: true } })));
    await expect(setCategoryAvailability('1', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
  });

  test('disables an option value globally with exactly isAvailable', async () => {
    const bodies: unknown[] = [];
    server.use(http.patch('/api/v1/option-values/5/availability', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ data: { id: '5', optionGroupId: '3', name: 'Entera', isAvailable: false } });
    }));
    expect(await setOptionValueAvailability('5', false)).toEqual({ id: '5', optionGroupId: '3', name: 'Entera', isAvailable: false });
    expect(bodies).toEqual([{ isAvailable: false }]);

    server.use(http.patch('/api/v1/option-values/5/availability', () => HttpResponse.json({ data: { id: '5', optionGroupId: '3', name: 'Entera', isAvailable: true } })));
    await expect(setOptionValueAvailability('5', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
    server.use(http.patch('/api/v1/option-values/5/availability', () => HttpResponse.json({ data: { id: '6', optionGroupId: '3', name: 'Entera', isAvailable: false } })));
    await expect(setOptionValueAvailability('5', false)).rejects.toBeInstanceOf(UnverifiableAvailabilityResponseError);
  });

  test('rejects invalid input and maps denied or conflicting responses', async () => {
    await expect(setProductAvailability('0', true)).rejects.toBeInstanceOf(TypeError);
    await expect(setProductAvailability('10', 'true' as unknown as boolean)).rejects.toBeInstanceOf(TypeError);
    await expect(setCategoryAvailability('0', true)).rejects.toBeInstanceOf(TypeError);
    await expect(setOptionValueAvailability('0', true)).rejects.toBeInstanceOf(TypeError);

    server.use(http.patch('/api/v1/products/11/availability', () => HttpResponse.json({ status: 403, code: 'FORBIDDEN', title: 'Denegado' }, { status: 403 })));
    await expect(setProductAvailability('11', false)).rejects.toMatchObject({ status: 403 });
    expect(formatAvailabilityError(new ApiError(403, 'denied', { code: 'FORBIDDEN' }))).toMatch(/sólo caja y administración/i);
    expect(formatAvailabilityError(new ApiError(404, 'missing'))).toMatch(/ya no existe/i);
  });
});
