import { describe, expect, it } from 'vitest';
import { parseEnvironment } from '../src/config/env.js';
import {
  nextWorkerDelay,
  WorkerLoop,
  workerPolling,
  type WorkerPolling,
} from '../src/worker/backoff.js';
import type { Work, WorkerRepository } from '../src/worker/worker.repository.js';
import { WorkerService } from '../src/worker/worker.service.js';

const polling: WorkerPolling = { minMs: 1000, maxMs: 15000 };
const noJitter = () => 0;

describe('backoff del worker', () => {
  it('crece 1/2/4/8/15 s y se mantiene en el máximo', () => {
    let delay = 0;
    const delays = Array.from({ length: 6 }, () => {
      delay = nextWorkerDelay(delay, polling, false, noJitter);
      return delay;
    });
    expect(delays).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
  });

  it('reinicia al mínimo cuando encuentra trabajo', () => {
    expect(nextWorkerDelay(15000, polling, true, noJitter)).toBe(1000);
  });

  it('el jitter nunca supera el máximo configurado', () => {
    for (let index = 0; index < 100; index += 1) {
      const delay = nextWorkerDelay(12000, polling, false, () => 0.999);
      expect(delay).toBeGreaterThanOrEqual(1000);
      expect(delay).toBeLessThanOrEqual(15000);
    }
  });

  it('el loop duerme con backoff y vuelve al mínimo tras trabajo', async () => {
    const sleeps: number[] = [];
    let ticks = 0;
    const loop = new WorkerLoop(
      async () => {
        ticks += 1;
        return ticks === 6;
      },
      polling,
      async (ms) => {
        sleeps.push(ms);
      },
      noJitter,
    );

    await loop.run(() => sleeps.length >= 6);

    expect(sleeps).toEqual([1000, 2000, 4000, 8000, 15000, 1000]);
  });

  it('con backlog mantiene el mínimo sin aplicar backoff', async () => {
    const sleeps: number[] = [];
    const loop = new WorkerLoop(
      async () => true,
      polling,
      async (ms) => {
        sleeps.push(ms);
      },
      noJitter,
    );

    await loop.run(() => sleeps.length >= 5);

    expect(sleeps).toEqual([1000, 1000, 1000, 1000, 1000]);
  });

  it('si la DB falla no hay busy loop y se aplica backoff', async () => {
    const sleeps: number[] = [];
    const errors: unknown[] = [];
    const loop = new WorkerLoop(
      async () => {
        throw new Error('database unavailable');
      },
      polling,
      async (ms) => {
        sleeps.push(ms);
      },
      noJitter,
      (error) => errors.push(error),
    );

    await loop.run(() => sleeps.length >= 4);

    expect(sleeps).toEqual([1000, 2000, 4000, 8000]);
    expect(errors).toHaveLength(4);
  });

  it('tick informa si encontró trabajo', async () => {
    const work: Work = {
      id: 1n,
      type: 'JOB',
      reference: 'ref',
      attempts: 1,
      leaseToken: 'lease',
    };
    let available = true;
    const repository = {
      maintenance: async () => undefined,
      claim: async () => (available ? work : undefined),
      finish: async () => undefined,
    } as unknown as WorkerRepository;
    const worker = new WorkerService(repository, {
      JOB: async () => undefined,
    });

    await expect(worker.tick()).resolves.toBe(true);
    available = false;
    await expect(worker.tick()).resolves.toBe(false);
  });

  it('usa 1 s y 15 s por defecto y rechaza configuración inválida', () => {
    const environment = parseEnvironment({ DATABASE_URL: 'postgresql://localhost/test' });
    expect(workerPolling(environment)).toEqual({ minMs: 1000, maxMs: 15000 });

    expect(
      workerPolling(
        parseEnvironment({
          DATABASE_URL: 'postgresql://localhost/test',
          WORKER_POLL_MIN_MS: '2000',
          WORKER_POLL_MAX_MS: '12000',
        }),
      ),
    ).toEqual({ minMs: 2000, maxMs: 12000 });

    for (const input of [
      { WORKER_POLL_MIN_MS: '999' },
      { WORKER_POLL_MAX_MS: '15001' },
      { WORKER_POLL_MIN_MS: '5000', WORKER_POLL_MAX_MS: '4000' },
    ]) {
      expect(() =>
        parseEnvironment({ DATABASE_URL: 'postgresql://localhost/test', ...input }),
      ).toThrow(/WORKER_POLL_/);
    }
  });
});
