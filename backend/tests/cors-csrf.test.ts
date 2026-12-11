import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { csrf } from '../src/middleware/csrf.js';
import type { AuthService } from '../src/modules/auth/auth.service.js';
import { problemHandler } from '../src/shared/http/problem.js';

describe('CORS/Origin por entorno', () => {
  it('en producción no permite localhost y sí el origen exacto', async () => {
    const app = createApp({
      frontendOrigin: 'https://app.example.com',
      allowLocalOrigins: false,
    });
    const local = await request(app)
      .get('/api/v1/categories')
      .set('Origin', 'http://localhost:5173');
    const exact = await request(app)
      .get('/api/v1/categories')
      .set('Origin', 'https://app.example.com');
    const absent = await request(app).get('/api/v1/categories');
    expect(local.status).toBe(403);
    expect(local.body.code).toBe('ORIGIN_NOT_ALLOWED');
    expect([200, 503]).toContain(exact.status);
    expect([200, 503]).toContain(absent.status);
  });

  it('en dev/test conserva localhost 5173 y 5174', async () => {
    const app = createApp({ frontendOrigin: 'http://localhost:5173' });
    const alternate = await request(app)
      .get('/api/v1/categories')
      .set('Origin', 'http://localhost:5174');
    expect([200, 503]).toContain(alternate.status);
    expect(alternate.status).not.toBe(403);
  });
});

describe('CSRF por entorno', () => {
  function appFor(secure: boolean) {
    const service = {
      config: { secure, origin: 'https://app.example.com' },
      binding: vi.fn(async () => 'binding'),
      tokens: { verifyCsrf: vi.fn() },
    } as unknown as AuthService;
    const app = express();
    app.use(csrf(service));
    app.post('/api/v1/probe', (_req, res) => res.json({ ok: true }));
    app.use(problemHandler);
    return app;
  }

  it('en producción rechaza localhost aunque el token sea válido', async () => {
    const response = await request(appFor(true))
      .post('/api/v1/probe')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', '__Host-caf_csrf=token')
      .set('X-CSRF-Token', 'token');
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('CSRF_INVALID');
  });

  it('acepta el origen exacto con token y cookie', async () => {
    const response = await request(appFor(true))
      .post('/api/v1/probe')
      .set('Origin', 'https://app.example.com')
      .set('Cookie', '__Host-caf_csrf=token')
      .set('X-CSRF-Token', 'token');
    expect(response.status).toBe(200);
  });

  it('sigue rechazando CSRF ausente o malformado', async () => {
    const missingHeader = await request(appFor(true))
      .post('/api/v1/probe')
      .set('Origin', 'https://app.example.com')
      .set('Cookie', '__Host-caf_csrf=token');
    const missingCookie = await request(appFor(true))
      .post('/api/v1/probe')
      .set('Origin', 'https://app.example.com')
      .set('X-CSRF-Token', 'token');
    expect(missingHeader.status).toBe(403);
    expect(missingCookie.status).toBe(403);
  });
});
