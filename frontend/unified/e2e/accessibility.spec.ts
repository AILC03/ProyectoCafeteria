import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';
import { noMovementForUrl } from '../src/test/noMovementFixture';
import { productRankingForUrl } from '../src/test/rankingFixture';
import { salesSeriesForUrl } from '../src/test/seriesFixture';

type MockActor = {
  id: string;
  name: string;
  role: string;
  accountType: string;
  mustChangePin: boolean;
};

const CAJERO: MockActor = { id: '2', name: 'Cajero Uno', role: 'CAJERO', accountType: 'STAFF', mustChangePin: false };
const ADMINISTRADOR: MockActor = { id: '3', name: 'Admin Tres', role: 'ADMINISTRADOR', accountType: 'STAFF', mustChangePin: false };

const category = { id: '1', name: 'Bebidas' };
const product = {
  id: '10',
  categoryId: '1',
  name: 'Latte',
  description: 'Espresso con leche vaporizada',
  basePriceCents: '6500',
  imageUrl: null,
  isAvailable: true,
};

const salesSummary = { count: '1', totalCents: '6500', cashCents: '6500', stripeCents: '0' };
const adminCustomer = { id: '10', name: 'Ana', customerNumber: 'C000010' };
const adminCustomerDetail = {
  ...adminCustomer,
  phone: '+526641234567',
  recoveryEmail: null,
  recoveryEmailVerifiedAt: null,
  recentSale: { id: '9', saleNumber: 'V000009', soldAt: '2026-11-27T18:00:00.000Z' },
};
const adminOrder = {
  id: '7',
  folio: 'A000007',
  source: 'CASHIER',
  status: 'PENDIENTE_PAGO',
  paymentMethod: 'CASH',
  totalCents: '6500',
  paymentExpiresAt: '2026-11-27T18:30:00.000Z',
  paidAt: null,
  readyAt: null,
  createdAt: '2026-11-27T18:00:00.000Z',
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
    totalCents: '6500',
    ticketCount: '1',
    averageTicketCents: '6500',
    unitsSold: '1',
    paymentMix: { cashCents: '6500', stripeCents: '0' },
    comparison: {
      totalCents: { previous: '0', change: '6500', changePercent: null },
      ticketCount: { previous: '0', change: '1', changePercent: null },
      averageTicketCents: { previous: '0', change: '6500', changePercent: null },
      unitsSold: { previous: '0', change: '1', changePercent: null },
    },
  };
}

/**
 * Mocks every API call the audited pages need. `actor === null` behaves like a
 * visitor without a session. No real backend, tokens or secrets are involved.
 */
async function mockApi(context: BrowserContext, actor: MockActor | null) {
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) => route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(data),
    });
    const unauthenticated = () => json({ code: 'UNAUTHENTICATED' }, 401);

    if (path === '/api/v1/auth/me' && request.method() === 'GET') {
      return actor === null ? unauthenticated() : json({ data: actor });
    }
    if (path === '/api/v1/auth/refresh' && request.method() === 'POST') {
      return actor === null ? unauthenticated() : json({ data: { user: actor, csrfToken: 'e2e-a11y-csrf' } });
    }
    if (path === '/api/v1/auth/csrf' && request.method() === 'GET') {
      return json({ data: { csrfToken: 'e2e-a11y-csrf' } });
    }

    if (path === '/api/v1/categories' && request.method() === 'GET') {
      return json({ data: [category], page: { limit: 100, nextCursor: null } });
    }
    if (path === '/api/v1/products' && request.method() === 'GET') {
      return json({ data: [product], page: { limit: 100, nextCursor: null } });
    }
    if (path === '/api/v1/admin/dashboard/summary' && request.method() === 'GET') {
      return json({ data: dashboardSummary(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/sales-series' && request.method() === 'GET') {
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/product-ranking' && request.method() === 'GET') {
      return json({ data: productRankingForUrl(request.url()) });
    }
    if (path === '/api/v1/admin/dashboard/no-movement-products' && request.method() === 'GET') {
      return json({ data: noMovementForUrl(request.url(), []) });
    }
    if (path === '/api/v1/admin/dashboard/category-participation' && request.method() === 'GET') {
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    if (path === '/api/v1/sales/summary' && request.method() === 'GET') {
      return json({ data: salesSummary });
    }
    if (path === '/api/v1/admin/orders' && request.method() === 'GET') {
      return json({ data: [adminOrder], page: { limit: 20, nextCursor: null } });
    }
    if (path === '/api/v1/cashier/customers/search' && request.method() === 'POST') {
      return json({ data: adminCustomer });
    }
    if (path === '/api/v1/admin/customers/10' && request.method() === 'GET') {
      return json({ data: adminCustomerDetail });
    }
    if (path === '/api/v1/cash-sessions/current' && request.method() === 'GET') {
      return json({ data: null });
    }
    if (path === '/api/v1/sales' && request.method() === 'GET') {
      return json({ data: [], page: { limit: 5, nextCursor: null } });
    }

    return json({ code: 'NOT_FOUND' }, 404);
  });
}

function formatViolations(violations: Awaited<ReturnType<AxeBuilder['analyze']>>['violations']): string {
  return violations
    .map((violation) => {
      const targets = violation.nodes.map((node) => node.target.join(' ')).join(' | ');
      return `- [${violation.impact ?? 'unknown'}] ${violation.id}: ${violation.help} (${targets})`;
    })
    .join('\n');
}

async function expectNoA11yViolations(page: Page, pageLabel: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    results.violations,
    `Violaciones de accesibilidad en ${pageLabel}:\n${formatViolations(results.violations)}`,
  ).toEqual([]);
  const contrastIncomplete = results.incomplete.filter((result) => result.id === 'color-contrast');
  expect(
    contrastIncomplete,
    `Contraste no verificable automáticamente en ${pageLabel}:\n${formatViolations(contrastIncomplete)}`,
  ).toEqual([]);
}

