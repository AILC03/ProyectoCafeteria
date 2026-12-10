import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

const DEFAULTS = {
  client: { brand: '#143D2E', accent: '#E4572E' },
  terminal: { brand: '#141815', accent: '#E4572E' },
};
const CLIENT_THEME = {
  client: { brand: '#1F4D3A', accent: '#E4572E' },
  terminal: DEFAULTS.terminal,
};
const TERMINAL_THEME = {
  client: DEFAULTS.client,
  terminal: { brand: '#263B4A', accent: '#B83A17' },
};

test('STORE-APPEARANCE admin editor', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 900 },
    actor: SYNTHETIC_ACTORS.ADMINISTRADOR,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/admin/store/appearance') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: { colors: DEFAULTS, defaults: DEFAULTS } }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });
  try {
    await session.page.goto(`${ORIGINS.unified}/terminal/administracion/apariencia`);
    await expect(session.page.getByRole('heading', { name: 'Apariencia' })).toBeVisible();
    await expect(session.page.getByRole('button', { name: 'Guardar apariencia' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);
    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.admin-appearance')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await session.page.screenshot({ path: testInfo.outputPath('appearance-admin.png') });

    await session.page.setViewportSize({ width: 390, height: 844 });
    await expect(session.page.getByRole('heading', { name: 'Apariencia', exact: true })).toBeVisible();
    expect(await session.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(0);
    await session.page.screenshot({ path: testInfo.outputPath('appearance-admin-mobile.png'), fullPage: true });
  } finally {
    await session.close();
  }
});

test('STORE-APPEARANCE client brand and terminal brand stay independent', async ({ browser }, testInfo) => {
  const client = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 900 },
    actor: SYNTHETIC_ACTORS.CLIENTE,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/theme') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: CLIENT_THEME }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });
  const terminal = await createIsolatedContext(browser, {
    viewport: { width: 1280, height: 900 },
    actor: SYNTHETIC_ACTORS.CAJERO,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method === 'GET' && pathname === '/api/v1/theme') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: TERMINAL_THEME }),
            });
            return true;
          }
          return false;
        },
      ],
    },
  });
  try {
    await client.page.goto(`${ORIGINS.unified}/cliente/menu`);
    await expect(client.page.locator('.client-site-header')).toBeVisible();
    await expect.poll(async () => client.page.locator('.client-site-header').evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    )).toBe('rgb(31, 77, 58)');
    await waitForVisualStability(client.page);
    await assertHealthyPage(client.page, client.monitor, client.apiMock);
    expect((await new AxeBuilder({ page: client.page }).include('.client-layout').analyze()).violations)
      .toEqual([]);
    await client.page.screenshot({ path: testInfo.outputPath('appearance-client.png') });
    await client.page.setViewportSize({ width: 390, height: 844 });
    expect(await client.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(0);
    await client.page.screenshot({ path: testInfo.outputPath('appearance-client-mobile.png'), fullPage: true });

    await terminal.page.goto(`${ORIGINS.unified}/terminal`);
    await expect(terminal.page.locator('.pos-top-nav')).toBeVisible();
    await expect.poll(async () => terminal.page.locator('.pos-top-nav').evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    )).toBe('rgb(38, 59, 74)');
    await waitForVisualStability(terminal.page);
    await assertHealthyPage(terminal.page, terminal.monitor, terminal.apiMock);
    expect((await new AxeBuilder({ page: terminal.page }).include('.pos-top-nav').analyze()).violations)
      .toEqual([]);
    await terminal.page.screenshot({ path: testInfo.outputPath('appearance-terminal.png') });
  } finally {
    await client.close();
    await terminal.close();
  }
});
