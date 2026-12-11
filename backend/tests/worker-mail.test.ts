import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { PayloadCipher } from '../src/worker/payload-cipher.js';
import type { Work, WorkerRepository } from '../src/worker/worker.repository.js';
import { WorkerService } from '../src/worker/worker.service.js';

const now = new Date('2026-01-01T00:00:00.000Z');
const reference = 'customer:1:verification';
const cipher = new PayloadCipher(randomBytes(32).toString('hex'));

function outboxWork(overrides: Partial<Work> = {}): Work {
  return {
    id: 42n,
    type: 'EMAIL',
    reference,
    attempts: 1,
    leaseToken: 'lease-fixture',
    encryptedPayload: cipher.seal(
      {
        to: 'qa@example.test',
        subject: 'Verifica tu correo',
        text: 'https://demo.test/cliente/verificar-correo#token=secret-fixture',
      },
      reference,
    ),
    keyVersion: cipher.version,
    expiresAt: new Date(now.getTime() + 60000),
    ...overrides,
  };
}

function setup(work: Work | undefined) {
  const finish = vi.fn().mockResolvedValue(undefined);
  const claim = vi.fn(async (outbox: boolean) => (outbox ? work : undefined));
  const repository = {
    maintenance: vi.fn().mockResolvedValue(undefined),
    claim,
    finish,
    backlog: vi.fn().mockResolvedValue({ pending: 0, failed: 0, oldestDue: null }),
  } as unknown as WorkerRepository;
  const send = vi.fn().mockResolvedValue(undefined);
  return { repository, finish, send, claim };
}

function worker(repository: WorkerRepository, send: (message: unknown) => Promise<void>) {
  return new WorkerService(repository, {}, { cipher, transport: { send } as never }, () => now);
}

describe('transporte durable de correo del worker', () => {
  it('envía el outbox cifrado y marca éxito sin persistir el payload', async () => {
    const { repository, finish, send } = setup(outboxWork());
    await worker(repository, send).tick();

    expect(send).toHaveBeenCalledTimes(1);
    expect(finish).toHaveBeenCalledWith(expect.objectContaining({ id: 42n }), true, true, now);
    const persisted = JSON.stringify(finish.mock.calls, (_key, value) =>
      typeof value === 'bigint' ? String(value) : value,
    );
    expect(persisted).not.toContain('secret-fixture');
  });

  it.each([
    ['timeout', new Error('timeout')],
    ['429', new Error('BREVO_SEND_FAILED_429')],
    ['proveedor', new Error('BREVO_SEND_FAILED_500')],
  ])('un fallo %s no marca éxito ni pierde el job', async (_label, error) => {
    const { repository, finish, send } = setup(outboxWork());
    send.mockRejectedValueOnce(error);

    await expect(worker(repository, send).tick()).resolves.toBe(true);

    expect(finish).toHaveBeenCalledWith(expect.objectContaining({ id: 42n }), true, false, now);
  });

  it('un payload vencido o corrupto termina sin llamar al proveedor', async () => {
    const expired = setup(outboxWork({ expiresAt: new Date(now.getTime() - 1) }));
    await worker(expired.repository, expired.send).tick();
    expect(expired.send).not.toHaveBeenCalled();
    expect(expired.finish).toHaveBeenCalledWith(expect.anything(), true, true, now);

    const corrupt = setup(outboxWork({ encryptedPayload: 'corrupt' }));
    await worker(corrupt.repository, corrupt.send).tick();
    expect(corrupt.send).not.toHaveBeenCalled();
    expect(corrupt.finish).toHaveBeenCalledWith(expect.anything(), true, false, now);
  });

  it('sin transporte configurado no reclama outbox', async () => {
    const work = outboxWork();
    const finish = vi.fn();
    const claim = vi.fn(async (outbox: boolean) => (outbox ? work : undefined));
    const repository = {
      maintenance: vi.fn(),
      claim,
      finish,
      backlog: vi.fn().mockResolvedValue({ pending: 0, failed: 0, oldestDue: null }),
    } as unknown as WorkerRepository;
    const service = new WorkerService(repository, {}, undefined, () => now);

    await service.tick();

    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledWith(false, now, 60000, []);
    expect(finish).not.toHaveBeenCalled();
  });
});
