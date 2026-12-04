import { expect, test, type BrowserContext } from '@playwright/test';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';
import { noMovementForUrl } from '../src/test/noMovementFixture';
import { productRankingForUrl } from '../src/test/rankingFixture';
import { salesSeriesForUrl } from '../src/test/seriesFixture';

const administrator = { id: '1', name: 'Ana', role: 'ADMINISTRADOR', accountType: 'STAFF', mustChangePin: false };
const cashier = { id: '2', name: 'Caja', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };
const preparacion = { id: '3', name: 'Cocina', role: 'PREPARACION', accountType: 'STAFF', mustChangePin: false };
const category = { id: '1', name: 'Bebidas', isActive: true, deletedAt: null, createdAt: '2026-01-01T12:00:00.000Z' };
const product = {
  id: '2', categoryId: '1', name: 'Café', description: null, basePriceCents: '4500', imageUrl: null,
  imagePublicId: null, imageVersion: null, isAvailable: true, deletedAt: null,
  createdAt: '2026-01-01T12:00:00.000Z', updatedAt: '2026-01-01T12:00:00.000Z',
};
const employee = { id: '3', name: 'María', username: 'maria_3', role: 'CAJERO', isActive: true };
const group = { id: '4', name: 'Tamaño', pricingScope: 'GLOBAL', deletedAt: null };
const value = { id: '5', optionGroupId: '4', name: 'Grande', globalSurchargeCents: '500', isAvailable: true, deletedAt: null };
const config = { groups: [{ groupId: '4', minSelections: 0, maxSelections: 1, values: [{ valueId: '5' }] }] };
const adminOrder = {
  id: '7',
  folio: 'A000007',
  source: 'CASHIER',
  status: 'PENDIENTE_PAGO',
  paymentMethod: 'CASH',
  totalCents: '4500',
  paymentExpiresAt: '2026-11-24T18:30:00.000Z',
  paidAt: null,
  readyAt: null,
  createdAt: '2026-11-24T18:00:00.000Z',
};
const adminOrderDetail = {
  ...adminOrder,
  customerId: null,
  guestName: 'Ana',
  readyByEmployeeId: null,
  items: [{ id: '1', productId: '2', productName: 'Café', basePriceCents: '4500', unitPriceCents: '4500', quantity: 1, lineTotalCents: '4500', options: [] }],
};
const adminCustomer = { id: '10', name: 'Ana', customerNumber: 'C000010' };
const adminCustomerDetail = {
  ...adminCustomer,
  phone: '+526641234567',
  recentSale: { id: '9', saleNumber: 'V000009', soldAt: '2026-11-24T18:00:00.000Z' },
};
const sale = {
  id: '9',
  saleNumber: 'V000009',
  orderId: '8',
  paymentId: '7',
  totalCents: '4500',
  soldAt: '2026-11-24T18:00:00.000Z',
  method: 'STRIPE',
};
const ticket = {
  saleId: '9',
  saleNumber: 'V000009',
  orderFolio: 'A000009',
  soldAt: '2026-11-24T18:00:00.000Z',
  currency: 'MXN',
  totalCents: '4500',
  cashReceivedCents: null,
  changeCents: null,
  items: [
    { productName: 'Café', quantity: 1, unitPriceCents: '4500', lineTotalCents: '4500' },
  ],
  registration: null,
};