test.describe('Automated accessibility (axe-core, WCAG 2.1 A/AA)', () => {
  test('client menu has no WCAG A/AA violations for a visitor', async ({ page, context }) => {
    await mockApi(context, null);
    await page.goto('/cliente/iniciar-sesion');
    await page.getByLabel('Nombre para tu pedido (obligatorio)').fill('Invitado');
    await page.getByRole('button', { name: 'Continuar como invitado' }).click();
    await expect(page).toHaveURL(/\/cliente\/menu$/);
    await expect(page.getByRole('heading', { name: 'Menú' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Latte' })).toBeVisible();
    await expectNoA11yViolations(page, '/cliente/menu (visitante)');
  });

  test('terminal staff access form has no WCAG A/AA violations', async ({ page, context }) => {
    await mockApi(context, null);
    await page.goto('/terminal/acceso');
    await expect(page.getByRole('heading', { name: 'Acceso a terminal' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Iniciar sesión como personal' })).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/acceso (visitante)');
  });

  test('terminal access page with a CAJERO session has no WCAG A/AA violations', async ({ page, context }) => {
    await mockApi(context, CAJERO);
    await page.goto('/terminal/acceso');
    await expect(page.getByRole('heading', { name: 'Sesión de personal activa' })).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/acceso (CAJERO)');
  });

  test('POS has no WCAG A/AA violations with a CAJERO session', async ({ page, context }) => {
    await mockApi(context, CAJERO);
    await page.goto('/terminal/pos');
    await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Personalizar.*Latte.*\$65\.00/ })).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/pos (CAJERO)');
  });

  test('administration orders has no WCAG A/AA violations with an ADMINISTRADOR session', async ({ page, context }) => {
    await mockApi(context, ADMINISTRADOR);
    await page.goto('/terminal/administracion/pedidos');
    await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'A000007' })).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/administracion/pedidos (ADMINISTRADOR)');
  });

  test('administration customers has no WCAG A/AA violations with an ADMINISTRADOR session', async ({ page, context }) => {
    await mockApi(context, ADMINISTRADOR);
    await page.goto('/terminal/administracion/clientes');
    await page.getByLabel('Teléfono o número de cliente').fill('C000010');
    await page.getByRole('button', { name: 'Buscar cliente' }).click();
    await expect(page.getByRole('heading', { name: 'Cliente C000010' })).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/administracion/clientes (ADMINISTRADOR)');
  });

  test('administration dashboard has no WCAG A/AA violations with an ADMINISTRADOR session', async ({ page, context }) => {
    await mockApi(context, ADMINISTRADOR);
    await page.goto('/terminal/administracion');
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    await expect(page.getByText('Comportamiento de ventas').first()).toBeVisible();
    await expect(page.getByText('Métodos de pago').first()).toBeVisible();
    await expectNoA11yViolations(page, '/terminal/administracion (ADMINISTRADOR)');
  });
});
