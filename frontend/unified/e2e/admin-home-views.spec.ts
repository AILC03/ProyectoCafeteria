import { expect, test, type BrowserContext } from '@playwright/test';
import { salesSeriesForUrl } from '../src/test/seriesFixture';
import { productRankingForUrl } from '../src/test/rankingFixture';
import { categoryParticipationForUrl } from '../src/test/categoryFixture';

// DA2-10/11/12: vistas de Inicio con mocks.
const administrator = {
  id: '1',
  name: 'Ana',
  role: 'ADMINISTRADOR',
  accountType: 'STAFF',
  mustChangePin: false,
};

function summaryFor(url: string) {
  const q = new URL(url).searchParams;
  const from = q.get('from')!;
  const to = q.get('to')!;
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
    totalCents: '88500',
    ticketCount: '11',
    averageTicketCents: '8045',
    unitsSold: '19',
    paymentMix: { cashCents: '83000', stripeCents: '5500' },
    comparison: {
      totalCents: { previous: '60000', change: '28500', changePercent: '47.50' },
      ticketCount: { previous: '8', change: '3', changePercent: '37.50' },
      averageTicketCents: { previous: '7500', change: '545', changePercent: '7.27' },
      unitsSold: { previous: '12', change: '7', changePercent: '58.33' },
    },
  };
}

type State = { summary: number; series: URLSearchParams[]; ranking: URLSearchParams[]; categories: URLSearchParams[] };

async function mock(context: BrowserContext): Promise<State> {
  const state: State = { summary: 0, series: [], ranking: [], categories: [] };
  await context.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    if (pathname === '/api/v1/auth/me') return json({ data: administrator });
    if (pathname === '/api/v1/auth/csrf') return json({ data: { csrfToken: 'da2-10' } });
    if (pathname === '/api/v1/admin/dashboard/summary') {
      state.summary += 1;
      return json({ data: summaryFor(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/sales-series') {
      state.series.push(url.searchParams);
      return json({ data: salesSeriesForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/product-ranking') {
      state.ranking.push(url.searchParams);
      return json({ data: productRankingForUrl(request.url()) });
    }
    if (pathname === '/api/v1/admin/dashboard/category-participation') {
      state.categories.push(url.searchParams);
      return json({ data: categoryParticipationForUrl(request.url()) });
    }
    return json({ code: 'NOT_FOUND' });
  });
  return state;
}

test.describe('DA2-10/11/12 vistas de Inicio', () => {
  test('Ventas: una serie, actividad y comparación con etiquetas locales', async ({ page, context }) => {
    const state = await mock(context);
    page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
    await page.goto('/terminal/administracion?vista=ventas');
    await expect(page.getByText('Evolución de ventas').first()).toBeVisible();
    await expect(page.getByText('Actividad por intervalo').first()).toBeVisible();
    await expect(page.getByText('Comparación del periodo').first()).toBeVisible();
    expect(state.series.length).toBeGreaterThan(0);
    const seriesCalls = state.series.length;
    expect(state.summary).toBeGreaterThan(0);

    await page.getByLabel('Métrica').selectOption('tickets');
    await expect(page.getByText('Evolución de ventas').first()).toBeVisible();
    expect(state.series).toHaveLength(seriesCalls);
    await expect(page.getByRole('link', { name: 'Resumen' })).toBeVisible();
  });

  test('Productos: dos rankings distintos y sin participación', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion?vista=productos');
    await expect(page.getByText('Más vendidos').first()).toBeVisible();
    await expect(page.getByText('Menos vendidos con movimiento').first()).toBeVisible();
    expect(state.ranking.length).toBeGreaterThanOrEqual(2);
    expect(state.ranking[0]!.get('direction')).not.toBe(state.ranking[1]!.get('direction'));
    expect(state.categories).toEqual([]);

    await page.getByLabel('Cantidad').selectOption('10');
    await expect.poll(() => state.ranking.at(-1)!.get('top')).toBe('10');
  });

  test('Categorías: una consulta para dona y barras', async ({ page, context }) => {
    const state = await mock(context);
    await page.goto('/terminal/administracion?vista=categorias');
    await expect(page.getByText('Distribución por categoría').first()).toBeVisible();
    await expect(page.getByText('Comparación de categorías').first()).toBeVisible();
    expect(state.categories.length).toBeGreaterThan(0);
  });

  test('los filtros viven en la URL y sobreviven recarga y Atrás/Adelante', async ({ page, context }) => {
    await mock(context);
    await page.goto('/terminal/administracion');
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();

    await page.getByLabel('Método de pago').selectOption('CASH');
    await expect(page).toHaveURL(/method=CASH/);
    await expect(page).toHaveURL(/from=/);
    await expect(page).toHaveURL(/to=/);

    await page.reload();
    await expect(page.getByLabel('Método de pago')).toHaveValue('CASH');

    await page
      .getByRole('navigation', { name: 'Secciones de Inicio' })
      .getByRole('link', { name: 'Ventas' })
      .click();
    await expect(page).toHaveURL(/vista=ventas/);
    await expect(page).toHaveURL(/method=CASH/);

    await page.goBack();
    await expect(page.getByLabel('Método de pago')).toHaveValue('CASH');
  });

  test('el enlace de detalle lleva métrica y periodo al módulo', async ({ page, context }) => {
    await mock(context);
    await page.goto('/terminal/administracion?vista=ventas');
    await page.getByLabel('Métrica').selectOption('tickets');

    const link = page.getByRole('link', { name: 'Ver analítica completa de ventas' });
    await expect(link).toHaveAttribute('href', /metric=tickets/);
    await expect(link).toHaveAttribute('href', /from=/);
    await link.click();

    await expect(page).toHaveURL(/\/terminal\/administracion\/ventas\?/);
    await expect(page).toHaveURL(/vista=analitica/);
    await expect(page.getByLabel('Métrica')).toHaveValue('tickets');
  });

  test('las vistas caben a 390 px sin desbordar', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mock(context);
    for (const vista of ['ventas', 'productos', 'categorias']) {
      await page.goto(`/terminal/administracion?vista=${vista}`);
      await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
