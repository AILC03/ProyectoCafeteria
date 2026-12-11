import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createCloudinaryDeleteHandler,
  enqueueExpiredImageDeletes,
} from '../src/modules/catalog/image.service.js';
import type { ImageProvider } from '../src/modules/catalog/image.provider.js';
import type { WorkerRepository } from '../src/worker/worker.repository.js';
import { WorkerService } from '../src/worker/worker.service.js';

const publicId = `cafeteria/products/1/${'a'.repeat(32)}`;

function fakeProvider() {
  return {
    authorize: vi.fn(),
    inspect: vi.fn(),
    destroy: vi.fn(),
  } as unknown as ImageProvider & { destroy: ReturnType<typeof vi.fn> };
}

function fakeRepository() {
  return {
    maintenance: vi.fn().mockResolvedValue(undefined),
    claim: vi.fn().mockResolvedValue(undefined),
    finish: vi.fn(),
  } as unknown as WorkerRepository;
}

describe('limpieza Cloudinary en el worker', () => {
  it('no borra assets referenciados ni publicIds inválidos', async () => {
    const provider = fakeProvider();
    const count = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    const db = { product: { count } } as unknown as PrismaClient;
    const destroy = createCloudinaryDeleteHandler(db, provider);

    await expect(destroy(publicId)).rejects.toThrow('Referenced asset');
    expect(provider.destroy).not.toHaveBeenCalled();
    await expect(destroy('cafeteria/products/1/evil')).rejects.toThrow('Invalid asset');
    expect(provider.destroy).not.toHaveBeenCalled();
  });

  it('borra el asset cuando ya no está referenciado', async () => {
    const provider = fakeProvider();
    const db = { product: { count: vi.fn().mockResolvedValue(0) } } as unknown as PrismaClient;
    const destroy = createCloudinaryDeleteHandler(db, provider);

    await destroy(publicId);

    expect(provider.destroy).toHaveBeenCalledWith(publicId);
  });

  it('escanea como máximo cada 15 minutos y no en cada tick', async () => {
    const enqueue = vi.fn().mockResolvedValue(0);
    let time = new Date('2026-01-01T00:00:00.000Z').getTime();
    const worker = new WorkerService(fakeRepository(), {}, undefined, () => new Date(time), {
      enqueue,
    });

    await worker.tick();
    expect(enqueue).toHaveBeenCalledTimes(1);

    time += 14 * 60000;
    await worker.tick();
    expect(enqueue).toHaveBeenCalledTimes(1);

    time += 2 * 60000;
    await worker.tick();
    expect(enqueue).toHaveBeenCalledTimes(2);
  });

  it('el scan encola como máximo 20 intents vencidos', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const upsert = vi.fn();
    const db = { $queryRaw: query, job: { upsert } } as unknown as PrismaClient;

    await enqueueExpiredImageDeletes(db, new Date('2026-01-01T00:00:00.000Z'));

    expect(query).toHaveBeenCalledTimes(1);
    const call = query.mock.calls[0]!;
    expect(call[1]).toEqual(new Date('2025-12-31T22:00:00.000Z'));
    expect(call[2]).toBe(20);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('si el scan falla no adelanta el siguiente intento', async () => {
    const enqueue = vi.fn().mockRejectedValueOnce(new Error('db')).mockResolvedValueOnce(0);
    const time = new Date('2026-01-01T00:00:00.000Z').getTime();
    const worker = new WorkerService(fakeRepository(), {}, undefined, () => new Date(time), {
      enqueue,
    });

    await expect(worker.tick()).rejects.toThrow('db');
    await worker.tick();
    expect(enqueue).toHaveBeenCalledTimes(2);
  });
});
