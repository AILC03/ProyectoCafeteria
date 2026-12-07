import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext } from '@playwright/test';
import { salesSeriesForUrl } from '../src/test/seriesFixture';

// DA2-04: historial administrativo de Ventas con mocks. No acredita API real.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

const sale = {
  id: '9',
  saleNumber: 'V000009',
  orderId: '8',
  paymentId: '7',
  totalCents: '4500',
  soldAt: '2026-11-24T18:00:00.000Z',
  method: 'CASH',
};

const ticket = {
  saleId: '9',
  saleNumber: 'V000009',
  orderFolio: 'A000008',
  soldAt: '2026-11-24T18:00:00.000Z',
  currency: 'MXN',
  totalCents: '4500',
  cashReceivedCents: '5000',
  changeCents: '500',
  items: [
    {
      productName: 'Americano Clásico',
      quantity: 1,
      unitPriceCents: '4500',
      lineTotalCents: '4500',
    },
  ],
  registration: null,
};

type State = {
  salesQueries: URLSearchParams[];
  seriesQueries: URLSearchParams[];
  exports: URLSearchParams[];
  pdfExports: URLSearchParams[];
  writes: string[];
};

async function mock(context: BrowserContext, options: { empty?: boolean } = {}): Promise<State> {
  const state: State = {
    salesQueries: [],
    seriesQueries: [],
    exports: [],
    pdfExports: [],
    writes: [],
  };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-04' } });
    if (request.method() !== 'GET') {
      state.writes.push(`${request.method()} ${pathname}`);
      return json({ code: 'NOT_FOUND' }, 404);
    }
    if (pathname === '/api/v1/sales') {
      state.salesQueries.push(url.searchParams);
      const cursor = url.searchParams.get('cursor');
      return json({
        data: options.empty === true ? [] : [sale],
        page: { limit: Number(url.searchParams.get('limit') ?? '20'), nextCursor: cursor === null ? 'cursor-2' : null },
      });
    }
    if (pathname === '/api/v1/sales/9/ticket') return json({ data: ticket });
    if (pathname === '/api/v1/admin/dashboard/sales-series') {
      state.seriesQueries.push(url.searchParams);
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/sales-report.csv') {
      state.exports.push(url.searchParams);
      return route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        headers: { 'content-disposition': 'attachment; filename="reporte-ventas.csv"' },
        body: 'Venta,Orden,Fecha,Método,Importe,Ticket\nV000009,#8,2026-11-24 10:00,Efectivo,$45.00,1 × Americano\n',
      });
    }
    if (pathname === '/api/v1/admin/dashboard/sales-report.pdf') {
      state.pdfExports.push(url.searchParams);
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: { 'content-disposition': 'attachment; filename="reporte-ventas.pdf"' },
        body: '%PDF-1.4\n%%EOF\n',
      });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  });
  return state;
}

