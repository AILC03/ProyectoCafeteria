import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';

test('RD-08 ticket registration form', async ({ browser }, testInfo) => {
  const session = await createIsolatedContext(browser, {
    viewport: { width: 390, height: 844 },
    actor: null,
    apiMocks: {
      extraHandlers: [
        async (route, pathname, method) => {
          if (method !== 'POST' || pathname !== '/api/v1/customer-registration/ticket/validate') return false;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ data: { valid: true } }),
          });
          return true;
        },
      ],
    },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/cliente/registro-ticket#token=${'b'.repeat(43)}`);
    await expect(session.page.getByRole('heading', { name: 'Registro con ticket' })).toBeVisible();
    await expect(session.page.getByLabel('Nombre')).toBeVisible();
    await expect(session.page.getByRole('button', { name: 'Registrar cuenta' })).toBeVisible();
    await waitForVisualStability(session.page);
    await assertHealthyPage(session.page, session.monitor, session.apiMock);

    const accessibility = await new AxeBuilder({ page: session.page })
      .include('.client-layout')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    expect(await session.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await session.page.screenshot({ path: testInfo.outputPath('rd08-client-registration-390x844.png') });
  } finally {
    await session.close();
  }
});
