import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createTestRouter } from '../../../app/router';
import { invalidateCsrfToken, setCsrfToken } from '../../../shared/api/client';
import { SessionProvider } from '../../../shared/auth/SessionProvider';
import { server } from '../../../test/server';
import { productRankingForUrl } from '../../../test/rankingFixture';
import { salesSeriesForUrl } from '../../../test/seriesFixture';

const admin = { id: '1', name: 'Administrador', role: 'ADMINISTRADOR', accountType: 'STAFF', mustChangePin: false };
const cashier = { id: '2', name: 'Caja', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };
const category = { id: '1', name: 'Bebidas', isActive: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', preparationAreaId: null, preparationAreaName: null };

function dashboardSummary(url: string) {
  const query = new URL(url).searchParams;
  const from = query.get('from')!;
  const to = query.get('to')!;
  const duration = Date.parse(to) - Date.parse(from);
  return {
    generatedAt: new Date().toISOString(),
    currency: 'MXN',
    period: {
      from,
      to,
      timeZone: 'America/Tijuana',
      previousFrom: new Date(Date.parse(from) - duration).toISOString(),
      previousTo: from,
    },
    totalCents: '4500',
    ticketCount: '1',
    averageTicketCents: '4500',
    unitsSold: '1',
    paymentMix: { cashCents: '4500', stripeCents: '0' },
    comparison: {
      totalCents: { previous: '0', change: '4500', changePercent: null },
      ticketCount: { previous: '0', change: '1', changePercent: null },
      averageTicketCents: { previous: '0', change: '4500', changePercent: null },
      unitsSold: { previous: '0', change: '1', changePercent: null },
    },
  };
}

function setup(actor = admin, path = '/terminal/administracion') {
  server.use(
    http.get('/api/v1/auth/me', () => HttpResponse.json({ data: actor })),
    http.get('/api/v1/admin/option-values', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
    http.get('/api/v1/admin/dashboard/summary', ({ request }) =>
      HttpResponse.json({ data: dashboardSummary(request.url) }),
    ),
    http.get('/api/v1/cash-sessions/current', () => HttpResponse.json({ data: null })),
    http.get('/api/v1/admin/preparation-areas', () => HttpResponse.json({
      data: [{ id: '5', name: 'Principal', isActive: true, categoryCount: '0', categories: [] }],
    })),
    http.get('/api/v1/sales', () =>
      HttpResponse.json({ data: [], page: { limit: 5, nextCursor: null } }),
    ),
    http.get('/api/v1/admin/dashboard/sales-series', ({ request }) =>
      HttpResponse.json({ data: salesSeriesForUrl(request.url) }),
    ),
    http.get('/api/v1/admin/dashboard/product-ranking', ({ request }) =>
      HttpResponse.json({ data: productRankingForUrl(request.url) }),
    ),
  );
  render(<SessionProvider><RouterProvider router={createTestRouter([path])} /></SessionProvider>);
}

beforeEach(() => setCsrfToken('admin-test'));
afterEach(() => invalidateCsrfToken());

function setupOptionsDialog() {
  const product = { id: '8', categoryId: '1', name: 'Latte', description: null, basePriceCents: '6550', imageUrl: null, imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' };
  server.use(
    http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
    http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [{ id: '3', name: 'Leche', pricingScope: 'PER_PRODUCT', deletedAt: null }], page: { limit: 20, nextCursor: null } })),
    http.get('/api/v1/admin/products', () => HttpResponse.json({ data: [product], page: { limit: 20, nextCursor: null } })),
    http.get('/api/v1/admin/products/8/configuration', () => HttpResponse.json({ data: { groups: [{ groupId: '3', minSelections: 0, maxSelections: 1, values: [{ valueId: '4', surchargeOverrideCents: '0' }] }] } })),
  );
  setup(admin, '/terminal/administracion/catalogo');
  server.use(http.get('/api/v1/admin/option-values', () => HttpResponse.json({ data: [{ id: '4', optionGroupId: '3', name: 'Avena', globalSurchargeCents: null, isAvailable: true, deletedAt: null }], page: { limit: 20, nextCursor: null } })));
}

