import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';

for (const viewport of [{ width: 1024, height: 768 }, { width: 1280, height: 800 }]) {
  test(`RD-01 welcome ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, { viewport, actor: null });

    try {
      await session.page.goto(`${ORIGINS.unified}/terminal`);
      await expect(session.page.getByRole('heading', { name: 'Terminal', exact: true })).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const accessibility = await new AxeBuilder({ page: session.page })
        .include('#screen-welcome')
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      await session.page.screenshot({
        path: testInfo.outputPath(`rd01-welcome-${viewport.width}x${viewport.height}.png`),
      });
    } finally {
      await session.close();
    }
  });

  test(`RD-01 staff access ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, { viewport, actor: null });

    try {
      await session.page.goto(`${ORIGINS.unified}/terminal/acceso`);
      await expect(session.page.getByRole('heading', { name: 'Acceso a terminal' })).toBeVisible();
      await expect(session.page.getByLabel('Usuario')).toBeVisible();
      await expect(session.page.getByLabel('Contraseña')).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const accessibility = await new AxeBuilder({ page: session.page })
        .include('.terminal-staff-login')
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      await session.page.screenshot({
        path: testInfo.outputPath(`rd01-access-${viewport.width}x${viewport.height}.png`),
      });
    } finally {
      await session.close();
    }
  });
}
