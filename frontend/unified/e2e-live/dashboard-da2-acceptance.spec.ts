import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
  type Response,
} from '@playwright/test';

const BASE_URL = 'http://localhost:5173';
const liveReady =
  process.env.E2E_LIVE === '1' &&
  typeof process.env.E2E_LIVE_MANIFEST === 'string' &&
  process.env.E2E_LIVE_MANIFEST.length > 0;

test.skip(
  !liveReady,
  'Suite live omitida: define E2E_LIVE=1 y E2E_LIVE_MANIFEST. No cuenta como evidencia ejecutada.',
);

type Credentials = { username: string; password: string };
type Manifest = {
  dataset: string;
  main: { from: string; to: string; fromDate: string };
  users: { admin: Credentials; cashier: Credentials; prep: Credentials };
  expected: {
    summary: {
      totalCents: string;
      ticketCount: string;
      unitsSold: string;
      averageTicketCents: string;
      paymentMix: { cashCents: string; stripeCents: string };
    };
    salesSummary: { count: string; totalCents: string; cashCents: string; stripeCents: string };
    ranking: {
      matchedProductCount: string;
      items: Array<{
        productId: string;
        name: string;
        unitsSold: string;
        totalCents: string;
        position: string;
      }>;
    };
    categories: {
      denominator: { unitsSold: string; totalCents: string };
      items: Array<{
        categoryId: string;
        name: string;
        isActive: boolean;
        unitsSold: string;
        totalCents: string;
      }>;
    };
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function liveManifest(): Manifest {
  const file = process.env.E2E_LIVE_MANIFEST;
  if (file === undefined || file.length === 0) throw new Error('Falta E2E_LIVE_MANIFEST.');
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isRecord(parsed) || !isRecord(parsed.main) || !isRecord(parsed.users) || !isRecord(parsed.expected)) {
    throw new Error('El manifiesto DA2-14 no tiene la estructura esperada.');
  }
  return parsed as Manifest;
}

const manifest = liveReady ? liveManifest() : null;
function data(): Manifest {
  if (manifest === null) throw new Error('Manifiesto DA2-14 no disponible.');
  return manifest;
}

function mainQuery(extra: ReadonlyArray<readonly [string, string]> = []): string {
  const params = new URLSearchParams({ from: data().main.from, to: data().main.to });
  for (const [key, value] of extra) params.set(key, value);
  return params.toString();
}

async function loginStaff(page: Page, credentials: Credentials): Promise<void> {
  await page.goto(`${BASE_URL}/terminal/acceso`);
  await expect(page.getByRole('heading', { name: 'Acceso a terminal' })).toBeVisible();
  await page.getByLabel('Usuario').fill(credentials.username);
  await page.getByLabel('Contraseña').fill(credentials.password);
  await page.getByRole('button', { name: 'Iniciar sesión como personal' }).click();
  const outcome = await Promise.race([
    page.waitForURL((url) => !url.pathname.endsWith('/terminal/acceso'), { timeout: 15_000 }).then(() => 'ok' as const),
    page.getByRole('alert').waitFor({ state: 'visible' }).then(() => 'error' as const),
  ]).catch(() => 'error' as const);
  if (outcome === 'error' || page.url().endsWith('/terminal/acceso')) {
    await page.goto('about:blank').catch(() => undefined);
    throw new Error('Inicio de sesión de personal falló.');
  }
}

async function summaryData(response: Response) {
  const body = (await response.json()) as { data?: Record<string, unknown> };
  const summary = body.data;
  if (summary === undefined) throw new Error('Resumen sin datos.');
  return summary as {
    totalCents: string;
    ticketCount: string;
    unitsSold: string;
    averageTicketCents: string;
    paymentMix: { cashCents: string; stripeCents: string };
  };
}

async function openSeriesData(page: Page): Promise<void> {
  await page.locator('details.admin-chart-data').first().evaluate((element: HTMLDetailsElement) => {
    element.open = true;
  });
}

async function downloadFrom(page: Page, label: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: label, exact: true }).click();
  const download = await downloadPromise;
  const file = await download.path();
  if (file === null) throw new Error('La descarga no dejó archivo temporal.');
  return { download, file, raw: readFileSync(file) };
}

