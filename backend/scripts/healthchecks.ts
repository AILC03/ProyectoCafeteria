export type HealthchecksSignal = 'start' | 'success' | 'failure';

export type HealthchecksResult = {
  ok: boolean;
  code: string;
  attempts: number;
  status?: number;
};

export type SendHealthchecksSignalOptions = {
  url?: string;
  signal: HealthchecksSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_ATTEMPTS = 2;
const DEFAULT_RETRY_DELAY_MS = 250;

function invalidResult(code: string): HealthchecksResult {
  return { ok: false, code, attempts: 0 };
}

/**
 * Construye la URL de ping sin incluirla jamás en logs/mensajes. Acepta solo
 * HTTP(S) sin credenciales, query ni fragmento; el secreto custodia el UUID.
 */
export function buildHealthchecksEndpoint(
  url: string | undefined,
  signal: HealthchecksSignal,
): { ok: true; endpoint: string } | { ok: false; code: string } {
  const raw = url?.trim();
  if (!raw) return { ok: false, code: 'HEALTHCHECKS_URL_MISSING' };
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, code: 'HEALTHCHECKS_URL_INVALID' };
  }
  if (
    (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !parsed.pathname ||
    parsed.pathname === '/'
  ) {
    return { ok: false, code: 'HEALTHCHECKS_URL_INVALID' };
  }
  const path = parsed.pathname.replace(/\/+$/, '');
  if (signal === 'start') parsed.pathname = `${path}/start`;
  else if (signal === 'failure') parsed.pathname = `${path}/fail`;
  else parsed.pathname = path;
  return { ok: true, endpoint: parsed.toString() };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

async function pingWithTimeout(
  fetchImpl: typeof fetch,
  endpoint: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number }> {
  const controller = new AbortController();
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      controller.abort();
      reject(new Error('HEALTHCHECKS_TIMEOUT'));
    }, timeoutMs);
    timer.unref?.();
    Promise.resolve()
      .then(() =>
        fetchImpl(endpoint, {
          method: 'GET',
          signal: controller.signal,
          redirect: 'error',
          cache: 'no-store',
        }),
      )
      .then(
        (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          try {
            const cancel = response.body?.cancel?.();
            if (cancel) void cancel.catch(() => undefined);
          } catch {
            // El cuerpo no necesita consumirse para una señal de ping.
          }
          resolve({ ok: response.ok, status: response.status });
        },
        (error: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(error);
        },
      );
  });
}

/**
 * Envía la señal a Healthchecks.io con timeout y reintentos acotados. Nunca
 * lanza ni devuelve la URL; los códigos son seguros para logs.
 */
export async function sendHealthchecksSignal(
  options: SendHealthchecksSignalOptions,
): Promise<HealthchecksResult> {
  const built = buildHealthchecksEndpoint(options.url, options.signal);
  if (!built.ok) return invalidResult(built.code);
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
      ? Math.min(60_000, Math.floor(options.timeoutMs!))
      : DEFAULT_TIMEOUT_MS;
  const maxAttempts = Math.min(
    3,
    Math.max(
      1,
      Number.isInteger(options.maxAttempts) ? options.maxAttempts! : DEFAULT_MAX_ATTEMPTS,
    ),
  );
  const retryDelayMs =
    Number.isFinite(options.retryDelayMs) && (options.retryDelayMs ?? 0) >= 0
      ? Math.min(10_000, Math.floor(options.retryDelayMs!))
      : DEFAULT_RETRY_DELAY_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  let lastCode = 'HEALTHCHECKS_FAILED';
  let lastStatus: number | undefined;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await pingWithTimeout(fetchImpl, built.endpoint, timeoutMs);
      if (result.ok) {
        return {
          ok: true,
          code: 'HEALTHCHECKS_OK',
          attempts: attempt,
          status: result.status,
        };
      }
      lastCode = 'HEALTHCHECKS_HTTP_ERROR';
      lastStatus = result.status;
    } catch (error) {
      lastStatus = undefined;
      lastCode =
        error instanceof Error && error.message === 'HEALTHCHECKS_TIMEOUT'
          ? 'HEALTHCHECKS_TIMEOUT'
          : 'HEALTHCHECKS_NETWORK_ERROR';
    }
    if (attempt < maxAttempts) await sleep(retryDelayMs);
  }
  return {
    ok: false,
    code: lastCode,
    attempts: maxAttempts,
    ...(lastStatus !== undefined ? { status: lastStatus } : {}),
  };
}
