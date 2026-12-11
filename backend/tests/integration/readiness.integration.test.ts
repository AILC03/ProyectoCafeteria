import { describe, expect, it } from 'vitest';
import { DatabaseReadinessProbe } from '../../src/config/readiness.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;

describe.skipIf(!target)('readiness con PostgreSQL aislado', () => {
  it('ejecuta SELECT 1 y libera el probe', async () => {
    const probe = new DatabaseReadinessProbe(target!, 2000);
    await expect(probe.check()).resolves.toBeUndefined();
    await probe.close();
  });
});