async function loginRequestContext(credentials: Credentials): Promise<APIRequestContext> {
  const context = await playwrightRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: { Origin: BASE_URL, Referer: `${BASE_URL}/` },
  });
  const csrf = await context.get('/api/v1/auth/csrf');
  const csrfBody = (await csrf.json()) as { data?: { csrfToken?: string } };
  const token = csrfBody.data?.csrfToken;
  if (typeof token !== 'string') throw new Error('CSRF no disponible.');
  const login = await context.post('/api/v1/auth/login/staff', {
    data: { username: credentials.username, password: credentials.password },
    headers: { 'x-csrf-token': token },
  });
  expect(login.status()).toBe(200);
  return context;
}

test.describe('DA2-14 — aceptación live DA-002', () => {
  test.setTimeout(120_000);

  test('Inicio concilia resumen, filtros de URL y aislamiento de caja', async ({ page }) => {
    const dataSet = data();
    await loginStaff(page, dataSet.users.admin);

    const cashBefore = await page.request.get('/api/v1/cash-sessions/current');
    const cashBeforeBody = (await cashBefore.json()) as { data?: { id?: string } };
    const cashId = cashBeforeBody.data?.id ?? null;

    const summaryPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/admin/dashboard/summary' &&
        response.request().method() === 'GET',
    );
    await page.goto(`/terminal/administracion?${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    const summary = await summaryData(await summaryPromise);
    expect(summary.totalCents).toBe(dataSet.expected.summary.totalCents);
    expect(summary.ticketCount).toBe(dataSet.expected.summary.ticketCount);
    expect(summary.unitsSold).toBe(dataSet.expected.summary.unitsSold);
    expect(summary.averageTicketCents).toBe(dataSet.expected.summary.averageTicketCents);
    expect(summary.paymentMix).toEqual(dataSet.expected.summary.paymentMix);

    await expect(page.getByText('Comportamiento de ventas').first()).toBeVisible();
    await expect(page.getByText('Métodos de pago').first()).toBeVisible();
    await expect(page.getByText('Productos más vendidos').first()).toBeVisible();
    await expect(page.getByText('Participación por categorías').first()).toBeVisible();

    const cashSummaryPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/admin/dashboard/summary' &&
        new URL(response.url()).searchParams.get('method') === 'CASH',
    );
    await page.getByLabel('Método de pago').selectOption('CASH');
    await cashSummaryPromise;
    await expect(page).toHaveURL(/method=CASH/);
    await expect(page).toHaveURL(/from=/);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Resumen del periodo' })).toBeVisible();
    await expect(page).toHaveURL(/method=CASH/);
    await expect(page.getByLabel('Método de pago')).toHaveValue('CASH');

    const cashAfter = await page.request.get('/api/v1/cash-sessions/current');
    const cashAfterBody = (await cashAfter.json()) as { data?: { id?: string } };
    expect(cashAfterBody.data?.id ?? null).toBe(cashId);
  });

  test('Ventas: analítica con selector, tabla plegada y ticket sin cobro', async ({ page }) => {
    const dataSet = data();
    await loginStaff(page, dataSet.users.admin);

    const seriesPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/admin/dashboard/sales-series' &&
        new URL(response.url()).searchParams.get('granularity') === 'hour',
    );
    await page.goto(`/terminal/administracion/ventas?vista=analitica&${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Serie de ventas' })).toBeVisible();
    const seriesResponse = await seriesPromise;
    expect(seriesResponse.status()).toBe(200);
    const seriesBody = (await seriesResponse.json()) as {
      data: { bucketCount: string; totals: { totalCents: string; ticketCount: string; unitsSold: string } };
    };
    expect(seriesBody.data.bucketCount).toBe('24');
    expect(seriesBody.data.totals.totalCents).toBe(dataSet.expected.summary.totalCents);
    expect(seriesBody.data.totals.ticketCount).toBe(dataSet.expected.summary.ticketCount);
    expect(seriesBody.data.totals.unitsSold).toBe(dataSet.expected.summary.unitsSold);

    await expect(page.getByLabel('Métrica')).toHaveValue('amount');
    await openSeriesData(page);
    const table = page.getByRole('table', { name: /Serie de ventas del periodo — datos exactos/ });
    await expect(table).toBeVisible();
    await expect(table.locator('tbody tr')).toHaveCount(24);

    let seriesCalls = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/v1/admin/dashboard/sales-series') seriesCalls += 1;
    });
    await page.getByLabel('Métrica').selectOption('tickets');
    await page.waitForTimeout(250);
    expect(seriesCalls).toBe(0);

    const dayPromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/v1/admin/dashboard/sales-series' &&
        new URL(response.url()).searchParams.get('granularity') === 'day',
    );
    await page.getByRole('button', { name: 'Día', exact: true }).click();
    await dayPromise;
    await openSeriesData(page);
    await expect(table.locator('tbody tr')).toHaveCount(1);

    const writes: string[] = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET') writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    const salesPromise = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/v1/sales',
    );
    await page.goto(`/terminal/administracion/ventas?${mainQuery()}`);
    await salesPromise;
    await expect(page.getByRole('table', { name: 'Ventas del periodo seleccionado' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Ventas del periodo seleccionado' }).locator('tbody tr')).toHaveCount(
      Number(dataSet.expected.salesSummary.count),
    );
    const ticketPromise = page.waitForResponse((response) =>
      /\/api\/v1\/sales\/[^/]+\/ticket$/.test(new URL(response.url()).pathname),
    );
    await page.getByRole('button', { name: 'Ver ticket V000001' }).click();
    await ticketPromise;
    await expect(page.getByRole('heading', { name: 'Ticket reimpreso' })).toBeVisible();
    expect(writes).toEqual([]);
    await page.getByRole('button', { name: 'Cerrar ticket' }).click();
  });

  test('Productos y Categorías concilian ranking, sin movimiento y participación', async ({ page }) => {
    const dataSet = data();
    await loginStaff(page, dataSet.users.admin);

    const rankingPromise = page
      .waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/v1/admin/dashboard/product-ranking',
      )
      .then(
        async (response) =>
          (await response.json()) as {
            data: { matchedProductCount: string; items: Array<Record<string, string>> };
          },
      );
    await page.goto(
      `/terminal/administracion/catalogo?vista=ranking&${mainQuery([
        ['metric', 'units'],
        ['direction', 'top'],
        ['top', '5'],
      ])}`,
    );
    const rankingBody = await rankingPromise;
    expect(rankingBody.data.matchedProductCount).toBe(dataSet.expected.ranking.matchedProductCount);
    expect(rankingBody.data.items.map((item) => item.productId)).toEqual(
      dataSet.expected.ranking.items.map((item) => item.productId),
    );
    expect(rankingBody.data.items.map((item) => item.totalCents)).toEqual(
      dataSet.expected.ranking.items.map((item) => item.totalCents),
    );
    await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();

    const noMovementPromise = page
      .waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/v1/admin/dashboard/no-movement-products',
      )
      .then(
        async (response) =>
          (await response.json()) as {
            data: { totalNoMovementProducts: string; items: unknown[] };
          },
      );
    await page.goto(`/terminal/administracion/catalogo?vista=sin-movimiento&${mainQuery()}`);
    const noMovementBody = await noMovementPromise;
    await expect(page.getByRole('heading', { name: 'Activos sin movimiento' })).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
    expect(Number(noMovementBody.data.totalNoMovementProducts)).toBeGreaterThanOrEqual(
      noMovementBody.data.items.length,
    );

    const categoriesPromise = page
      .waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/v1/admin/dashboard/category-participation',
      )
      .then(
        async (response) =>
          (await response.json()) as {
            data: {
              denominator: { unitsSold: string; totalCents: string };
              items: Array<{ categoryId: string; name: string; unitsSold: string; totalCents: string }>;
            };
          },
      );
    await page.goto(`/terminal/administracion/categorias?vista=participacion&${mainQuery([['metric', 'units']])}`);
    const categoriesBody = await categoriesPromise;
    expect(categoriesBody.data.denominator).toEqual(dataSet.expected.categories.denominator);
    const categoriesFromApi = [...categoriesBody.data.items]
      .map(({ categoryId, name, isActive, unitsSold, totalCents }) => ({
        categoryId,
        name,
        isActive,
        unitsSold,
        totalCents,
      }))
      .sort((a, b) => a.categoryId.localeCompare(b.categoryId));
    const categoriesFromManifest = [...dataSet.expected.categories.items].sort((a, b) =>
      a.categoryId.localeCompare(b.categoryId),
    );
    expect(categoriesFromApi).toEqual(categoriesFromManifest);
    await expect(page.getByRole('heading', { name: 'Participación por categorías' })).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('CSV: ventas multipágina y cuatro exportaciones analíticas', async ({ page }) => {
    const dataSet = data();
    await loginStaff(page, dataSet.users.admin);

    // Ventas: usa un rango amplio para superar la página visible de 10.
    const wideFrom = '2026-01-01T08:00:00.000Z';
    const wideTo = '2026-11-27T08:00:00.000Z';
    await page.goto(
      `/terminal/administracion/ventas?from=${encodeURIComponent(wideFrom)}&to=${encodeURIComponent(wideTo)}`,
    );
    await expect(page.getByRole('table', { name: 'Ventas del periodo seleccionado' })).toBeVisible();
    await page.getByLabel('Por página').selectOption('10');
    await expect(page.getByText('Página 1')).toBeVisible();
    const salesCsv = await downloadFrom(page, 'Descargar ventas (CSV)');
    expect(salesCsv.download.suggestedFilename()).toMatch(/\.csv$/i);
    const salesLines = salesCsv.raw.toString('utf8').split(/\r?\n/).filter(Boolean);
    expect(salesLines.length).toBeGreaterThan(11);

    await page.goto(`/terminal/administracion/ventas?vista=analitica&${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Serie de ventas' })).toBeVisible();
    const seriesCsv = await downloadFrom(page, 'Descargar reporte (CSV)');
    expect(seriesCsv.download.suggestedFilename()).toMatch(/\.csv$/i);

    await page.goto(`/terminal/administracion/catalogo?vista=ranking&${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Ranking de productos' })).toBeVisible();
    const rankingCsv = await downloadFrom(page, 'Descargar ranking (CSV)');
    expect(rankingCsv.download.suggestedFilename()).toMatch(/\.csv$/i);

    await page.goto(`/terminal/administracion/catalogo?vista=sin-movimiento&${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Activos sin movimiento' })).toBeVisible();
    const noMovementCsv = await downloadFrom(page, 'Descargar sin movimiento (CSV)');
    expect(noMovementCsv.download.suggestedFilename()).toMatch(/\.csv$/i);

    await page.goto(`/terminal/administracion/categorias?vista=participacion&${mainQuery()}`);
    await expect(page.getByRole('heading', { name: 'Participación por categorías' })).toBeVisible();
    const categoriesCsv = await downloadFrom(page, 'Descargar participación (CSV)');
    expect(categoriesCsv.download.suggestedFilename()).toMatch(/\.csv$/i);
  });

  test('permisos reales: administrador 200, cajero/preparación 403, anónimo 401', async () => {
    const dataSet = data();
    const admin = await loginRequestContext(dataSet.users.admin);
    const cashier = await loginRequestContext(dataSet.users.cashier);
    const prep = await loginRequestContext(dataSet.users.prep);
    const anonymous = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      const summaryPath = `/api/v1/admin/dashboard/summary?${mainQuery()}`;
      expect((await admin.get(summaryPath)).status()).toBe(200);
      expect((await cashier.get(summaryPath)).status()).toBe(403);
      expect((await prep.get(summaryPath)).status()).toBe(403);
      expect((await anonymous.get(summaryPath)).status()).toBe(401);
    } finally {
      await admin.dispose();
      await cashier.dispose();
      await prep.dispose();
      await anonymous.dispose();
    }
  });

  test('Electron: aislamiento y navegación administrativa contra el backend real', async () => {
    const dataSet = data();
    const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const env = { ...process.env, FRONTEND_ORIGIN: BASE_URL };
    delete env.ELECTRON_RUN_AS_NODE;
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'da214-electron-'));
    const app = await electron.launch({
      args: [`--user-data-dir=${userDataDir}`, appRoot],
      cwd: appRoot,
      env,
    });
    try {
      const page = await app.firstWindow();
      await page.waitForLoadState('load', { timeout: 60_000 });
      await expect.poll(() => page.url()).toBe(`${BASE_URL}/terminal`);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { cafeteriaDesktop?: { terminalOnly?: boolean } }).cafeteriaDesktop
                ?.terminalOnly,
          ),
        )
        .toBe(true);
      await loginStaff(page, dataSet.users.admin);
      await page.goto(`${BASE_URL}/terminal/administracion/ventas?vista=analitica`);
      await expect(page.getByRole('heading', { name: 'Ventas', level: 2 })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Serie de ventas' })).toBeVisible();
      const isolated = await page.evaluate(
        () => typeof (window as unknown as { require?: unknown }).require === 'undefined',
      );
      expect(isolated).toBe(true);
    } finally {
      await app.close();
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
