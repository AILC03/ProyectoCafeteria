import { describe, expect, it, vi } from 'vitest';
import { handleRequest, type WorkerEnv } from '../../cloudflare/worker';

const env: WorkerEnv = {
  API_ORIGIN: 'https://api.example.test',
  EDGE_PROXY_SECRET: 'b'.repeat(64),
};

function request(path = '/api/v1/orders') {
  return new Request(`https://app.example.test${path}`, {
    headers: { 'cf-connecting-ip': '203.0.113.20' },
  });
}

describe('respuestas del proxy API', () => {
  it('conserva tres Set-Cookie separadas y fuerza no-store', async () => {
    const headers = new Headers({ 'cache-control': 'public, max-age=600' });
    headers.append('set-cookie', 'access=uno; Path=/; HttpOnly; Secure');
    headers.append('set-cookie', 'refresh=dos; Path=/; HttpOnly; Secure');
    headers.append('set-cookie', 'csrf=tres; Path=/; Secure');
    const fetcher = vi.fn(async () => new Response('{"ok":true}', { status: 200, headers }));

    const response = await handleRequest(request(), env, fetcher);

    expect(response.headers.getSetCookie()).toEqual([
      'access=uno; Path=/; HttpOnly; Secure',
      'refresh=dos; Path=/; HttpOnly; Secure',
      'csrf=tres; Path=/; Secure',
    ]);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('conserva 204 sin cuerpo', async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    const response = await handleRequest(request(), env, fetcher);
    expect(response.status).toBe(204);
    expect(response.body).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('conserva Problem Details y su content-type', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CONFLICT' }), {
          status: 409,
          headers: { 'content-type': 'application/problem+json' },
        }),
    );
    const response = await handleRequest(request(), env, fetcher);
    expect(response.status).toBe(409);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('conserva 206, Content-Range y attachment', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response('part', {
          status: 206,
          headers: {
            'content-type': 'text/csv',
            'content-range': 'bytes 0-3/10',
            'content-disposition': 'attachment; filename="reporte.csv"',
          },
        }),
    );
    const response = await handleRequest(request('/api/v1/admin/reports/export'), env, fetcher);
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-3/10');
    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(await response.text()).toBe('part');
  });

  it.each([301, 302, 307, 308])(
    'conserva redirect %i sin seguirlo ni reenviar el secreto a un host externo',
    async (status) => {
      const fetcher = vi.fn<
        (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
      >(
        async () =>
          new Response(null, {
            status,
            headers: { location: 'https://externo.example.test/login' },
          }),
      );

      const response = await handleRequest(request(), env, fetcher);

      expect(response.status).toBe(status);
      expect(response.headers.get('location')).toBe('https://externo.example.test/login');
      expect(fetcher).toHaveBeenCalledTimes(1);
      const [, init] = fetcher.mock.calls[0]!;
      expect(init?.redirect).toBe('manual');
      expect(new Headers(init?.headers).get('x-edge-proxy-secret')).toBe(env.EDGE_PROXY_SECRET);
    },
  );

  it('no filtra el secreto ni la IP de borde en la respuesta', async () => {
    const fetcher = vi.fn(
      async () =>
        new Response('ok', {
          status: 200,
          headers: {
            'x-edge-proxy-secret': 'eco',
            'x-cafeteria-client-ip': '10.0.0.9',
          },
        }),
    );
    const response = await handleRequest(request(), env, fetcher);
    expect(response.headers.get('x-edge-proxy-secret')).toBeNull();
    expect(response.headers.get('x-cafeteria-client-ip')).toBeNull();
  });
});
