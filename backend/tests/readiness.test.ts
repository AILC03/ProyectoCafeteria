import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('health y readiness', () => {
  it('health es liveness sin DB y no se cachea', async () => {
    const response = await request(createApp()).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('ready responde ready si la comprobación DB resuelve', async () => {
    const app = createApp({ readinessCheck: async () => undefined });
    const response = await request(app).get('/api/v1/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('ready responde 503 genérico si falta DB o falla', async () => {
    const missing = await request(createApp()).get('/api/v1/ready');
    const failing = await request(
      createApp({
        readinessCheck: async () => {
          throw new Error('private database detail');
        },
      }),
    ).get('/api/v1/ready');
    for (const response of [missing, failing]) {
      expect(response.status).toBe(503);
      expect(response.body).toEqual({ status: 'unavailable' });
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.text).not.toContain('private database detail');
    }
  });

  it('ready está exento del edge gate pero no de la ruta exacta', async () => {
    const app = createApp({
      edgeProxySecret: 'a'.repeat(64),
      readinessCheck: async () => undefined,
    });
    const ready = await request(app).get('/api/v1/ready');
    const subpath = await request(app).get('/api/v1/ready/extra');
    expect(ready.status).toBe(200);
    expect(subpath.status).toBe(401);
  });
});