test.describe('DA2-04 Ventas administrativas', () => {
  test('historial más reciente primero, ticket autorizado y sin escrituras', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/ventas');

    await expect(page.getByRole('heading', { name: 'Ventas', level: 2 })).toBeVisible();
    const table = page.getByRole('table', { name: 'Ventas del periodo seleccionado' });
    await expect(table.getByText('V000009')).toBeVisible();
    expect(state.salesQueries[0]!.get('order')).toBe('desc');
    expect(state.salesQueries[0]!.get('from')).toMatch(/T08:00:00\.000Z$/);
    expect(state.salesQueries[0]!.get('to')).toMatch(/T08:00:00\.000Z$/);
    expect(Date.parse(state.salesQueries[0]!.get('from')!)).toBeLessThan(
      Date.parse(state.salesQueries[0]!.get('to')!),
    );

    const trigger = table.getByRole('button', { name: 'Ver ticket V000009' });
    await trigger.click();
    await expect(page.getByRole('heading', { name: 'Ticket reimpreso' })).toBeVisible();
    await expect(page.getByText(/no se realizó ningún cobro/)).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar ticket' }).click();
    await expect(page.getByRole('heading', { name: 'Ticket reimpreso' })).toHaveCount(0);
    await expect(trigger).toBeFocused();

    expect(state.writes).toEqual([]);
    const violations = (await new AxeBuilder({ page }).include('.admin-sales').analyze()).violations;
    expect(violations).toEqual([]);
  });

  test('paginación con cursor opaco y cambio de tamaño de página', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/ventas');
    await expect(page.getByRole('table')).toBeVisible();

    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page.getByText('Página 2')).toBeVisible();
    expect(state.salesQueries.at(-1)!.get('cursor')).toBe('cursor-2');

    await page.getByLabel('Por página').selectOption('50');
    await expect(page.getByText('Página 1')).toBeVisible();
    await expect
      .poll(() => state.salesQueries.at(-1)!.get('limit'))
      .toBe('50');
    expect(state.salesQueries.at(-1)!.has('cursor')).toBe(false);
  });

  test('la exportación usa el rango y método visibles', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/ventas');
    await expect(page.getByRole('table')).toBeVisible();

    await page.getByLabel('Método de pago').selectOption('CASH');
    await expect.poll(() => state.salesQueries.at(-1)!.get('method')).toBe('CASH');

    await page.getByRole('button', { name: 'Descargar ventas (CSV)' }).click();
    await expect.poll(() => state.exports.length).toBeGreaterThan(0);
    expect(state.exports[0]!.get('method')).toBe('CASH');
    expect(state.exports[0]!.get('from')).toBe(state.salesQueries.at(-1)!.get('from'));

    const pdfDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar ventas (PDF)' }).click();
    await pdfDownload;
    await expect.poll(() => state.pdfExports.length).toBeGreaterThan(0);
    expect(state.pdfExports[0]!.get('method')).toBe('CASH');
    expect(state.pdfExports[0]!.get('from')).toBe(state.salesQueries.at(-1)!.get('from'));
  });

  test('sin ventas muestra estado vacío y a 390 px no desborda', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await mock(context, { empty: true });
    await page.goto('/terminal/administracion/ventas');

    await expect(page.getByText('No hay ventas en el periodo seleccionado.')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    expect(state.writes).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('analítica comparte filtros, dibuja la serie y no consulta el historial', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion/ventas?vista=analitica');

    await expect(page.getByRole('heading', { name: 'Serie de ventas' })).toBeVisible();
    await expect(page.locator('.admin-chart-line-path')).toBeVisible();
    expect(state.seriesQueries[0]!.get('granularity')).toBe('hour');
    expect(state.salesQueries).toEqual([]);
    await page.locator('details.admin-chart-data').first().evaluate((element: HTMLDetailsElement) => {
      element.open = true;
    });
    await expect(
      page.getByRole('table', { name: /Serie de ventas del periodo — datos exactos/ }),
    ).toBeVisible();

    const queriesBeforeMetric = state.seriesQueries.length;
    await page.getByLabel('Métrica').selectOption('tickets');
    await page.waitForTimeout(200);
    expect(state.seriesQueries.length).toBe(queriesBeforeMetric);

    await page.getByRole('button', { name: 'Día', exact: true }).click();
    await expect.poll(() => state.seriesQueries.at(-1)!.get('granularity')).toBe('day');

    await page.getByLabel('Método de pago').selectOption('CASH');
    await expect.poll(() => state.seriesQueries.at(-1)!.get('method')).toBe('CASH');

    await page
      .getByRole('navigation', { name: 'Secciones de ventas' })
      .getByRole('link', { name: 'Historial' })
      .click();
    await expect(page.getByRole('table', { name: 'Ventas del periodo seleccionado' })).toBeVisible();
    expect(state.salesQueries.at(-1)!.get('method')).toBe('CASH');
    expect(state.writes).toEqual([]);

    const violations = (await new AxeBuilder({ page }).include('.admin-sales').analyze()).violations;
    expect(violations).toEqual([]);
  });

  test('la analítica cabe a 390 px sin desbordamiento', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    await page.goto('/terminal/administracion/ventas?vista=analitica');
    await expect(page.locator('.admin-chart-line-wrap')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
