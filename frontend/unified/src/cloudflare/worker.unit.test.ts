import { describe, expect, it, vi } from 'vitest';
import { buildUpstreamUrl, handleRequest, type WorkerEnv } from '../../cloudflare/worker';

const env: WorkerEnv = {
  API_ORIGIN: 'https://api.example.test',
  EDGE_PROXY_SECRET: 'a'.repeat(64),
};

function requester() {
  return vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
    async () => new Response('ok', { status: 200 }),
  );
}

describe('proxy API del Worker', () => {
  it('reenvía /api/v1 y subrutas al origen fijo con secreto e IP del borde', async () => {
    const fetcher = requester();
    const request = new Request('https://app.example.test/api/v1/products?page=2', {
      headers: {
        host: 'evil.example.test',
        'x-forwarded-host': 'evil.example.test',
        'x-edge-proxy-secret': 'cliente-falso',
        'x-cafeteria-client-ip': '10.0.0.1',
        'cf-connecting-ip': '203.0.113.10',
        authorization: 'Bearer fixture',
      },
    });

    const response = await handleRequest(request, env, fetcher);

    expect(response.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe('https://api.example.test/api/v1/products?page=2');
    const headers = new Headers(init?.headers);
    expect(headers.get('x-edge-proxy-secret')).toBe(env.EDGE_PROXY_SECRET);
    expect(headers.get('x-cafeteria-client-ip')).toBe('203.0.113.10');
    expect(headers.get('authorization')).toBe('Bearer fixture');
    expect(headers.get('host')).toBeNull();
    expect(headers.get('x-forwarded-host')).toBeNull();
    expect(init?.redirect).toBe('manual');
  });

  it('conserva método y body en mutaciones', async () => {
    const fetcher = requester();
    const request = new Request('https://app.example.test/api/v1/orders', {
      method: 'POST',
      body: '{"items":1}',
      headers: {
        'content-type': 'application/json',
        'cf-connecting-ip': '203.0.113.11',
      },
    });

    await handleRequest(request, env, fetcher);

    const [, init] = fetcher.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(await new Response(init?.body).text()).toBe('{"items":1}');
  });

  it('conserva PUT, PATCH, DELETE, HEAD y multipart', async () => {
    for (const method of ['PUT', 'PATCH', 'DELETE', 'HEAD']) {
      const fetcher = requester();
      const request = new Request('https://app.example.test/api/v1/orders/1', {
        method,
        body: method === 'DELETE' || method === 'HEAD' ? undefined : '{"x":1}',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': '203.0.113.12',
        },
      });

      await handleRequest(request, env, fetcher);

      const [, init] = fetcher.mock.calls[0]!;
      expect(init?.method).toBe(method);
      if (method === 'HEAD') expect(init?.body).toBeUndefined();
      else if (method !== 'DELETE') expect(await new Response(init?.body).text()).toBe('{"x":1}');
    }

    const form = new FormData();
    form.set('file', new Blob(['fixture'], { type: 'image/png' }), 'fixture.png');
    const fetcher = requester();
    await handleRequest(
      new Request('https://app.example.test/api/v1/admin/products/1/image', {
        method: 'PUT',
        body: form,
        headers: { 'cf-connecting-ip': '203.0.113.13' },
      }),
      env,
      fetcher,
    );
    const [, init] = fetcher.mock.calls[0]!;
    expect(init?.body).toBeInstanceOf(ReadableStream);
    expect(new Headers(init?.headers).get('content-type')).toContain('multipart/form-data');
  });

  it('no inventa IP de cliente si Cloudflare no la entrega', async () => {
    const fetcher = requester();
    await handleRequest(
      new Request('https://app.example.test/api/v1/health', {
        headers: {
          'x-cafeteria-client-ip': '10.0.0.1',
          forwarded: 'for=10.0.0.2',
          'x-forwarded-for': '10.0.0.3',
        },
      }),
      env,
      fetcher,
    );

    const [, init] = fetcher.mock.calls[0]!;
    const headers = new Headers(init?.headers);
    expect(headers.get('x-cafeteria-client-ip')).toBeNull();
    expect(headers.get('forwarded')).toBeNull();
    expect(headers.get('x-forwarded-for')).toBeNull();
  });

  it('no proxya rutas fuera de /api/v1 ni sirve fallback HTML', async () => {
    const fetcher = requester();
    for (const path of ['/api/other', '/api', '/cliente/pedido', '/']) {
      const response = await handleRequest(
        new Request(`https://app.example.test${path}`, {
          headers: { 'cf-connecting-ip': '203.0.113.10' },
        }),
        env,
        fetcher,
      );
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('problem+json');
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rechaza rutas ambiguas sin permitir elegir host', async () => {
    const fetcher = requester();
    for (const path of [
      '/api/v1//evil.example.test',
      '/api/v1/%2fevil.example.test',
      '/api/v1/../admin',
      '/api/v1/%5cadmin',
    ]) {
      const response = await handleRequest(
        new Request(`https://app.example.test${path}`, {
          headers: { 'cf-connecting-ip': '203.0.113.10' },
        }),
        env,
        fetcher,
      );
      expect([400, 404]).toContain(response.status);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('ignora el host de la petición al construir el destino', () => {
    const target = buildUpstreamUrl(
      'https://atacante.example.test/api/v1/orders?x=1',
      env.API_ORIGIN,
    );
    expect(target?.host).toBe('api.example.test');
    expect(target?.pathname).toBe('/api/v1/orders');
    expect(target?.search).toBe('?x=1');
  });

  it('rechaza un API_ORIGIN inválido o no HTTPS', async () => {
    const fetcher = requester();
    for (const origin of [
      'http://api.example.test',
      'https://user:pass@api.example.test',
      'https://api.example.test/base',
      'https://api.example.test?x=1',
      '',
    ]) {
      const response = await handleRequest(
        new Request('https://app.example.test/api/v1/health', {
          headers: { 'cf-connecting-ip': '203.0.113.10' },
        }),
        { ...env, API_ORIGIN: origin },
        fetcher,
      );
      expect(response.status).toBe(400);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('transmite el cuerpo y headers de respuesta y oculta hop-by-hop', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('streamed'));
        controller.close();
      },
    });
    const fetcher = vi.fn(async () => {
      const headers = new Headers({
        'content-type': 'text/plain',
        'x-request-id': 'fixture',
        connection: 'keep-alive',
        'transfer-encoding': 'chunked',
      });
      return new Response(stream, { status: 206, headers });
    });

    const response = await handleRequest(
      new Request('https://app.example.test/api/v1/download', {
        headers: { 'cf-connecting-ip': '203.0.113.10' },
      }),
      env,
      fetcher,
    );

    expect(response.status).toBe(206);
    expect(response.headers.get('x-request-id')).toBe('fixture');
    expect(response.headers.get('connection')).toBeNull();
    expect(response.headers.get('transfer-encoding')).toBeNull();
    expect(await response.text()).toBe('streamed');
  });

  it('devuelve 502 genérico si el upstream falla', async () => {
    const fetcher = vi.fn(async () => {
      throw new Error('private upstream detail');
    });
    const response = await handleRequest(
      new Request('https://app.example.test/api/v1/health', {
        headers: { 'cf-connecting-ip': '203.0.113.10' },
      }),
      env,
      fetcher,
    );
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('private upstream detail');
  });
});