function dashboardSummary(url: string) {
  const query = new URL(url).searchParams;
  const from = query.get('from')!;
  const to = query.get('to')!;
  const duration = Date.parse(to) - Date.parse(from);
  return {
    generatedAt: '2026-11-24T18:30:00.000Z',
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

async function mock(context: BrowserContext, actor = administrator) {
  const requests: Array<{ method: string; path: string; body: unknown; csrf: string | null }> = [];
  let createdOptionGroup = false;
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/api/v1/auth/me') return json({ data: actor });
    if (path === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'e2e-admin-csrf' } });
    if (request.method() !== 'GET') {
      const body: unknown = request.postData() ? request.postDataJSON() : null;
      requests.push({ method: request.method(), path, body, csrf: request.headers()['x-csrf-token'] ?? null });
      if (path === '/api/v1/admin/categories') return json({ data: { ...category, id: '8', name: 'Comida' } }, 201);
      if (path === '/api/v1/admin/employees') return json({ data: employee }, 201);
      if (path === '/api/v1/admin/option-groups') { createdOptionGroup = true; return json({ data: group }, 201); }
      if (path === '/api/v1/admin/option-groups/4/values') return json({ data: value }, 201);
      if (path === '/api/v1/cashier/customers/search') return json({ data: adminCustomer });
      if (path === '/api/v1/admin/customers/10/pin-reset') return route.fulfill({ status: 204 });
      if (path.endsWith('/configuration')) return json({ data: config });
      return json({}, 404);
    }
    if (path === '/api/v1/admin/dashboard/summary') {
      return json({ data: dashboardSummary(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/sales-series') {
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/product-ranking') {
      return json({ data: productRankingForUrl(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/no-movement-products') {
      return json({ data: noMovementForUrl(request.url(), []) });
    }
    if (path === '/api/v1/admin/dashboard/category-participation') {
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    if (path === '/api/v1/admin/orders') return json({ data: [adminOrder], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/customers/10') return json({ data: adminCustomerDetail });
    if (path === '/api/v1/orders/7') return json({ data: adminOrderDetail });
    if (path === '/api/v1/cash-sessions/current') return json({ data: null });
    if (path === '/api/v1/sales') return json({ data: [sale], page: { limit: 5, nextCursor: null } });
    if (path === '/api/v1/sales/9/ticket') return json({ data: ticket });
    if (path === '/api/v1/sales/summary') return json({ data: { count: '1', totalCents: '4500', cashCents: '4500', stripeCents: '0' } });
    if (path === '/api/v1/admin/categories') return json({ data: [category], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/products') return json({ data: [product], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/employees') return json({ data: [employee], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/option-groups') return json({ data: createdOptionGroup ? [group] : [], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/option-values') return json({ data: createdOptionGroup ? [value] : [], page: { limit: 20, nextCursor: null } });
    if (path === '/api/v1/admin/products/2/configuration') return json({ data: config });
    return json({ status: 404, title: 'No encontrado' }, 404);
  });
  return requests;
}

test.describe('TASK-19 administrative workspace', () => {
  test('administrator reads dashboard and creates a category with CSRF, keyboard and no storage', async ({ page, context }) => {
    const writes = await mock(context);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/terminal/administracion');
    await expect(page.getByRole('heading', { name: 'Administración' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    const categories = page
      .getByRole('navigation', { name: 'Secciones administrativas' })
      .getByRole('link', { name: 'Categorías' });
    await categories.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Bebidas')).toBeVisible();
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Comida');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'guardado' })).toBeVisible();
    expect(writes).toEqual([{ method: 'POST', path: '/api/v1/admin/categories', body: { name: 'Comida', isActive: true }, csrf: 'e2e-admin-csrf' }]);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test('opens a protected ticket from latest sales without charging', async ({ page, context }) => {
    await mock(context);
    await page.goto('/terminal/administracion/ventas');
    await page.getByRole('button', { name: 'Ver ticket V000009' }).click();
    await expect(page.getByRole('heading', { name: 'Ticket reimpreso' })).toBeVisible();
    await expect(page.getByText('Ticket V000009')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar ticket' }).click();
    await expect(page.getByRole('heading', { name: 'Ticket reimpreso' })).toBeHidden();
  });

  test('configuration only uses API groups and rejects invalid edits before mutation', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion');
    await page
      .getByRole('navigation', { name: 'Secciones administrativas' })
      .getByRole('link', { name: 'Productos' })
      .click();
    await page.getByRole('button', { name: 'Opciones de Café' }).click();
    const dialog = page.getByRole('dialog', { name: 'Opciones de Café' });
    await expect(dialog.getByRole('button', { name: 'Grupo ya asociado' })).toBeDisabled();
    await dialog.getByLabel('Mínimo de selecciones').fill('2');
    await expect(dialog.getByRole('button', { name: 'Guardar configuración' })).toBeDisabled();
    expect(writes).toEqual([]);
  });

  test('creates staff only in a contract role and never writes credentials to storage', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion/personal');
    await expect(page.getByRole('heading', { name: 'Personal', exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: 'Nombre' }).fill('María');
    await page.getByRole('textbox', { name: 'Usuario' }).fill('maria_3');
    await page.getByLabel('Contraseña nueva').fill('secret123');
    await page.getByRole('combobox', { name: 'Rol' }).selectOption('CAJERO');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'guardado' })).toBeVisible();
    expect(writes).toEqual([{ method: 'POST', path: '/api/v1/admin/employees',
      body: { name: 'María', username: 'maria_3', password: 'secret123', role: 'CAJERO' }, csrf: 'e2e-admin-csrf' }]);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });

  test('creates an option group and a value under that group with exact CSRF-protected requests', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion/grupos');
    await page.getByRole('button', { name: 'Añadir grupo' }).click();
    const groupDialog = page.getByRole('dialog', { name: 'Añadir grupo de opciones' });
    await groupDialog.getByLabel('Nombre del grupo').fill('Tamaño');
    await groupDialog.getByLabel('Tipo de recargo').selectOption('GLOBAL');
    await groupDialog.getByRole('button', { name: 'Crear grupo' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Grupo Tamaño creado en el servidor.' })).toBeVisible();
    await page.getByRole('button', { name: /^Tamaño/ }).click();
    await page.getByRole('button', { name: 'Añadir valor' }).click();
    const valueDialog = page.getByRole('dialog', { name: 'Añadir valor a Tamaño' });
    await valueDialog.getByLabel('Nombre del valor').fill('Grande');
    await valueDialog.getByLabel(/^Recargo global en pesos/).fill('5.00');
    await valueDialog.getByRole('button', { name: 'Crear valor' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Valor Grande añadido al grupo Tamaño y a los productos que lo usan.' })).toBeVisible();
    expect(writes).toEqual([
      { method: 'POST', path: '/api/v1/admin/option-groups', body: { name: 'Tamaño', pricingScope: 'GLOBAL' }, csrf: 'e2e-admin-csrf' },
      { method: 'POST', path: '/api/v1/admin/option-groups/4/values', body: { name: 'Grande', globalSurchargeCents: '500', isAvailable: true }, csrf: 'e2e-admin-csrf' },
    ]);
  });

  test('replaces a product configuration only with a verified response', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion/catalogo');
    await page.getByRole('button', { name: 'Opciones de Café' }).click();
    await expect(page.getByRole('dialog', { name: 'Opciones de Café' })).toBeVisible();
    await page.getByRole('button', { name: 'Guardar configuración' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Configuración guardada' })).toBeVisible();
    expect(writes).toEqual([{ method: 'PUT', path: '/api/v1/admin/products/2/configuration', body: config, csrf: 'e2e-admin-csrf' }]);
  });

  test('lists administrative orders and opens an authorized detail without writing', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion/pedidos');
    await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'A000007' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Pendiente de pago' })).toBeVisible();
    await expect(page.getByRole('button', { name: /cobrar|cancelar/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Detalle' }).click();
    const detail = page.getByRole('region', { name: 'Pedido A000007' });
    await expect(detail.getByText('Invitado: Ana')).toBeVisible();
    await expect(detail.getByText('1 × Café')).toBeVisible();
    expect(writes).toEqual([]);
  });

  test('finds a customer and resets the NIP with the verified recent sale', async ({ page, context }) => {
    const writes = await mock(context);
    await page.goto('/terminal/administracion/clientes');
    await page.getByLabel('Teléfono o número de cliente').fill('C000010');
    await page.getByRole('button', { name: 'Buscar cliente' }).click();
    await expect(page.getByRole('heading', { name: 'Cliente C000010' })).toBeVisible();
    await expect(page.getByText('+526641234567')).toBeVisible();
    await page.getByLabel('NIP temporal', { exact: true }).fill('0073');
    await page.getByLabel('Confirmar NIP temporal').fill('0073');
    await page.getByLabel('Verificación presencial').fill('Identidad y compra contrastadas');
    await page.getByLabel('Motivo del reset').fill('Olvido de NIP');
    await page.getByRole('button', { name: 'Restablecer NIP' }).click();
    await expect(page.getByText('NIP restablecido. El cliente deberá cambiarlo al iniciar sesión.')).toBeVisible();
    await expect(page.getByLabel('NIP temporal', { exact: true })).toHaveValue('');
    const reset = writes.find((entry) => entry.path.endsWith('/admin/customers/10/pin-reset'));
    expect(reset?.body).toEqual({
      temporaryPin: '0073',
      reason: 'Olvido de NIP',
      verificationSummary: 'Identidad y compra contrastadas',
      recentSaleId: '9',
    });
    expect(reset?.csrf).toBe('e2e-admin-csrf');
  });

  test('CAJERO and PREPARACION cannot call administrative routes', async ({ browser }) => {
    for (const actor of [cashier, preparacion]) {
      const context = await browser.newContext();
      const requests = await mock(context, actor);
      const page = await context.newPage();
      await page.goto('/terminal/administracion');
      await expect(page.getByRole('heading', { name: 'Acceso no disponible' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Administración' })).toHaveCount(0);
      expect(requests).toEqual([]);
      await context.close();
    }
  });
});
