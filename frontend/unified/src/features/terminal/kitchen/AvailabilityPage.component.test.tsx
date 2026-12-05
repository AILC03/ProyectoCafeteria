import { fireEvent, render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createTestRouter } from '../../../app/router';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { clearIdempotencyOperations } from '../../../shared/api/idempotency';
import { SessionProvider } from '../../../shared/auth/SessionProvider';
import { server } from '../../../test/server';

const cajero = { id: '2', name: 'Cajero Uno', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };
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
      products: [{ id: '10', name: 'Latte', basePriceCents: '6500', isAvailable: true }],
    }],
    optionGroups: [{
      id: '3',
      name: 'Leche',
      values: [{ id: '5', name: 'Entera', isAvailable: true }],
    }],
  },
};

function mockCatalog() {
  server.use(http.get('/api/v1/availability', () => HttpResponse.json(catalog)));
}

function renderAvailability(actor = cajero) {
  server.use(http.get('/api/v1/auth/me', () => HttpResponse.json({ data: actor })));
  render(<SessionProvider><RouterProvider router={createTestRouter(['/terminal/disponibilidad'])} /></SessionProvider>);
}

beforeEach(() => { setCsrfToken('csrf-test'); });
afterEach(() => {
  invalidateCsrfToken();
  clearIdempotencyOperations();
  localStorage.clear();
});

describe('Terminal availability (TASK-18)', () => {
  test('lists products by category and changes availability only after a verified response', async () => {
    const bodies: unknown[] = [];
    mockCatalog();
    server.use(http.patch('/api/v1/products/10/availability', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ data: { ...adminProduct, isAvailable: false } });
    }));
    renderAvailability();
    fireEvent.click(await screen.findByText('Bebidas'));
    fireEvent.click(await screen.findByRole('button', { name: 'Agotar Latte' }));
    expect(await screen.findByRole('button', { name: 'Habilitar Latte' })).toBeEnabled();
    expect(screen.getByText('○ Agotado')).toBeInTheDocument();
    expect(bodies).toEqual([{ isAvailable: false }]);
    expect(localStorage.length).toBe(0);
  });

  test('lists option values by group and disables a shared value globally', async () => {
    const bodies: unknown[] = [];
    mockCatalog();
    server.use(http.patch('/api/v1/option-values/5/availability', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ data: { id: '5', optionGroupId: '3', name: 'Entera', isAvailable: false } });
    }));
    renderAvailability();
    fireEvent.change(await screen.findByLabelText('Gestionar'), { target: { value: 'optionValues' } });
    fireEvent.click(screen.getByText('Leche'));
    fireEvent.click(await screen.findByRole('button', { name: 'Deshabilitar Entera' }));
    expect(await screen.findByRole('button', { name: 'Habilitar Entera' })).toBeEnabled();
    expect(screen.getByText('Deshabilitado')).toBeInTheDocument();
    expect(bodies).toEqual([{ isAvailable: false }]);
  });

  test('lists categories and disables them without changing product state', async () => {
    const bodies: unknown[] = [];
    mockCatalog();
    server.use(http.patch('/api/v1/categories/1/availability', async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ data: { id: '1', name: 'Bebidas', isActive: false } });
    }));
    renderAvailability();
    fireEvent.change(await screen.findByLabelText('Gestionar'), { target: { value: 'categories' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Deshabilitar Bebidas' }));
    expect(await screen.findByRole('button', { name: 'Habilitar Bebidas' })).toBeEnabled();
    expect(screen.getByText('Deshabilitada')).toBeInTheDocument();
    expect(bodies).toEqual([{ isActive: false }]);
  });

  test('keeps local state untouched when the response cannot be verified', async () => {
    mockCatalog();
    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ data: { ...adminProduct, isAvailable: false, surprise: true } })));
    renderAvailability();
    fireEvent.click(await screen.findByText('Bebidas'));
    fireEvent.click(await screen.findByRole('button', { name: 'Agotar Latte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no se puede verificar/i);
    expect(screen.getByRole('button', { name: 'Agotar Latte' })).toBeEnabled();
  });

  test('reports a denied mutation without claiming success', async () => {
    mockCatalog();
    server.use(http.patch('/api/v1/products/10/availability', () => HttpResponse.json({ status: 403, code: 'FORBIDDEN', title: 'Denegado' }, { status: 403 })));
    renderAvailability();
    fireEvent.click(await screen.findByText('Bebidas'));
    fireEvent.click(await screen.findByRole('button', { name: 'Agotar Latte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/sólo caja y administración/i);
    expect(screen.getByRole('button', { name: 'Agotar Latte' })).toBeEnabled();
  });
});