describe('product options modal (D-39)', () => {
  test.each(['Escape', 'Cerrar', 'backdrop'])('opens a portal, traps/restores focus and closes via %s without moving registration into the dialog', async (method) => {
    setupOptionsDialog();
    const opener = await screen.findByRole('button', { name: 'Opciones de Latte' });
    opener.focus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Opciones de Latte' });
    expect(document.querySelector('.admin-collection')?.contains(dialog)).toBe(false);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    expect(within(dialog).queryByLabelText('Categoría')).not.toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
    const close = within(dialog).getByRole('button', { name: 'Cerrar' });
    const last = within(dialog).getByRole('button', { name: 'Guardar configuración' });
    last.focus(); fireEvent.keyDown(document, { key: 'Tab' }); expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true }); expect(last).toHaveFocus();
    if (method === 'Escape') fireEvent.keyDown(document, { key: 'Escape' });
    else if (method === 'Cerrar') fireEvent.click(close);
    else fireEvent.click(dialog.parentElement!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  test('confirms closing changed options and keeps the configuration draft when reopened', async () => {
    setupOptionsDialog();
    const opener = await screen.findByRole('button', { name: 'Opciones de Latte' });
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog');
    const surcharge = await within(dialog).findByLabelText(/Recargo en pesos para Avena/);
    fireEvent.change(surcharge, { target: { value: '3.25' } });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(confirm).toHaveBeenCalled(); expect(screen.getByRole('dialog')).toBeInTheDocument();
    confirm.mockReturnValue(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(opener);
    expect(await within(screen.getByRole('dialog')).findByLabelText(/Recargo en pesos para Avena/)).toHaveValue('3.25');
    confirm.mockRestore();
  });

  test.each(['add group', 'remove group', 'create value'])('confirms unsaved programmatic draft changes after %s and allows canceling close', async (action) => {
    setupOptionsDialog();
    server.use(
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [
        { id: '3', name: 'Leche', pricingScope: 'PER_PRODUCT', deletedAt: null },
        { id: '5', name: 'Tamaño', pricingScope: 'PER_PRODUCT', deletedAt: null },
      ], page: { limit: 20, nextCursor: null } })),
      http.put('/api/v1/admin/products/8/configuration', async ({ request }) => HttpResponse.json({ data: await request.json() })),
      http.post('/api/v1/admin/option-groups/3/values', () => HttpResponse.json({ data: { id: '6', optionGroupId: '3', name: 'Entera', globalSurchargeCents: null, isAvailable: true, deletedAt: null } }, { status: 201 })),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Latte' }));
    const dialog = await screen.findByRole('dialog');
    const save = await within(dialog).findByRole('button', { name: 'Guardar configuración' });
    await waitFor(() => expect(save).toBeEnabled());
    if (action !== 'remove group') {
      if (action === 'add group') fireEvent.change(within(dialog).getByLabelText('Grupo de opciones'), { target: { value: '5' } });
      else fireEvent.change(within(dialog).getByLabelText('Nombre del nuevo valor para Leche'), { target: { value: 'Entera' } });
      // Clear the dirty flag from the preceding DOM event. Only the next
      // programmatic draft mutation should require confirmation afterwards.
      fireEvent.click(save);
      expect(await within(dialog).findByText('Configuración guardada y verificada.')).toBeInTheDocument();
      await waitFor(() => expect(save).toBeEnabled());
    }
    if (action === 'add group') fireEvent.click(within(dialog).getByRole('button', { name: 'Agregar grupo' }));
    else if (action === 'remove group') fireEvent.click(within(dialog).getByRole('button', { name: 'Retirar grupo Leche' }));
    else {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Crear valor' }));
      expect(await within(dialog).findByRole('checkbox', { name: 'Entera' })).toBeChecked();
      await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toBeVisible());
      expect(within(dialog).getByLabelText('Nombre del nuevo valor para Leche')).toHaveValue('');
    }
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(dialog).toBeInTheDocument();
      if (action === 'add group') expect(within(dialog).getByRole('group', { name: 'Tamaño' })).toBeInTheDocument();
      else if (action === 'remove group') expect(within(dialog).queryByRole('group', { name: 'Leche' })).not.toBeInTheDocument();
      else expect(within(dialog).getByRole('checkbox', { name: 'Entera' })).toBeChecked();
    } finally { confirm.mockRestore(); }
  });

  test('blocks closing during PUT and keeps uncertainty across reopening until explicit reconciliation', async () => {
    setupOptionsDialog();
    let puts = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    server.use(http.put('/api/v1/admin/products/8/configuration', async () => { puts++; await gate; return HttpResponse.error(); }));
    const opener = await screen.findByRole('button', { name: 'Opciones de Latte' });
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar configuración' }));
    await waitFor(() => expect(puts).toBe(1));
    expect(within(dialog).queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' }); fireEvent.click(dialog.parentElement!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Resultado incierto');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(opener);
    const reopened = screen.getByRole('dialog');
    expect(reopened.contains(document.activeElement)).toBe(true);
    expect(within(reopened).getByRole('button', { name: 'Guardar configuración' })).toBeDisabled();
    expect(puts).toBe(1);
    fireEvent.click(within(reopened).getByRole('button', { name: 'Consultar configuración antes de continuar' }));
    await waitFor(() => expect(within(reopened).getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
    expect(puts).toBe(1);
  });

  test('still confirms unfinished inline fields after saving the product configuration', async () => {
    setupOptionsDialog();
    server.use(http.put('/api/v1/admin/products/8/configuration', async ({ request }) => HttpResponse.json({ data: await request.json() })));
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Latte' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
    fireEvent.change(within(dialog).getByLabelText('Grupo de opciones'), { target: { value: '__new__' } });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Sin crear' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar configuración' }));
    expect(await within(dialog).findByText('Configuración guardada y verificada.')).toBeInTheDocument();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(confirm).toHaveBeenCalled(); expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nombre del grupo')).toHaveValue('Sin crear');
    confirm.mockRestore();
  });

  test('blocks Escape and backdrop closing during an inline group write', async () => {
    setupOptionsDialog();
    let posts = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    server.use(http.post('/api/v1/admin/option-groups', async () => { posts++; await gate; return HttpResponse.error(); }));
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Latte' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
    fireEvent.change(within(dialog).getByLabelText('Grupo de opciones'), { target: { value: '__new__' } });
    fireEvent.change(within(dialog).getByLabelText('Nombre del grupo'), { target: { value: 'Extra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear grupo' }));
    await waitFor(() => expect(posts).toBe(1));
    expect(within(dialog).queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' }); fireEvent.click(dialog.parentElement!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Resultado incierto');
    expect(posts).toBe(1);
  });
});

