import { describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/config/database.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;

describe.skipIf(!target)('pool PostgreSQL aislado', () => {
  it('ejecuta cinco consultas concurrentes con max=5 y registra el tiempo', async () => {
    const database = createDatabase(target!, 5);
    const heapBefore = process.memoryUsage().heapUsed;
    const started = Date.now();
    try {
      await Promise.all(
        Array.from({ length: 5 }, () => database.$queryRawUnsafe('SELECT 1 FROM pg_sleep(0.2)')),
      );
    } finally {
      await database.$disconnect();
    }
    const elapsedMs = Date.now() - started;
    const heapAfter = process.memoryUsage().heapUsed;
    console.info(
      `pool_concurrent_queries=5 elapsed_ms=${elapsedMs} heap_delta_bytes=${heapAfter - heapBefore}`,
    );
    expect(elapsedMs).toBeLessThan(5000);
  }, 10_000);
});
