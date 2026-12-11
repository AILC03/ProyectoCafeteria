import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/config/database.js';
import { WorkerRepository } from '../../src/worker/worker.repository.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;
const base = new Date('2026-01-01T00:00:00.000Z');

describe.skipIf(!target)('leases y recuperación del worker con PostgreSQL real', () => {
  let db: ReturnType<typeof createDatabase>;
  let repository: WorkerRepository;

  beforeAll(() => {
    db = createDatabase(target!);
    repository = new WorkerRepository(db);
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('dos workers no compiten y un lease reemplazado no puede finalizar', async () => {
    const job = await db.job.create({
      data: { type: 'FIXTURE', reference: 'fencing', availableAt: base },
    });

    const claims = await Promise.all([
      repository.claim(false, base, 1000),
      repository.claim(false, base, 1000),
    ]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    const first = claims.find(Boolean)!;
    expect(first.id).toBe(job.id);

    const recovered = await repository.claim(false, new Date(base.getTime() + 1001), 1000);
    expect(recovered?.id).toBe(job.id);
    expect(recovered?.leaseToken).not.toBe(first.leaseToken);

    await repository.finish(first, false, true, base);
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('PROCESSING');

    await repository.finish(recovered!, false, true, base);
    expect((await db.job.findUniqueOrThrow({ where: { id: job.id } })).status).toBe('SUCCEEDED');
  });

  it('una caída en Processing se recupera y reintenta sin perder el trabajo', async () => {
    const job = await db.job.create({
      data: {
        type: 'FIXTURE',
        reference: 'crashed',
        status: 'PROCESSING',
        attempts: 1,
        lockedUntil: new Date(base.getTime() - 1),
        leaseToken: randomUUID(),
      },
    });

    const originalLease = (await db.job.findUniqueOrThrow({ where: { id: job.id } })).leaseToken;
    const recovered = await repository.claim(false, base, 1000);
    expect(recovered?.id).toBe(job.id);
    expect(recovered?.leaseToken).not.toBe(originalLease);

    await repository.finish(recovered!, false, false, base);
    const retried = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(retried.status).toBe('PENDING');
    expect(retried.attempts).toBe(2);
    expect(retried.availableAt.getTime()).toBeGreaterThan(base.getTime());
    expect(await repository.claim(false, base, 1000)).toBeUndefined();

    const later = await repository.claim(false, new Date(retried.availableAt.getTime() + 1), 1000);
    expect(later?.id).toBe(job.id);
  });

  it('un lease agotado en un proceso caído queda FAILED para revisión', async () => {
    const job = await db.job.create({
      data: {
        type: 'FIXTURE',
        reference: 'exhausted',
        status: 'PROCESSING',
        attempts: 8,
        lockedUntil: new Date(base.getTime() - 1),
        leaseToken: randomUUID(),
      },
    });

    await repository.maintenance(base);

    const failed = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(failed.status).toBe('FAILED');
    expect(failed.lastError).toBe('LEASE_EXHAUSTED');
    expect(failed.leaseToken).toBeNull();
  });

  it('el último intento fallido termina FAILED sin nuevo lease', async () => {
    const job = await db.job.create({
      data: {
        type: 'FIXTURE',
        reference: 'last-attempt',
        attempts: 7,
        availableAt: base,
      },
    });

    const claim = await repository.claim(false, base, 1000);
    expect(claim?.id).toBe(job.id);
    expect(claim?.attempts).toBe(8);

    await repository.finish(claim!, false, false, base);

    const failed = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(failed.status).toBe('FAILED');
    expect(failed.lastError).toBe('HANDLER_FAILED');
    expect(failed.leaseToken).toBeNull();
  });

  it('el backlog agrega jobs y outbox sin datos sensibles', async () => {
    const before = await repository.backlog();
    await db.job.create({
      data: {
        type: 'FIXTURE',
        reference: 'pending-old',
        availableAt: new Date(base.getTime() - 300000),
      },
    });
    await db.job.create({
      data: {
        type: 'FIXTURE',
        reference: 'failed',
        status: 'FAILED',
        availableAt: base,
      },
    });
    await db.outboxMessage.create({
      data: {
        type: 'EMAIL',
        reference: 'customer:secret-reference',
        encryptedPayload: 'encrypted-fixture',
        keyVersion: 'v1',
        availableAt: base,
      },
    });

    const after = await repository.backlog();

    expect(after.pending).toBe(before.pending + 2);
    expect(after.failed).toBe(before.failed + 1);
    const expectedOldest = [before.oldestDue, new Date(base.getTime() - 300000).toISOString()]
      .filter((value): value is string => value !== null)
      .sort()[0];
    expect(after.oldestDue).toBe(expectedOldest);
    expect(JSON.stringify(after)).not.toContain('secret-reference');
  });
});