describe('administrative workspace (TASK-19)', () => {
  test('opens product creation in a modal instead of leaving the form at the bottom', async () => {
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/products', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/option-values', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
    );
    setup(admin, '/terminal/administracion/catalogo');
    expect(screen.queryByLabelText('Categoría')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir producto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir producto' });
    expect(within(dialog).getByLabelText('Categoría')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByLabelText('Categoría')).not.toBeInTheDocument();
  });

  test.each(['rejected', 'uncertain'])('product registration keeps a confirmed product after %s options PUT and reconciles without another POST', async (failure) => {
    let posts = 0;
    let puts = 0;
    let reads = 0;
    let persisted: unknown = { groups: [] };
    const product = { id: '8', categoryId: '1', name: 'Latte', description: null, basePriceCents: '6550', imageUrl: null, imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' };
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [{ id: '3', name: 'Leche', pricingScope: 'PER_PRODUCT', deletedAt: null }], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/products', () => HttpResponse.json({ data: posts > 0 ? [product] : [], page: { limit: 20, nextCursor: null } })),
      http.post('/api/v1/admin/products', () => { posts++; return HttpResponse.json({ data: product }, { status: 201 }); }),
      http.get('/api/v1/admin/products/8/configuration', () => { reads++; return HttpResponse.json({ data: persisted }); }),
      http.put('/api/v1/admin/products/8/configuration', async ({ request }) => {
        puts++;
        const body: unknown = await request.json();
        if (puts === 1 && failure === 'rejected') return HttpResponse.json({ status: 409, code: 'CONFLICT', title: 'Conflicto' }, { status: 409 });
        persisted = body;
        return puts === 1 ? HttpResponse.error() : HttpResponse.json({ data: persisted });
      }),
    );
    setup(admin, '/terminal/administracion/catalogo');
    server.use(http.get('/api/v1/admin/option-values', () => HttpResponse.json({ data: [{ id: '4', optionGroupId: '3', name: 'Avena', globalSurchargeCents: null, isAvailable: true, deletedAt: null }], page: { limit: 20, nextCursor: null } })));
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir producto' }));
    fireEvent.change(await screen.findByLabelText('Categoría'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Latte' } });
    fireEvent.change(screen.getByLabelText(/Precio en pesos/), { target: { value: '65.50' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Grupo de opciones'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar grupo' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Avena' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText(/creado. No vuelvas a registrarlo/)).toBeInTheDocument();
    if (failure === 'uncertain') expect(screen.getByText(/Resultado incierto/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Latte' }));
    const retry = await screen.findByRole('button', { name: 'Guardar configuración' });
    await waitFor(() => expect(retry).toBeEnabled());
    expect(screen.getByRole('checkbox', { name: 'Avena' })).toBeChecked();
    expect(reads).toBe(1);
    expect(puts).toBe(1);
    fireEvent.click(retry);
    expect(await screen.findByText('Configuración guardada y verificada.')).toBeInTheDocument();
    expect(posts).toBe(1);
    expect(puts).toBe(2);
  });

  test('configuration read failure offers explicit retry and never enables saving before a successful read', async () => {
    const product = { id: '8', categoryId: '1', name: 'Latte', description: null, basePriceCents: '6550', imageUrl: null, imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' };
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/products', () => HttpResponse.json({ data: [product], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/products/8/configuration', () => HttpResponse.error()),
    );
    setup(admin, '/terminal/administracion/catalogo');
    fireEvent.click(await screen.findByRole('button', { name: 'Opciones de Latte' }));
    const retry = await screen.findByRole('button', { name: 'Consultar configuración antes de continuar' });
    expect(screen.queryByRole('button', { name: 'Guardar configuración' })).not.toBeInTheDocument();
    server.use(http.get('/api/v1/admin/products/8/configuration', () => HttpResponse.json({ data: { groups: [] } })));
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar configuración' })).toBeEnabled());
  });

  test('creates a product with a category select and price typed in pesos', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
      http.get('/api/v1/admin/products', () => HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } })),
      http.post('/api/v1/admin/products', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ data: { id: '8', categoryId: '1', name: 'Latte', description: null, basePriceCents: '6550', imageUrl: null, imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' } }, { status: 201 });
      }),
    );
    setup(admin, '/terminal/administracion/catalogo');
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir producto' }));
    fireEvent.change(await screen.findByLabelText('Categoría'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Latte' } });
    fireEvent.change(screen.getByLabelText(/Precio en pesos/), { target: { value: '65.50' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bodies).toEqual([{ name: 'Latte', categoryId: '1', basePriceCents: '6550', description: null, isAvailable: true }]));
  });

  test('shows API product availability and missing-image status without inventing an image or write', async () => {
    const writes: string[] = [];
    server.use(
      http.get('/api/v1/admin/products', () => HttpResponse.json({ data: [{ id: '2', categoryId: '1', name: 'Café', description: null, basePriceCents: '4500', imageUrl: null, imagePublicId: null, imageVersion: null, isAvailable: false, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z' }], page: { limit: 20, nextCursor: null } })),
      http.patch('/api/v1/admin/products/2', () => { writes.push('PATCH'); return HttpResponse.json({ data: null }); }),
    );
    setup(admin, '/terminal/administracion/catalogo');
    expect(await screen.findByText('Sin imagen')).toBeInTheDocument();
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    expect(screen.getByText('$45.00')).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  test('shows backend dashboard and allows catalog CRUD only for ADMINISTRADOR', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.post('/api/v1/admin/categories', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ data: { ...category, id: '2', name: 'Comida' } }, { status: 201 });
      }),
    );
    setup(admin, '/terminal/reportes');
    expect(await screen.findByText('Ventas registradas')).toBeInTheDocument();
    expect((await screen.findAllByText('$45.00')).length).toBeGreaterThanOrEqual(2);
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegación de terminal' })).getByRole('link', { name: 'Configuración' }));
    const tabs = await screen.findByRole('navigation', { name: 'Secciones de configuración' });
    fireEvent.click(within(tabs).getByRole('link', { name: 'Categorías' }));
    expect(await screen.findByText('Bebidas')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Nombre' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Añadir categoría' }));
    const categoryDialog = await screen.findByRole('dialog', { name: 'Añadir categoría' });
    fireEvent.change(within(categoryDialog).getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Comida' } });
    fireEvent.click(within(categoryDialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Añadir categoría' })).not.toBeInTheDocument());
    expect(await screen.findByRole('status', { name: '' })).toHaveTextContent('guardado');
    expect(bodies).toEqual([{ name: 'Comida', isActive: true }]);
  });

  test('asigna el área de preparación desde el formulario de categoría', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.post('/api/v1/admin/categories', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ data: { ...category, id: '7', name: 'Barra', preparationAreaId: '5', preparationAreaName: 'Principal' } }, { status: 201 });
      }),
    );
    setup();
    fireEvent.click(within(await screen.findByRole('navigation', { name: 'Secciones de configuración' })).getByRole('link', { name: 'Categorías' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir categoría' }));
    const dialog = await screen.findByRole('dialog', { name: 'Añadir categoría' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Barra' } });
    fireEvent.change(within(dialog).getByLabelText('Área de preparación'), { target: { value: '5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bodies).toEqual([{ name: 'Barra', isActive: true, preparationAreaId: '5' }]));
  });
  test('la sección Caja permanece en Administración y no abre la caja operativa', async () => {
    const requested: string[] = [];
    server.use(
      http.get('/api/v1/admin/cash-sessions', () => {
        requested.push('admin-cash');
        return HttpResponse.json({
          data: [],
          summary: {
            sessionCount: '0',
            closedCount: '0',
            openCount: '0',
            shortageCents: '0',
            surplusCents: '0',
            differenceCount: '0',
          },
          page: { limit: 20, nextCursor: null },
        });
      }),
      http.get('/api/v1/cash-sessions/current', () => {
        requested.push('operational-cash');
        return HttpResponse.json({ data: null });
      }),
    );
    setup(admin, '/terminal/reportes');
    const tabs = await screen.findByRole('navigation', { name: 'Secciones de reportes' });
    fireEvent.click(within(tabs).getByRole('link', { name: 'Caja' }));
    expect(await screen.findByRole('heading', { name: 'Historial de caja' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reportes' })).toBeInTheDocument();
    expect(requested).toContain('admin-cash');

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Secciones de caja' })).getByRole('link', { name: 'Caja del turno' }));
    expect(await screen.findByRole('heading', { name: 'Caja del turno' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Caja cerrada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir caja' })).toBeInTheDocument();
  });

  test('denies CAJERO before any admin API or summary request', async () => {
    const requests: string[] = [];
    server.use(
      http.get('/api/v1/admin/categories', () => { requests.push('admin'); return HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } }); }),
      http.get('/api/v1/admin/dashboard/summary', () => { requests.push('dashboard'); return HttpResponse.json({ data: {} }); }),
      http.get('/api/v1/admin/dashboard/sales-series', () => { requests.push('series'); return HttpResponse.json({ data: {} }); }),
    );
    setup(cashier);
    expect(await screen.findByRole('heading', { name: 'Acceso no disponible' })).toBeInTheDocument();
    expect(requests).toEqual([]);
    expect(screen.queryByRole('link', { name: 'Categorías' })).not.toBeInTheDocument();
  });

  test('keeps existing list on a 409 and offers explicit refresh', async () => {
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.patch('/api/v1/admin/categories/1', () => HttpResponse.json({ status: 409, code: 'CONFLICT', title: 'Conflicto' }, { status: 409 })),
    );
    setup();
    fireEvent.click(within(await screen.findByRole('navigation', { name: 'Secciones de configuración' })).getByRole('link', { name: 'Categorías' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar Bebidas' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Nuevo' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/cambió o ya existe/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.getByText('Bebidas')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Actualizar lista' })).toBeEnabled();
  });

  test('PATCH changes only the edited name and DELETE resets to the first page', async () => {
    const patchBodies: unknown[] = [];
    const pages: Array<string | null> = [];
    server.use(
      http.get('/api/v1/admin/categories', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        pages.push(cursor);
        return HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: cursor === null ? 'opaque-2' : null } });
      }),
      http.patch('/api/v1/admin/categories/1', async ({ request }) => {
        patchBodies.push(await request.json());
        return HttpResponse.json({ data: { ...category, name: 'Otro nombre' } });
      }),
      http.delete('/api/v1/admin/categories/1', () => HttpResponse.json({ data: { ...category, deletedAt: '2026-01-02T12:00:00.000Z' } })),
    );
    setup();
    fireEvent.click(within(await screen.findByRole('navigation', { name: 'Secciones de configuración' })).getByRole('link', { name: 'Categorías' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Otro nombre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(patchBodies).toEqual([{ name: 'Otro nombre' }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(pages).toContain('opaque-2'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Dar de baja' }));
    await waitFor(() => expect(pages.at(-1)).toBeNull());
    expect(screen.getByText('Página 1')).toBeInTheDocument();
    confirm.mockRestore();
  });

  test('Ventas abre el historial administrativo dentro del shell', async () => {
    const salesQueries: URLSearchParams[] = [];
    setup(admin, '/terminal/reportes');
    server.use(
      http.get('/api/v1/sales', ({ request }) => {
        salesQueries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ data: [], page: { limit: 20, nextCursor: null } });
      }),
    );
    const tabs = await screen.findByRole('navigation', { name: 'Secciones de reportes' });
    fireEvent.click(within(tabs).getByRole('link', { name: 'Ventas' }));

    expect(
      await screen.findByRole('heading', { name: 'Ventas', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reportes' })).toBeInTheDocument();
    expect(within(tabs).getByRole('link', { name: 'Ventas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() => expect(salesQueries.length).toBeGreaterThan(0));
    const lastQuery = salesQueries.at(-1)!;
    expect(lastQuery.get('order')).toBe('desc');
    const to = lastQuery.get('to');
    const from = lastQuery.get('from');
    expect(to).not.toBeNull();
    expect(Number.isFinite(Date.parse(to!))).toBe(true);
    if (from !== null) expect(Date.parse(to!)).toBeGreaterThan(Date.parse(from));
  });

  test('unverifiable success is uncertain and blocks further writes until authoritative reload', async () => {
    let posts = 0;
    server.use(
      http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })),
      http.post('/api/v1/admin/categories', () => { posts += 1; return HttpResponse.json({ data: { ...category, id: '5', name: 'Comida', secret: true } }, { status: 201 }); }),
    );
    setup();
    fireEvent.click(within(await screen.findByRole('navigation', { name: 'Secciones de configuración' })).getByRole('link', { name: 'Categorías' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Añadir categoría' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Nombre' }), { target: { value: 'Comida' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/puede haberse aplicado/);
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(posts).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Consultar lista antes de continuar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled());
    expect(posts).toBe(1);
  });

  test('keeps one main landmark and marks the active sidebar section', async () => {
    setup(admin, '/terminal/reportes');
    const nav = await screen.findByRole('navigation', { name: 'Secciones de reportes' });
    expect(within(nav).getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(await screen.findByRole('heading', { name: 'Reportes' })).toHaveFocus();
  });

  test('removes the separate values link and redirects the legacy values route to merged groups', async () => {
    setup(admin, '/terminal/administracion/valores');
    server.use(
      http.get('/api/v1/admin/option-groups', () => HttpResponse.json({
        data: [{ id: '4', name: 'Tamaño', pricingScope: 'GLOBAL', deletedAt: null }],
        page: { limit: 20, nextCursor: null },
      })),
      http.get('/api/v1/admin/option-values', () => HttpResponse.json({
        data: [{ id: '5', optionGroupId: '4', name: 'Grande', globalSurchargeCents: '500', isAvailable: true, deletedAt: null }],
        page: { limit: 20, nextCursor: null },
      })),
    );
    expect(await screen.findByRole('heading', { name: 'Grupos de opciones' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Secciones de configuración' });
    expect(within(nav).queryByRole('link', { name: 'Valores de opciones' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Grupos de opciones' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /^Tamaño/ }));
    expect(await screen.findByText('Grande')).toBeVisible();
  });

  test('returns focus to the page title after sidebar navigation', async () => {
    server.use(http.get('/api/v1/admin/categories', () => HttpResponse.json({ data: [category], page: { limit: 20, nextCursor: null } })));
    setup();
    const nav = await screen.findByRole('navigation', { name: 'Secciones de configuración' });
    fireEvent.click(within(nav).getByRole('link', { name: 'Categorías' }));
    expect(await screen.findByText('Bebidas')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Configuración' })).toHaveFocus();
  });

  test('employee PATCH includes a reason but never a password or unchanged role', async () => {
    const employee = { id: '3', name: 'María', username: 'maria_3', role: 'CAJERO', isActive: true };
    const bodies: unknown[] = [];
    server.use(
      http.get('/api/v1/admin/employees', () => HttpResponse.json({ data: [employee], page: { limit: 20, nextCursor: null } })),
      http.patch('/api/v1/admin/employees/3', async ({ request }) => {
        bodies.push(await request.json()); return HttpResponse.json({ data: { ...employee, name: 'María nueva' } });
      }),
    );
    setup();
    fireEvent.click(within(await screen.findByRole('navigation', { name: 'Secciones de configuración' })).getByRole('link', { name: 'Personal' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'María nueva' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Motivo de modificación' }), { target: { value: 'Corrección de nombre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(bodies).toEqual([{ name: 'María nueva', reason: 'Corrección de nombre' }]));
  });
});
