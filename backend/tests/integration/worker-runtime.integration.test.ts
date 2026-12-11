import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/config/database.js';
import { WorkerRepository } from '../../src/worker/worker.repository.js';
import { WorkerRuntime } from '../../src/worker/runtime.js';
import { WorkerService } from '../../src/worker/worker.service.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;

describe.skipIf(!target)('runtime del worker con PostgreSQL real', () => {
  let db: ReturnType<typeof createDatabase>;

  beforeAll(() => {
    db = createDatabase(target!);
  });

  afterAll(async () => {
    await db.$disconnect().catch(() => undefined);
  });

  it('conecta, ejecuta un tick sin trabajo y desconecta tras stop', async () => {
    const worker = new WorkerService(new WorkerRepository(db), {});
    let ticks = 0;
    const runtime = new WorkerRuntime({
      polling: { minMs: 1000, maxMs: 15000 },
      tick: async () => {
        ticks += 1;
        runtime.stop();
        return worker.tick();
      },
      connect: () => db.$connect(),
      disconnect: () => db.$disconnect(),
    });

    await runtime.start();

    expect(ticks).toBe(1);
  });
});
