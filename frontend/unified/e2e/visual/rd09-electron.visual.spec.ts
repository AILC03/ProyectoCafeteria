import { expect, test } from '@playwright/test';
import { launchIsolatedElectron, ORIGINS, waitForVisualStability } from './capture.helpers.ts';
import { SYNTHETIC_ACTORS } from './fixtures.ts';

test('RD-09 Electron terminal shell', async ({ browser }, testInfo) => {
  void browser;
  const session = await launchIsolatedElectron({
    actor: SYNTHETIC_ACTORS.CAJERO,
    viewport: { width: 1280, height: 800 },
  });

  try {
    await session.page.goto(`${ORIGINS.unified}/terminal`);
    await expect(session.page.getByRole('heading', { name: 'Terminal', exact: true })).toBeVisible();
    await waitForVisualStability(session.page);
    expect(await session.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);

    await session.page.screenshot({ path: testInfo.outputPath('rd09-electron-1280x800.png') });
  } finally {
    await session.close();
  }
});
