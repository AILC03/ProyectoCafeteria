import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { assertHealthyPage, createIsolatedContext, ORIGINS, waitForVisualStability } from './capture.helpers.ts';

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`RD-06 client shell and auth ${viewport.width}x${viewport.height}`, async ({ browser }, testInfo) => {
    const session = await createIsolatedContext(browser, { viewport, actor: null });

    try {
      await session.page.goto(`${ORIGINS.unified}/cliente/iniciar-sesion`);
      await expect(session.page.getByRole('heading', { name: 'Iniciar sesión', exact: true })).toBeVisible();
      await expect(session.page.getByRole('heading', { name: 'Café de especialidad a tu alcance' })).toBeVisible();
      await expect(session.page.getByLabel('Teléfono o número de cliente')).toBeVisible();
      await waitForVisualStability(session.page);
      await assertHealthyPage(session.page, session.monitor, session.apiMock);

      const accessibility = await new AxeBuilder({ page: session.page })
        .include('.client-layout')
        .analyze();
      expect(accessibility.violations).toEqual([]);
      expect(await session.page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      await session.page.screenshot({
        path: testInfo.outputPath(`rd06-client-auth-${viewport.width}x${viewport.height}.png`),
      });
    } finally {
      await session.close();
    }
  });
}
