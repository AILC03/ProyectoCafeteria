export type WorkerEnv = {
  API_ORIGIN: string;
  EDGE_PROXY_SECRET: string;
};

const API_PREFIX = '/api/v1';
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);
const UNTRUSTED_REQUEST_HEADERS = new Set([
  ...HOP_BY_HOP,
  'host',
  'content-length',
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'cf-connecting-ip',
]);
const EDGE_SECRET_HEADER = 'x-edge-proxy-secret';
const CLIENT_IP_HEADER = 'x-cafeteria-client-ip';
const CLIENT_IP_SOURCE = 'cf-connecting-ip';

function isApiPath(pathname: string): boolean {
  return pathname === API_PREFIX || pathname.startsWith(`${API_PREFIX}/`);
}

/** Rechaza rutas ambiguas que podrían cambiar de host o de ruta upstream. */
function isSafeApiPath(pathname: string): boolean {
  return (
    isApiPath(pathname) &&
    !pathname.includes('//') &&
    !pathname.includes('\\') &&
    !/(?:^|\/)\.\.(?:\/|$)/.test(pathname) &&
    !/%(?:2f|5c|2e)/i.test(pathname)
  );
}

function parseApiOrigin(value: string | undefined): URL | undefined {
  if (!value) return undefined;
  try {
    const origin = new URL(value);
    if (origin.protocol !== 'https:' || origin.username || origin.password) return undefined;
    if (origin.pathname !== '/' && origin.pathname !== '') return undefined;
    if (origin.search || origin.hash) return undefined;
    return origin;
  } catch {
    return undefined;
  }
}

export function buildUpstreamUrl(requestUrl: string, apiOrigin: string): URL | undefined {
  const origin = parseApiOrigin(apiOrigin);
  if (!origin) return undefined;
  const request = new URL(requestUrl);
  if (!isSafeApiPath(request.pathname)) return undefined;
  const target = new URL(origin.origin);
  target.pathname = request.pathname;
  target.search = request.search;
  return target;
}

function proxyHeaders(request: Request, env: WorkerEnv): Headers {
  const headers = new Headers();
  request.headers.forEach((value, name) => {
    const key = name.toLowerCase();
    // El navegador no elige host ni cabeceras de confianza del borde.
    if (UNTRUSTED_REQUEST_HEADERS.has(key)) return;
    if (key === EDGE_SECRET_HEADER || key === CLIENT_IP_HEADER) return;
    headers.set(name, value);
  });
  if (env.EDGE_PROXY_SECRET) headers.set(EDGE_SECRET_HEADER, env.EDGE_PROXY_SECRET);
  const clientIp = request.headers.get(CLIENT_IP_SOURCE)?.trim();
  if (clientIp) headers.set(CLIENT_IP_HEADER, clientIp);
  return headers;
}

function responseHeaders(upstream: Response): Headers {
  const headers = new Headers();
  const setCookies =
    typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  upstream.headers.forEach((value, name) => {
    const key = name.toLowerCase();
    if (HOP_BY_HOP.has(key) || key === 'set-cookie') return;
    if (key === EDGE_SECRET_HEADER || key === CLIENT_IP_HEADER) return;
    headers.set(name, value);
  });
  for (const cookie of setCookies) headers.append('set-cookie', cookie);
  // La API nunca se cachea en el borde.
  headers.set('cache-control', 'no-store');
  return headers;
}

function errorResponse(status: number, code: string): Response {
  return new Response(JSON.stringify({ status: 'error', code }), {
    status,
    headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' },
  });
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const source = new URL(request.url);
  if (!isApiPath(source.pathname)) return errorResponse(404, 'NOT_FOUND');
  const target = buildUpstreamUrl(request.url, env.API_ORIGIN);
  if (!target) return errorResponse(400, 'INVALID_API_PATH');

  let upstream: Response;
  try {
    upstream = await fetcher(target, {
      method: request.method,
      headers: proxyHeaders(request, env),
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });
  } catch {
    return errorResponse(502, 'UPSTREAM_UNAVAILABLE');
  }
  return new Response(upstream.status === 204 || upstream.status === 304 ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders(upstream),
  });
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
};
