import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../src/config/database.js';
import type { ImageProvider } from '../../src/modules/catalog/image.provider.js';
import { createCloudinaryDeleteHandler } from '../../src/modules/catalog/image.service.js';
import { WorkerRepository } from '../../src/worker/worker.repository.js';
import { WorkerService } from '../../src/worker/worker.service.js';

const target = process.env.CATALOG_TEST_DATABASE_URL;
const now = new Date('2026-01-01T00:00:00.000Z');

describe.skipIf(!target)('limpieza Cloudinary del worker con PostgreSQL real', () => {
  let db: ReturnType<typeof createDatabase>;

  beforeAll(() => {
    db = createDatabase(target!);
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  it('borra el job no referenciado y reintenta el que aún se usa', async () => {
    const category = await db.category.create({ data: { name: 'Limpieza' } });
    const referenced = `cafeteria/products/1/${'b'.repeat(32)}`;
    const product = await db.product.create({
      data: {
        categoryId: category.id,
        name: 'Producto con imagen',
        basePriceCents: 100n,
        imageUrl: 'https://res.cloudinary.com/test/image/upload/asset',
        imagePublicId: referenced,
        imageVersion: '1',
      },
    });
    const old = `cafeteria/products/${product.id}/${'a'.repeat(32)}`;
    await db.job.create({
      data: {
        type: 'CLOUDINARY_DELETE',
        reference: old,
        dedupeKey: `image-delete:${old}`,
        availableAt: now,
      },
    });
    const kept = await db.job.create({
      data: {
        type: 'CLOUDINARY_DELETE',
        reference: referenced,
        dedupeKey: `image-delete:${referenced}`,
        availableAt: now,
      },
    });

    const destroyed: string[] = [];
    const provider = {
      authorize: vi.fn(),
      inspect: vi.fn(),
      destroy: vi.fn(async (publicId: string) => {
        destroyed.push(publicId);
      }),
    } as unknown as ImageProvider;
    const worker = new WorkerService(
      new WorkerRepository(db),
      { CLOUDINARY_DELETE: createCloudinaryDeleteHandler(db, provider) },
      undefined,
      () => now,
    );

    await worker.tick();
    await worker.tick();

    expect(destroyed).toEqual([old]);
    expect((await db.job.findUniqueOrThrow({ where: { id: kept.id } })).status).toBe('PENDING');
    expect(await db.job.count({ where: { type: 'CLOUDINARY_DELETE', status: 'SUCCEEDED' } })).toBe(
      1,
    );
  });
});
