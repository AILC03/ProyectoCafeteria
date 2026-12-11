import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { DatabaseReadinessProbe } from '../src/config/readiness.js';

describe('DatabaseReadinessProbe', () => {
  it('corta el deadline total aunque la conexión no responda', async () => {
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      // Acepta la conexión TCP y no responde el handshake de PostgreSQL.
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('puerto de prueba no disponible');
    const probe = new DatabaseReadinessProbe(
      `postgresql://user:pass@127.0.0.1:${address.port}/test`,
      50,
    );
    const started = Date.now();
    try {
      await expect(probe.check()).rejects.toThrow('READINESS_TIMEOUT');
      expect(Date.now() - started).toBeLessThan(1000);
    } finally {
      await probe.close();
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
