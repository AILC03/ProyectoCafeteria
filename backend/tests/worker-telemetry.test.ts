import { describe, expect, it, vi } from 'vitest';
import { WorkerTelemetry } from '../src/worker/telemetry.js';
import type { WorkerRepository } from '../src/worker/worker.repository.js';
import { WorkerService } from '../src/worker/worker.service.js';

function capture() {
  const lines: string[] = [];
  let monotonic = 0;
  return {
    lines,
    advance(ms: number) {
      monotonic += ms;
    },
    telemetry: new WorkerTelemetry(
      (line) => lines.push(line),
      5 * 60000,
      () => monotonic,
    ),
  };
}

describe('heartbeat y logs del worker', () => {
  it('emite eventos JSON saneados de inicio, parada y error', () => {
    const { lines, telemetry } = capture();
    const now = new Date('2026-01-01T00:00:00.000Z');

    telemetry.started(now);
    telemetry.error(now);
    telemetry.stopped(now);

    expect(lines.map((line) => JSON.parse(line).event)).toEqual([
      'worker_started',
      'worker_error',
      'worker_stopped',
    ]);
    expect(lines.every((line) => JSON.parse(line).at === now.toISOString())).toBe(true);
  });

  it('emite heartbeat cada 5 minutos con agregados de backlog', async () => {
    const { lines, telemetry, advance } = capture();
    const load = vi.fn().mockResolvedValue({
      pending: 3,
      failed: 1,
      oldestDue: '2025-12-31T23:00:00.000Z',
    });
    let time = new Date('2026-01-01T00:00:00.000Z').getTime();

    await telemetry.heartbeat(new Date(time), load);
    expect(load).toHaveBeenCalledTimes(1);
    time += 4 * 60000;
    advance(4 * 60000);
    await telemetry.heartbeat(new Date(time), load);
    expect(load).toHaveBeenCalledTimes(1);
    time += 60000;
    advance(60000);
    await telemetry.heartbeat(new Date(time), load);
    expect(load).toHaveBeenCalledTimes(2);

    const heartbeat = JSON.parse(lines[0]!);
    expect(heartbeat).toMatchObject({
      event: 'worker_heartbeat',
      pending: 3,
      failed: 1,
      oldestDue: '2025-12-31T23:00:00.000Z',
    });
  });

  it('si el backlog falla emite error saneado y reintenta en el siguiente intervalo', async () => {
    const { lines, telemetry, advance } = capture();
    const load = vi.fn().mockRejectedValueOnce(new Error('sensitive-db-error')).mockResolvedValue({
      pending: 0,
      failed: 0,
      oldestDue: null,
    });
    const now = new Date('2026-01-01T00:00:00.000Z');

    await telemetry.heartbeat(now, load);
    expect(JSON.parse(lines[0]!).event).toBe('worker_error');
    expect(lines[0]).not.toContain('sensitive-db-error');

    advance(5 * 60000);
    await telemetry.heartbeat(new Date(now.getTime() + 5 * 60000), load);
    expect(JSON.parse(lines[1]!).event).toBe('worker_heartbeat');
  });

  it('el worker no loguea references, destinatarios ni tokens del trabajo', async () => {
    const { lines, telemetry } = capture();
    const secretReference = 'customer:123:secret-token-fixture';
    const repository = {
      maintenance: vi.fn().mockResolvedValue(undefined),
      claim: vi
        .fn()
        .mockResolvedValueOnce({
          id: 1n,
          type: 'TEST',
          reference: secretReference,
          attempts: 1,
          leaseToken: 'lease-secret',
        })
        .mockResolvedValue(undefined),
      finish: vi.fn().mockResolvedValue(undefined),
      backlog: vi.fn().mockResolvedValue({
        pending: 0,
        failed: 0,
        oldestDue: null,
      }),
    } as unknown as WorkerRepository;
    const worker = new WorkerService(
      repository,
      { TEST: async () => undefined },
      undefined,
      () => new Date('2026-01-01T00:00:00.000Z'),
      undefined,
      telemetry,
    );

    await worker.tick();

    const output = lines.join('\n');
    expect(output).toContain('worker_heartbeat');
    expect(output).not.toContain(secretReference);
    expect(output).not.toContain('lease-secret');
    expect(output).not.toContain('recipient@example.test');
  });
});
