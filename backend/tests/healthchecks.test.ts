import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildHealthchecksEndpoint,
  sendHealthchecksSignal,
  type HealthchecksSignal,
} from '../scripts/healthchecks.js';
import {
  evaluateMonitorSnapshot,
  runFixtureMonitor,
  type MonitorEvaluation,
  type MonitorSnapshot,
} from '../scripts/monitor.js';
import { runLiveMonitor } from '../scripts/monitor-live.js';

const PING_URL = 'https://hc-ping.com/11111111-2222-3333-4444-555555555555';
const snapshot = { version: 1, now: '2026-12-16T12:00:00.000Z' } as MonitorSnapshot;

function evaluation(status: MonitorEvaluation['status']): MonitorEvaluation {
  return {
    status,
    mode: 'OPERATIONAL',
    rpoEvaluation: 'EVALUATED',
    findings: [],
    metrics: {
      heartbeatAgeMinutes: 1,
      lastBackupAgeHours: 2,
      rpoMaxGapHours: 2,
      storageProjectedBytes: 100,
      expectedSlots: 1,
      omittedSlots: [],
      publishedManifests: 1,
      objects: 1,
    },
  };
}

function response(status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    body: null,
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('T37-C señales Healthchecks.io', () => {
  it('construye start, éxito y fallo sin exponer la URL en errores', () => {
    expect(buildHealthchecksEndpoint(PING_URL, 'start')).toEqual({
      ok: true,
      endpoint: `${PING_URL}/start`,
    });
    expect(buildHealthchecksEndpoint(PING_URL, 'success')).toEqual({
      ok: true,
      endpoint: PING_URL,
    });
    expect(buildHealthchecksEndpoint(PING_URL, 'failure')).toEqual({
      ok: true,
      endpoint: `${PING_URL}/fail`,
    });
    expect(buildHealthchecksEndpoint(undefined, 'start')).toEqual({
      ok: false,
      code: 'HEALTHCHECKS_URL_MISSING',
    });
    expect(buildHealthchecksEndpoint('https://user:secret@hc-ping.com/id', 'start')).toEqual({
      ok: false,
      code: 'HEALTHCHECKS_URL_INVALID',
    });
    expect(buildHealthchecksEndpoint('ftp://hc-ping.com/id', 'start')).toEqual({
      ok: false,
      code: 'HEALTHCHECKS_URL_INVALID',
    });
  });

  it('envía inicio, éxito y fallo mediante mock fetch', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      calls.push(String(url));
      return response(200);
    });
    for (const signal of ['start', 'success', 'failure'] as HealthchecksSignal[]) {
      const result = await sendHealthchecksSignal({
        url: PING_URL,
        signal,
        fetchImpl: fetchMock as unknown as typeof fetch,
        timeoutMs: 50,
        maxAttempts: 1,
      });
      expect(result).toMatchObject({ ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 });
    }
    expect(calls).toEqual([`${PING_URL}/start`, PING_URL, `${PING_URL}/fail`]);
  });

  it('reintenta de forma acotada errores de conectividad sin incluir la URL', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error(`network failed ${PING_URL}`))
      .mockRejectedValueOnce(new Error(`network failed ${PING_URL}`));
    const result = await sendHealthchecksSignal({
      url: PING_URL,
      signal: 'start',
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 50,
      maxAttempts: 2,
      retryDelayMs: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      ok: false,
      code: 'HEALTHCHECKS_NETWORK_ERROR',
      attempts: 2,
    });
    expect(JSON.stringify(result)).not.toContain('hc-ping.com');
    expect(JSON.stringify(result)).not.toContain('11111111');
  });

  it('aplica timeout acotado y reintentos ante petición colgada', async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    const started = Date.now();
    const result = await sendHealthchecksSignal({
      url: PING_URL,
      signal: 'failure',
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 15,
      maxAttempts: 2,
      retryDelayMs: 0,
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ ok: false, code: 'HEALTHCHECKS_TIMEOUT', attempts: 2 });
  });

  it('trata HTTP no 2xx como fallo acotado sin loguear URL', async () => {
    const fetchMock = vi.fn(async () => response(503));
    const result = await sendHealthchecksSignal({
      url: PING_URL,
      signal: 'success',
      fetchImpl: fetchMock as unknown as typeof fetch,
      timeoutMs: 50,
      maxAttempts: 2,
      retryDelayMs: 0,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      ok: false,
      code: 'HEALTHCHECKS_HTTP_ERROR',
      attempts: 2,
      status: 503,
    });
  });
});

