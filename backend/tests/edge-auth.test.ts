import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { assertProductionEdgeSecret } from '../src/config/edge.js';
import {
  CLIENT_IP_HEADER,
  EDGE_PROXY_SECRET_HEADER,
  edgeAuth,
} from '../src/middleware/edge-auth.js';
import { problemHandler } from '../src/shared/http/problem.js';

const SECRET = 'a'.repeat(64);

function probeApp() {
  const app = express();
  app.use(edgeAuth(SECRET));
  app.get('/api/v1/probe', (req, res) => res.json({ ip: req.ip }));
  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
  app.post('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/v1/ready', (_req, res) => res.json({ status: 'ready' }));
  app.post('/api/v1/ready', (_req, res) => res.json({ status: 'ready' }));
  app.use(problemHandler);
  return app;
}

describe('edge auth', () => {
  it('rechaza una solicitud funcional sin secreto edge', async () => {
    const response = await request(probeApp()).get('/api/v1/probe');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('EDGE_AUTH_REQUIRED');
  });

  it('rechaza un secreto edge incorrecto', async () => {
    const response = await request(probeApp())
      .get('/api/v1/probe')
      .set(EDGE_PROXY_SECRET_HEADER, 'b'.repeat(64));
    expect(response.status).toBe(401);
  });

  it('no confía en X-Forwarded-For sin secreto edge', async () => {
    const response = await request(probeApp())
      .get('/api/v1/probe')
      .set('X-Forwarded-For', '203.0.113.10');
    expect(response.status).toBe(401);
  });

  it('acepta el secreto correcto y usa solo la IP autenticada', async () => {
    const response = await request(probeApp())
      .get('/api/v1/probe')
      .set(EDGE_PROXY_SECRET_HEADER, SECRET)
      .set(CLIENT_IP_HEADER, '203.0.113.10')
      .set('X-Forwarded-For', '198.51.100.99');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ip: '203.0.113.10' });
  });

  it('rechaza IP de cliente ausente o inválida después del secreto', async () => {
    const missing = await request(probeApp())
      .get('/api/v1/probe')
      .set(EDGE_PROXY_SECRET_HEADER, SECRET);
    const invalid = await request(probeApp())
      .get('/api/v1/probe')
      .set(EDGE_PROXY_SECRET_HEADER, SECRET)
      .set(CLIENT_IP_HEADER, 'not-an-ip');
    const forwardedOnly = await request(probeApp())
      .get('/api/v1/probe')
      .set(EDGE_PROXY_SECRET_HEADER, SECRET)
      .set('X-Forwarded-For', '203.0.113.10');
    expect(missing.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(forwardedOnly.status).toBe(400);
    expect(missing.body.code).toBe('CLIENT_IP_INVALID');
    expect(forwardedOnly.body.code).toBe('CLIENT_IP_INVALID');
  });

  it('exime solo GET exacto de health/readiness', async () => {
    const health = await request(probeApp()).get('/api/v1/health');
    const ready = await request(probeApp()).get('/api/v1/ready');
    const healthSubpath = await request(probeApp()).get('/api/v1/health/extra');
    const headHealth = await request(probeApp()).head('/api/v1/health');
    const postHealth = await request(probeApp()).post('/api/v1/health');
    const postReady = await request(probeApp()).post('/api/v1/ready');
    expect(health.status).toBe(200);
    expect(ready.status).toBe(200);
    expect(healthSubpath.status).toBe(401);
    expect(headHealth.status).toBe(401);
    expect(postHealth.status).toBe(401);
    expect(postReady.status).toBe(401);
  });
});

describe('production edge configuration', () => {
  it('falla cerrado en producción sin secreto y permite dev/test', () => {
    expect(() => assertProductionEdgeSecret('production', undefined)).toThrow();
    expect(() => assertProductionEdgeSecret('production', SECRET)).not.toThrow();
    expect(() => assertProductionEdgeSecret('development', undefined)).not.toThrow();
    expect(() => assertProductionEdgeSecret('test', undefined)).not.toThrow();
  });
});

describe('app edge gate', () => {
  it('rechaza una petición directa a una ruta funcional cuando está configurado', async () => {
    const app = createApp({ edgeProxySecret: SECRET });
    const response = await request(app).get('/api/v1/categories');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('EDGE_AUTH_REQUIRED');
  });

  it('mantiene health accesible sin secreto edge', async () => {
    const app = createApp({ edgeProxySecret: SECRET });
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('deja pasar una petición autenticada al router funcional', async () => {
    const app = createApp({ edgeProxySecret: SECRET });
    const response = await request(app)
      .get('/api/v1/categories')
      .set(EDGE_PROXY_SECRET_HEADER, SECRET)
      .set(CLIENT_IP_HEADER, '203.0.113.10');
    expect(response.status).not.toBe(401);
    expect(response.status).toBe(503);
  });
});