describe('T37-C orquestación live con Healthchecks', () => {
  it.each([
    ['OK', 0],
    ['WARNING', 0],
    ['CRITICAL', 1],
    ['UNKNOWN', 1],
  ] as const)(
    'estado %s conserva código %i y envía success pese a incidencia operativa',
    async (status, expectedCode) => {
      const signals: HealthchecksSignal[] = [];
      const logs: string[] = [];
      const code = await runLiveMonitor({
        env: { HEALTHCHECKS_PING_URL: PING_URL },
        collect: async () => snapshot,
        evaluate: () => evaluation(status),
        signal: async (signal) => {
          signals.push(signal);
          return { ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 };
        },
        log: (line) => logs.push(line),
      });
      expect(code).toBe(expectedCode);
      expect(signals).toEqual(['start', 'success']);
      expect(logs.join('\n')).toContain(`MONITOR_STATUS=${status}`);
      expect(logs.join('\n')).toContain('MONITOR_MODE=OPERATIONAL');
      expect(logs.join('\n')).toContain('MONITOR_RPO_EVALUATION=EVALUATED');
      expect(logs.join('\n')).not.toContain('hc-ping.com');
      expect(logs.join('\n')).not.toContain('11111111');
    },
  );

  it('envía failure y devuelve 2 cuando el monitor no completa su evaluación', async () => {
    const signals: HealthchecksSignal[] = [];
    const logs: string[] = [];
    const code = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => {
        throw new Error(`secret-url ${PING_URL}`);
      },
      signal: async (signal) => {
        signals.push(signal);
        return { ok: true, code: 'HEALTHCHECKS_OK', attempts: 1 };
      },
      log: (line) => logs.push(line),
    });
    expect(code).toBe(2);
    expect(signals).toEqual(['start', 'failure']);
    expect(logs.join('\n')).toContain('MONITOR_STATUS=UNKNOWN');
    expect(logs.join('\n')).toContain('MONITOR_LIVE_FAILURE');
    expect(logs.join('\n')).not.toContain('hc-ping.com');
    expect(logs.join('\n')).not.toContain('11111111');
  });

  it('un fallo de la señal de inicio no bloquea la evaluación y no filtra el secreto', async () => {
    const logs: string[] = [];
    const code = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => snapshot,
      evaluate: () => evaluation('OK'),
      signal: async (signal) =>
        signal === 'start'
          ? { ok: false, code: 'HEALTHCHECKS_TIMEOUT', attempts: 2 }
          : { ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 },
      log: (line) => logs.push(line),
    });
    expect(code).toBe(0);
    expect(logs.join('\n')).toContain('"signal":"start"');
    expect(logs.join('\n')).toContain('HEALTHCHECKS_TIMEOUT');
    expect(logs.join('\n')).not.toContain(PING_URL);
  });

  it('integra envío real mediante mock fetch en start y success/failure', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        calls.push(String(url));
        return response(200);
      }),
    );
    const okCode = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => snapshot,
      evaluate: () => evaluation('WARNING'),
      log: () => undefined,
    });
    expect(okCode).toBe(0);
    expect(calls).toEqual([`${PING_URL}/start`, PING_URL]);

    const failedCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        failedCalls.push(String(url));
        return response(200);
      }),
    );
    const failCode = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => {
        throw new Error('boom');
      },
      log: () => undefined,
    });
    expect(failCode).toBe(2);
    expect(failedCalls).toEqual([`${PING_URL}/start`, `${PING_URL}/fail`]);
  });

  it('conserva señales y código con STANDBY real y con incidencia crítica en STANDBY', async () => {
    const standby = evaluateMonitorSnapshot({
      version: 1,
      now: '2026-12-16T12:00:00.000Z',
      expectBackups: false,
      heartbeat: {
        body: {
          version: 1,
          updatedAt: '2026-12-16T11:58:00.000Z',
          backlog: { pending: 0, failed: 0, oldestDue: null, processing: 0, expiredLeases: 0 },
          scheduler: { enabled: false, scheduleEnabled: false },
        },
      },
      lastSuccess: {
        body: {
          updatedAt: '2026-12-15T06:49:15.000Z',
          objects: [],
        },
      },
      manifests: [],
      objects: [],
      usage: {
        provider: 'graphql',
        bucketBytesNow: 0,
        ownBucketGraphQLBytes: 0,
        otherBucketsRawBytes: 0,
        safetyMarginPct: 20,
        measuredAt: '2026-12-16T11:59:00.000Z',
      },
    });
    const signals: HealthchecksSignal[] = [];
    const logs: string[] = [];
    const code = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => snapshot,
      evaluate: () => standby,
      signal: async (signal) => {
        signals.push(signal);
        return { ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 };
      },
      log: (line) => logs.push(line),
    });
    expect(standby.mode).toBe('STANDBY');
    expect(standby.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
    expect(code).toBe(0);
    expect(signals).toEqual(['start', 'success']);
    expect(logs.join('\n')).toContain('MONITOR_MODE=STANDBY');
    expect(logs.join('\n')).toContain('MONITOR_RPO_EVALUATION=NOT_EVALUATED_STANDBY');

    const corrupted: MonitorSnapshot = {
      version: 1,
      now: '2026-12-16T12:00:00.000Z',
      expectBackups: false,
      heartbeat: {
        body: {
          version: 1,
          updatedAt: '2026-12-16T11:58:00.000Z',
          backlog: { pending: 0, failed: 0, oldestDue: null, processing: 0, expiredLeases: 0 },
          scheduler: { enabled: false, scheduleEnabled: false },
        },
      },
      lastSuccess: {
        body: {
          updatedAt: '2026-12-15T06:49:15.000Z',
          capturedAt: '2026-12-15T06:49:15.000Z',
          objects: [{ key: 'postgres/daily/old.dump.age', sizeBytes: 10, sha256: 'aa' }],
        },
      },
      manifests: [],
      objects: [{ key: 'postgres/daily/old.dump.age', size: 10 }],
      usage: {
        provider: 'graphql',
        bucketBytesNow: 10,
        ownBucketGraphQLBytes: 10,
        otherBucketsRawBytes: 0,
        safetyMarginPct: 20,
        measuredAt: '2026-12-16T11:59:00.000Z',
      },
      downloadChecks: [{ key: 'postgres/daily/old.dump.age', sha256Ok: false, ageHeaderOk: true }],
    };
    const corruptedEval = evaluateMonitorSnapshot(corrupted);
    const corruptedCode = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: PING_URL },
      collect: async () => corrupted,
      evaluate: () => corruptedEval,
      signal: async () => ({ ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 }),
      log: () => undefined,
    });
    expect(corruptedEval.status).toBe('CRITICAL');
    expect(corruptedCode).toBe(1);
  });

  it('modo fixture no realiza llamadas externas ni envía señales aunque exista HEALTHCHECKS_PING_URL', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const previous = process.env.HEALTHCHECKS_PING_URL;
    process.env.HEALTHCHECKS_PING_URL = PING_URL;
    try {
      const result = await runFixtureMonitor(
        new URL('../scripts/fixtures/t37-monitor-status.json', import.meta.url).pathname.replace(
          /^\/([A-Za-z]:)/,
          '$1',
        ),
      );
      expect(result.status).toBe('OK');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.HEALTHCHECKS_PING_URL;
      else process.env.HEALTHCHECKS_PING_URL = previous;
    }
  });
});
