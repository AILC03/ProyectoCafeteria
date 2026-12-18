/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DISPATCHER_API_VERSION,
  DISPATCHER_CRON,
  buildDispatchPayload,
  buildDispatchUrl,
  buildWorkflowRunsUrl,
  parseScheduledSlotUtc,
  resolveScheduledSlot,
  runScheduledDispatch,
  type DispatchOutcome,
  type DispatcherEnv,
  type FetchLike,
} from '../../workers/t37-monitor-dispatcher/src/dispatcher.js';
import worker from '../../workers/t37-monitor-dispatcher/src/index.js';
import {
  validateExternalDispatch,
  type ExternalDispatchValidation,
} from '../scripts/t37-dispatch-preflight.js';
import { readMonitorDispatchContext } from '../scripts/monitor-live.js';

const TOKEN = 'github_pat_TEST_SECRET_123';
const SLOT = '2026-12-17T04:07:00Z';
const SLOT_MS = Date.parse(SLOT);
const NOW = new Date('2026-12-17T04:07:05.000Z');

type Call = { url: string; init: RequestInit | undefined };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function pureRun(
  options: {
    cron?: string;
    scheduledTime?: number;
    env?: DispatcherEnv;
    now?: Date;
    responses?: Array<Response | Error | 'hang'>;
    timeoutMs?: number;
  } = {},
): Promise<{ calls: Call[]; outcome: DispatchOutcome; logs: string[] }> {
  const calls: Call[] = [];
  const responses = options.responses ?? [
    jsonResponse({ workflow_runs: [] }),
    jsonResponse({ workflow_run_id: 12345 }, 200),
  ];
  const fetchImpl: FetchLike = async (input, init) => {
    calls.push({ url: String(input), init });
    const next = responses[calls.length - 1];
    if (next === 'hang') return new Promise<Response>(() => undefined);
    if (next instanceof Error) throw next;
    if (!next) throw new Error('unexpected fetch call');
    return next;
  };
  const logs: string[] = [];
  const outcome = await runScheduledDispatch({
    controller: {
      cron: options.cron ?? DISPATCHER_CRON,
      scheduledTime: options.scheduledTime ?? SLOT_MS,
    },
    env: options.env ?? { GITHUB_DISPATCH_TOKEN: TOKEN },
    now: () => options.now ?? NOW,
    fetchImpl,
    log: (entry) => logs.push(JSON.stringify(entry)),
    timeoutMs: options.timeoutMs ?? 100,
  });
  return { calls, outcome, logs };
}

describe('T37-C5-CORR-5B Worker independiente de dispatch', () => {
  it('fija nombre, cron, sin rutas públicas ni bindings/secretos en configuración', () => {
    const raw = readFileSync(
      new URL('../../workers/t37-monitor-dispatcher/wrangler.jsonc', import.meta.url),
      'utf8',
    );
    const config = JSON.parse(raw.replace(/,\s*([}\]])/g, '$1')) as Record<string, any>;
    expect(config.name).toBe('coffees-pos-qa-monitor-dispatcher');
    expect(config.main).toBe('src/index.ts');
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(false);
    expect(config.triggers).toEqual({ crons: ['7,37 * * * *'] });
    expect(config.route).toBeUndefined();
    expect(config.routes).toBeUndefined();
    expect(config.vars).toBeUndefined();
    expect(config.r2_buckets).toBeUndefined();
    expect(config.kv_namespaces).toBeUndefined();
    expect(config.durable_objects).toBeUndefined();
    expect(config.services).toBeUndefined();
    expect(Object.keys(worker)).toEqual(['scheduled']);
    expect('fetch' in worker).toBe(false);
    expect(raw).not.toMatch(/github_pat_|ghp_|R2_|HEALTHCHECKS|DATABASE_URL|RAILWAY/i);
    const source = readFileSync(
      new URL('../../workers/t37-monitor-dispatcher/src/dispatcher.ts', import.meta.url),
      'utf8',
    );
    expect(source).not.toMatch(/from ['"]node:|require\(/);
    expect(source).not.toMatch(/github_pat_[A-Za-z0-9]|ghp_[A-Za-z0-9]/);
    expect(source).not.toMatch(/HEALTHCHECKS|hc-ping|R2_/);
  });

  it('resuelve el slot desde scheduledTime, con cron exacto y destino fijo', async () => {
    const calls: Call[] = [];
    const logs: string[] = [];
    const fetchImpl: FetchLike = async (input, init) => {
      calls.push({ url: String(input), init });
      if (calls.length === 1) return jsonResponse({ workflow_runs: [] });
      return jsonResponse({ workflow_run_id: 98765 }, 200);
    };
    const outcome = await runScheduledDispatch({
      controller: { cron: '7,37 * * * *', scheduledTime: SLOT_MS },
      env: { GITHUB_DISPATCH_TOKEN: TOKEN },
      now: () => NOW,
      fetchImpl,
      log: (entry) => logs.push(JSON.stringify(entry)),
    });
    expect(outcome).toMatchObject({
      outcome: 'accepted',
      code: 'DISPATCH_ACCEPTED',
      triggerSource: 'external_scheduler',
      scheduledSlotUtc: SLOT,
      correlationId: 't37-20261217T040700Z',
      httpStatus: 200,
      workflowRunId: 98765,
      dispatchedAtUtc: '2026-12-17T04:07:05.000Z',
    });
    expect(calls.map((call) => call.url)).toEqual([
      'https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/runs?event=workflow_dispatch&branch=main&per_page=100',
      'https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/dispatches',
    ]);
    expect(calls[0]!.init?.method).toBe('GET');
    expect(calls[0]!.init?.headers).toMatchObject({
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${TOKEN}`,
      'X-GitHub-Api-Version': DISPATCHER_API_VERSION,
      'User-Agent': 'coffees-pos-qa-monitor-dispatcher',
    });
    expect(calls[0]!.init?.headers).not.toHaveProperty('Content-Type');
    expect(calls[1]!.init?.method).toBe('POST');
    expect(calls[1]!.init?.headers).toMatchObject({
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2026-03-10',
    });
    const body = JSON.parse(String(calls[1]!.init?.body)) as Record<string, unknown>;
    expect(body).toEqual({
      ref: 'main',
      inputs: {
        mode: 'live',
        dispatch_source: 'external_scheduler',
        scheduled_slot_utc: SLOT,
        correlation_id: 't37-20261217T040700Z',
        dispatched_at_utc: '2026-12-17T04:07:05.000Z',
      },
    });
    expect(logs.join('\n')).toContain('"outcome":"accepted"');
    expect(logs.join('\n')).not.toContain(TOKEN);
    expect(logs.join('\n')).not.toContain('hc-ping');
  });

  it('usa redirect manual en reconciliación y dispatch y mantiene el dispatch aceptado', async () => {
    const { calls, outcome } = await pureRun({
      responses: [
        jsonResponse({ workflow_runs: [] }),
        jsonResponse({ workflow_run_id: 12345 }, 200),
      ],
    });
    expect(outcome).toMatchObject({ outcome: 'accepted', code: 'DISPATCH_ACCEPTED' });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.init).toMatchObject({ method: 'GET', redirect: 'manual' });
    expect(calls[1]!.init).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(calls[0]!.init?.redirect).toBe('manual');
    expect(calls[1]!.init?.redirect).toBe('manual');
  });

  const redirectStatuses = [301, 302, 303, 307, 308] as const;
  const redirectLocations: Array<[string, string | undefined]> = [
    [
      'mismo dominio',
      'https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/t37-external-monitor.yml/runs?event=workflow_dispatch&branch=main&per_page=100',
    ],
    ['dominio externo', 'https://evil.example/redirect-target'],
    [
      'ruta distinta',
      'https://api.github.com/repos/AILC03/ProyectoCafeteria/actions/workflows/other-workflow.yml/runs',
    ],
    ['location ausente', undefined],
    ['location relativa', '/redirected-target'],
    ['location inválida', 'http://[::1'],
  ];
  const redirectMatrix = redirectStatuses.flatMap((status) =>
    redirectLocations.map(([label, location]) => ({ status, label, location })),
  );
  const responseForRedirect = (status: number, location: string | undefined): Response =>
    new Response(null, {
      status,
      ...(location !== undefined ? { headers: { Location: location } } : {}),
    });

  it.each(redirectMatrix)(
    'rechaza preflight $status ($label) sin seguir Location ni hacer POST',
    async ({ status, location }) => {
      const { calls, outcome, logs } = await pureRun({
        responses: [responseForRedirect(status, location)],
      });
      expect(calls).toHaveLength(1);
      expect(calls[0]!.init).toMatchObject({ method: 'GET', redirect: 'manual' });
      expect(outcome).toMatchObject({
        outcome: 'failed',
        code: 'PREFLIGHT_UNEXPECTED_STATUS',
        httpStatus: status,
      });
      expect('ambiguous' in outcome ? outcome.ambiguous : undefined).toBeUndefined();
      expect(logs.join('\n')).not.toContain(TOKEN);
    },
  );

  it.each(redirectMatrix)(
    'rechaza dispatch $status ($label) tras reconciliación sin seguir Location ni reintentar',
    async ({ status, location }) => {
      const { calls, outcome, logs } = await pureRun({
        responses: [jsonResponse({ workflow_runs: [] }), responseForRedirect(status, location)],
      });
      expect(calls).toHaveLength(2);
      expect(calls.map((call) => call.init?.method)).toEqual(['GET', 'POST']);
      expect(calls.every((call) => call.init?.redirect === 'manual')).toBe(true);
      expect(outcome).toMatchObject({
        outcome: 'failed',
        code: 'DISPATCH_UNEXPECTED_STATUS',
        httpStatus: status,
      });
      expect('ambiguous' in outcome ? outcome.ambiguous : undefined).toBeUndefined();
      expect(logs.join('\n')).not.toContain(TOKEN);
    },
  );

  it('cancela el cuerpo de una respuesta 3xx sin leerlo', async () => {
    let pulls = 0;
    let canceled = false;
    const stream = new ReadableStream(
      {
        pull() {
          pulls += 1;
        },
        cancel() {
          canceled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const response = new Response(stream, {
      status: 302,
      headers: { Location: 'https://evil.example/redirect-target' },
    });
    const { calls, outcome } = await pureRun({ responses: [response] });
    expect(calls).toHaveLength(1);
    expect(outcome).toMatchObject({
      outcome: 'failed',
      code: 'PREFLIGHT_UNEXPECTED_STATUS',
      httpStatus: 302,
    });
    expect(pulls).toBe(0);
    expect(canceled).toBe(true);
  });

  it('acepta HTTP 204 sin interpretarlo como éxito del monitor y no envía Healthchecks', async () => {
    const { calls, outcome, logs } = await pureRun({
      responses: [jsonResponse({ workflow_runs: [] }), new Response(null, { status: 204 })],
    });
    expect(calls).toHaveLength(2);
    expect(outcome).toMatchObject({
      outcome: 'accepted',
      code: 'DISPATCH_ACCEPTED',
      httpStatus: 204,
    });
    expect(calls.every((call) => call.url.startsWith('https://api.github.com/'))).toBe(true);
    expect(logs.join('\n')).not.toContain('HEALTHCHECKS');
    expect(logs.join('\n')).not.toContain('hc-ping.com');
  });

  it('rechaza cron inesperado, slot inválido y token ausente sin llamadas', async () => {
    const badCron = await pureRun({ cron: '*/30 * * * *' });
    expect(badCron.calls).toHaveLength(0);
    expect(badCron.outcome).toMatchObject({ outcome: 'failed', code: 'UNEXPECTED_CRON' });

    const badMinute = await pureRun({ scheduledTime: Date.parse('2026-12-17T04:00:00Z') });
    expect(badMinute.calls).toHaveLength(0);
    expect(badMinute.outcome).toMatchObject({ outcome: 'failed', code: 'INVALID_SCHEDULED_SLOT' });

    const badTimestamp = await pureRun({ scheduledTime: Number.NaN });
    expect(badTimestamp.calls).toHaveLength(0);
    expect(badTimestamp.outcome).toMatchObject({
      outcome: 'failed',
      code: 'INVALID_SCHEDULED_TIME',
    });

    const noToken = await pureRun({ env: {} });
    expect(noToken.calls).toHaveLength(0);
    expect(noToken.outcome).toMatchObject({ outcome: 'failed', code: 'TOKEN_MISSING' });

    const badToken = await pureRun({ env: { GITHUB_DISPATCH_TOKEN: 'token\ninjected' } });
    expect(badToken.calls).toHaveLength(0);
    expect(badToken.outcome).toMatchObject({ outcome: 'failed', code: 'TOKEN_MISSING' });
  });

  it('deduplica por título determinista del slot si el run ya existe', async () => {
    const existing = {
      id: 777,
      event: 'workflow_dispatch',
      head_branch: 'main',
      display_title: `T37 external monitor ${SLOT}`,
    };
    const { calls, outcome, logs } = await pureRun({
      responses: [jsonResponse({ workflow_runs: [existing] })],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init?.method).toBe('GET');
    expect(outcome).toMatchObject({
      outcome: 'deduplicated',
      code: 'DISPATCH_ALREADY_REQUESTED',
      existingRunId: 777,
    });
    expect(logs.join('\n')).toContain('"deduplicated":true');
    expect(logs.join('\n')).not.toContain(TOKEN);
  });

  it.each([
    [401, 'PREFLIGHT_UNAUTHORIZED'],
    [403, 'PREFLIGHT_FORBIDDEN'],
    [404, 'PREFLIGHT_NOT_FOUND'],
    [422, 'PREFLIGHT_UNPROCESSABLE'],
    [429, 'PREFLIGHT_RATE_LIMITED'],
    [500, 'PREFLIGHT_SERVER_ERROR'],
    [503, 'PREFLIGHT_SERVER_ERROR'],
    [418, 'PREFLIGHT_UNEXPECTED_STATUS'],
  ])('fail-closed si el preflight devuelve HTTP %i', async (status, code) => {
    const { calls, outcome } = await pureRun({
      responses: [new Response('error', { status })],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init?.method).toBe('GET');
    expect(outcome).toMatchObject({ outcome: 'failed', code, httpStatus: status });
  });

  it('fail-closed ante preflight inválido, red o timeout; sin POST', async () => {
    const invalid = await pureRun({ responses: [new Response('not-json', { status: 200 })] });
    expect(invalid.calls).toHaveLength(1);
    expect(invalid.outcome).toMatchObject({
      outcome: 'failed',
      code: 'PREFLIGHT_INVALID_RESPONSE',
    });

    const network = await pureRun({
      responses: [new Error(`network ${TOKEN}`)],
    });
    expect(network.calls).toHaveLength(1);
    expect(network.outcome).toMatchObject({ outcome: 'failed', code: 'PREFLIGHT_NETWORK_ERROR' });
    expect(network.logs.join('\n')).not.toContain(TOKEN);

    const timeout = await pureRun({
      responses: ['hang'],
      timeoutMs: 15,
    });
    expect(timeout.calls).toHaveLength(1);
    expect(timeout.outcome).toMatchObject({ outcome: 'failed', code: 'PREFLIGHT_TIMEOUT' });
  });

  it.each([
    [401, 'DISPATCH_UNAUTHORIZED', false],
    [403, 'DISPATCH_FORBIDDEN', false],
    [404, 'DISPATCH_NOT_FOUND', false],
    [422, 'DISPATCH_UNPROCESSABLE', false],
    [429, 'DISPATCH_RATE_LIMITED', false],
    [500, 'DISPATCH_SERVER_ERROR', true],
    [503, 'DISPATCH_SERVER_ERROR', true],
    [302, 'DISPATCH_UNEXPECTED_STATUS', false],
  ])('gestiona respuesta de dispatch HTTP %i sin reintentos', async (status, code, ambiguous) => {
    const { calls, outcome } = await pureRun({
      responses: [jsonResponse({ workflow_runs: [] }), new Response('error', { status })],
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]!.init?.method).toBe('POST');
    expect(outcome).toMatchObject({ outcome: 'failed', code, httpStatus: status });
    expect(Boolean('ambiguous' in outcome && outcome.ambiguous)).toBe(ambiguous);
  });

  it('marca timeout/red de dispatch como ambiguos, no reintenta y no filtra el token', async () => {
    for (const response of ['hang', new Error(`secret ${TOKEN}`)] as const) {
      const { calls, outcome, logs } = await pureRun({
        responses: [jsonResponse({ workflow_runs: [] }), response],
        timeoutMs: 15,
      });
      expect(calls).toHaveLength(2);
      expect(calls.filter((call) => call.init?.method === 'POST')).toHaveLength(1);
      expect(outcome).toMatchObject({
        outcome: 'failed',
        ambiguous: true,
      });
      expect(logs.join('\n')).not.toContain(TOKEN);
      expect(logs.join('\n')).not.toContain('secret');
    }
  });

  it('el handler público no lanza y no reintenta fallos inesperados', async () => {
    const logs: string[] = [];
    const originalLog = console.log;
    console.log = (value?: unknown) => {
      logs.push(String(value));
    };
    try {
      const badController = {
        get cron(): string {
          throw new Error('boom');
        },
        scheduledTime: SLOT_MS,
      };
      await expect(worker.scheduled(badController, {})).resolves.toBeUndefined();
      await expect(
        worker.scheduled({ cron: '*/30 * * * *', scheduledTime: SLOT_MS }, {}),
      ).resolves.toBeUndefined();
    } finally {
      console.log = originalLog;
    }
    expect(logs.join('\n')).toContain('DISPATCHER_UNHANDLED_ERROR');
    expect(logs.join('\n')).toContain('UNEXPECTED_CRON');
  });

  it('conserva el slot determinista aunque cambie la hora real de ejecución', async () => {
    const first = await pureRun({
      now: new Date('2026-12-17T04:07:05.000Z'),
      responses: [jsonResponse({ workflow_runs: [] }), new Response(null, { status: 204 })],
    });
    const second = await pureRun({
      now: new Date('2026-12-17T04:08:30.000Z'),
      responses: [jsonResponse({ workflow_runs: [] }), new Response(null, { status: 204 })],
    });
    const body = (result: { calls: Call[] }): unknown =>
      JSON.parse(String(result.calls[1]!.init?.body));
    expect(body(first)).toMatchObject({
      inputs: {
        scheduled_slot_utc: SLOT,
        correlation_id: 't37-20261217T040700Z',
      },
    });
    expect(body(second)).toMatchObject({
      inputs: {
        scheduled_slot_utc: SLOT,
        correlation_id: 't37-20261217T040700Z',
        dispatched_at_utc: '2026-12-17T04:08:30.000Z',
      },
    });
    expect(buildWorkflowRunsUrl()).toContain('/AILC03/ProyectoCafeteria/');
    expect(buildDispatchUrl()).toContain('/actions/workflows/t37-external-monitor.yml/dispatches');
  });

  it('parsea y rechaza slots con formato o minuto no permitido', () => {
    expect(parseScheduledSlotUtc(SLOT)).toMatchObject({
      ok: true,
      slot: { minute: 7, correlationId: 't37-20261217T040700Z' },
    });
    expect(parseScheduledSlotUtc('2026-12-17T04:37:00Z')).toMatchObject({
      ok: true,
      slot: { minute: 37, correlationId: 't37-20261217T043700Z' },
    });
    expect(parseScheduledSlotUtc('2026-12-17T04:30:00Z')).toEqual({
      ok: false,
      code: 'INVALID_SCHEDULED_SLOT',
    });
    expect(parseScheduledSlotUtc('2026-02-30T04:07:00Z')).toEqual({
      ok: false,
      code: 'INVALID_SCHEDULED_SLOT',
    });
    expect(resolveScheduledSlot(SLOT_MS + 1000)).toMatchObject({
      ok: true,
      slot: { slotUtc: SLOT, correlationId: 't37-20261217T040700Z' },
    });
  });
});

describe('T37-C5-CORR-5C5-CORR-01 normalización de scheduledTime', () => {
  const OBSERVED_MS = 1797572233000;
  const OBSERVED_SLOT = '2026-12-18T05:37:00Z';
  const OBSERVED_CORRELATION = 't37-20261218T053700Z';

  it('acepta el timestamp real observado y lo normaliza al inicio de su minuto', () => {
    expect(resolveScheduledSlot(OBSERVED_MS)).toEqual({
      ok: true,
      slot: {
        slotUtc: OBSERVED_SLOT,
        correlationId: OBSERVED_CORRELATION,
        displayTitle: `T37 external monitor ${OBSERVED_SLOT}`,
        minute: 37,
      },
    });
  });

  it.each([
    ['2026-12-18T05:07:00.000Z', '2026-12-18T05:07:00Z'],
    ['2026-12-18T05:07:13.000Z', '2026-12-18T05:07:00Z'],
    ['2026-12-18T05:07:14.000Z', '2026-12-18T05:07:00Z'],
    ['2026-12-18T05:07:59.999Z', '2026-12-18T05:07:00Z'],
    ['2026-12-18T05:37:00.000Z', '2026-12-18T05:37:00Z'],
    ['2026-12-18T05:37:13.000Z', '2026-12-18T05:37:00Z'],
    ['2026-12-18T05:37:14.000Z', '2026-12-18T05:37:00Z'],
    ['2026-12-18T05:37:59.999Z', '2026-12-18T05:37:00Z'],
    ['2026-12-18T00:07:14.000Z', '2026-12-18T00:07:00Z'],
    ['2026-12-18T23:37:59.999Z', '2026-12-18T23:37:00Z'],
    ['2026-11-30T23:37:59.999Z', '2026-11-30T23:37:00Z'],
    ['2026-12-31T23:37:59.999Z', '2026-12-31T23:37:00Z'],
    ['2027-01-01T00:07:14.000Z', '2027-01-01T00:07:00Z'],
    ['2024-02-29T23:37:59.999Z', '2024-02-29T23:37:00Z'],
  ])('normaliza timestamp válido %s sin redondear al slot vecino', (input, expected) => {
    const result = resolveScheduledSlot(Date.parse(input));
    expect(result).toEqual({
      ok: true,
      slot: {
        slotUtc: expected,
        correlationId: `t37-${expected.replace(/[-:]/g, '')}`,
        displayTitle: `T37 external monitor ${expected}`,
        minute: Number(expected.slice(14, 16)),
      },
    });
  });

  it.each([
    ['2026-12-18T05:06:59.999Z'],
    ['2026-12-18T05:08:00.000Z'],
    ['2026-12-18T05:36:59.999Z'],
    ['2026-12-18T05:38:00.000Z'],
    ['2026-12-18T05:00:00.000Z'],
    ['2026-12-18T05:30:00.000Z'],
  ])('rechaza minuto no programado %s sin convertirlo en minuto válido', (input) => {
    expect(resolveScheduledSlot(Date.parse(input))).toEqual({
      ok: false,
      code: 'INVALID_SCHEDULED_SLOT',
    });
  });

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['negativo -1', -1],
    ['negativo -60000', -60_000],
    ['fecha fuera de rango', 8_640_000_000_000_001],
    ['MAX_SAFE_INTEGER', Number.MAX_SAFE_INTEGER],
    ['no entero', OBSERVED_MS + 0.5],
    ['string', String(OBSERVED_MS)],
    ['null', null],
    ['undefined', undefined],
    ['objeto', {}],
    ['array', []],
  ])('rechaza timestamp inválido (%s) antes de cualquier solicitud', (_label, value) => {
    expect(resolveScheduledSlot(value as number)).toEqual({
      ok: false,
      code: 'INVALID_SCHEDULED_TIME',
    });
  });

  it('mantiene el mismo slot, correlación, display title y clave de deduplicación dentro del minuto', () => {
    const timestamps = [
      '2026-12-18T05:37:00.000Z',
      '2026-12-18T05:37:13.000Z',
      '2026-12-18T05:37:14.000Z',
      '2026-12-18T05:37:59.999Z',
    ].map((value) => resolveScheduledSlot(Date.parse(value)));
    for (const resolved of timestamps) {
      expect(resolved).toEqual({
        ok: true,
        slot: {
          slotUtc: OBSERVED_SLOT,
          correlationId: OBSERVED_CORRELATION,
          displayTitle: `T37 external monitor ${OBSERVED_SLOT}`,
          minute: 37,
        },
      });
    }
    const otherSlot = resolveScheduledSlot(Date.parse('2026-12-18T05:07:59.999Z'));
    expect(otherSlot).toMatchObject({
      ok: true,
      slot: {
        slotUtc: '2026-12-18T05:07:00Z',
        correlationId: 't37-20261218T050700Z',
        displayTitle: 'T37 external monitor 2026-12-18T05:07:00Z',
      },
    });
    expect(timestamps[0]).not.toEqual(otherSlot);
  });

  it('dispatchea el evento real normalizado y registra el timestamp original separado del slot', async () => {
    const { calls, outcome, logs } = await pureRun({
      scheduledTime: OBSERVED_MS,
      now: new Date('2026-12-18T05:37:14.000Z'),
      responses: [jsonResponse({ workflow_runs: [] }), jsonResponse({ workflow_run_id: 555 }, 200)],
    });
    expect(outcome).toMatchObject({
      outcome: 'accepted',
      code: 'DISPATCH_ACCEPTED',
      scheduledSlotUtc: OBSERVED_SLOT,
      correlationId: OBSERVED_CORRELATION,
      dispatchedAtUtc: '2026-12-18T05:37:14.000Z',
      workflowRunId: 555,
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.init?.method).toBe('GET');
    expect(calls[1]!.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[1]!.init?.body))).toMatchObject({
      ref: 'main',
      inputs: {
        mode: 'live',
        dispatch_source: 'external_scheduler',
        scheduled_slot_utc: OBSERVED_SLOT,
        correlation_id: OBSERVED_CORRELATION,
        dispatched_at_utc: '2026-12-18T05:37:14.000Z',
      },
    });
    const logEntry = JSON.parse(logs[0]!) as Record<string, unknown>;
    expect(logEntry).toMatchObject({
      event: 't37_monitor_dispatch',
      outcome: 'accepted',
      scheduled_slot_utc: OBSERVED_SLOT,
      correlation_id: OBSERVED_CORRELATION,
      scheduled_time_ms: OBSERVED_MS,
      scheduled_time_utc: '2026-12-18T05:37:13.000Z',
    });
    expect(logs.join('\n')).not.toContain(TOKEN);
  });

  it('deduplica si ya existe un run con el título del slot normalizado', async () => {
    const existing = {
      id: 888,
      event: 'workflow_dispatch',
      head_branch: 'main',
      display_title: `T37 external monitor ${OBSERVED_SLOT}`,
    };
    const { calls, outcome, logs } = await pureRun({
      scheduledTime: OBSERVED_MS,
      now: new Date('2026-12-18T05:37:14.000Z'),
      responses: [jsonResponse({ workflow_runs: [existing] })],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init?.method).toBe('GET');
    expect(outcome).toMatchObject({
      outcome: 'deduplicated',
      code: 'DISPATCH_ALREADY_REQUESTED',
      existingRunId: 888,
      scheduledSlotUtc: OBSERVED_SLOT,
      correlationId: OBSERVED_CORRELATION,
    });
    expect(logs.join('\n')).toContain('"deduplicated":true');
    expect(logs.join('\n')).not.toContain(TOKEN);
  });

  it('respeta la tolerancia futura y la antigüedad máxima de 25 minutos', () => {
    const baseEnv: Record<string, string | undefined> = {
      T37_MONITOR_DISPATCH_SOURCE: 'external_scheduler',
      T37_GITHUB_REF: 'refs/heads/main',
      T37_MONITOR_LIVE_ENABLED: 'true',
      T37_MONITOR_ENABLED: 'true',
      T37_SCHEDULED_SLOT_UTC: OBSERVED_SLOT,
      T37_CORRELATION_ID: OBSERVED_CORRELATION,
      T37_DISPATCHED_AT_UTC: '2026-12-18T05:37:13.500Z',
    };
    const checkAt = (nowIso: string, overrides: Record<string, string | undefined> = {}) =>
      validateExternalDispatch({ ...baseEnv, ...overrides }, new Date(nowIso));

    expect(checkAt('2026-12-18T05:37:14.000Z')).toMatchObject({
      ok: true,
      context: {
        scheduledSlotUtc: OBSERVED_SLOT,
        correlationId: OBSERVED_CORRELATION,
        dispatchedAtUtc: '2026-12-18T05:37:13.500Z',
      },
    });
    expect(checkAt('2026-12-18T06:02:00.000Z')).toMatchObject({ ok: true });
    expect(checkAt('2026-12-18T06:02:00.001Z')).toEqual({
      ok: false,
      code: 'DISPATCH_SLOT_STALE',
    });
    expect(
      checkAt('2026-12-18T05:36:00.000Z', {
        T37_DISPATCHED_AT_UTC: '2026-12-18T05:36:30.000Z',
      }),
    ).toMatchObject({ ok: true });
    expect(
      checkAt('2026-12-18T05:35:59.999Z', {
        T37_DISPATCHED_AT_UTC: '2026-12-18T05:36:30.000Z',
      }),
    ).toEqual({ ok: false, code: 'DISPATCH_SLOT_IN_FUTURE' });
    expect(
      checkAt('2026-12-18T05:37:14.000Z', {
        T37_DISPATCHED_AT_UTC: '2026-12-18T05:35:59.999Z',
      }),
    ).toEqual({ ok: false, code: 'DISPATCH_TIMESTAMP_OUT_OF_RANGE' });
    expect(
      checkAt('2026-12-18T05:37:14.000Z', {
        T37_DISPATCHED_AT_UTC: '2026-12-18T05:38:15.000Z',
      }),
    ).toEqual({ ok: false, code: 'DISPATCH_TIMESTAMP_OUT_OF_RANGE' });
  });

  it('la metadata generada desde el slot normalizado es aceptada por el contrato del workflow', () => {
    const resolved = resolveScheduledSlot(OBSERVED_MS);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    const dispatchedAt = '2026-12-18T05:37:13.500Z';
    const payload = buildDispatchPayload(resolved.slot, dispatchedAt);
    const validation = validateExternalDispatch(
      {
        T37_MONITOR_DISPATCH_SOURCE: payload.inputs.dispatch_source,
        T37_GITHUB_REF: 'refs/heads/main',
        T37_MONITOR_LIVE_ENABLED: 'true',
        T37_MONITOR_ENABLED: 'true',
        T37_SCHEDULED_SLOT_UTC: payload.inputs.scheduled_slot_utc,
        T37_CORRELATION_ID: payload.inputs.correlation_id,
        T37_DISPATCHED_AT_UTC: payload.inputs.dispatched_at_utc,
      },
      new Date('2026-12-18T05:37:14.000Z'),
    );
    expect(payload).toEqual({
      ref: 'main',
      inputs: {
        mode: 'live',
        dispatch_source: 'external_scheduler',
        scheduled_slot_utc: OBSERVED_SLOT,
        correlation_id: OBSERVED_CORRELATION,
        dispatched_at_utc: dispatchedAt,
      },
    });
    expect(validation).toEqual({
      ok: true,
      context: {
        triggerSource: 'external_scheduler',
        scheduledSlotUtc: OBSERVED_SLOT,
        correlationId: OBSERVED_CORRELATION,
        dispatchedAtUtc: dispatchedAt,
      },
    });
  });
});

describe('T37-C5-CORR-5B preflight del workflow y contexto del monitor', () => {
  const baseEnv: Record<string, string | undefined> = {
    T37_MONITOR_DISPATCH_SOURCE: 'external_scheduler',
    T37_GITHUB_REF: 'refs/heads/main',
    T37_MONITOR_LIVE_ENABLED: 'true',
    T37_MONITOR_ENABLED: 'true',
    T37_SCHEDULED_SLOT_UTC: SLOT,
    T37_CORRELATION_ID: 't37-20261217T040700Z',
    T37_DISPATCHED_AT_UTC: '2026-12-17T04:07:02.000Z',
  };
  const at = (iso: string): Date => new Date(iso);
  const check = (
    overrides: Record<string, string | undefined> = {},
    now = at('2026-12-17T04:07:03.000Z'),
  ): ExternalDispatchValidation => validateExternalDispatch({ ...baseEnv, ...overrides }, now);

  it('acepta únicamente origen main, gates activos, slot :07/:37 y edades acotadas', () => {
    expect(check()).toMatchObject({
      ok: true,
      context: {
        triggerSource: 'external_scheduler',
        scheduledSlotUtc: SLOT,
        correlationId: 't37-20261217T040700Z',
        dispatchedAtUtc: '2026-12-17T04:07:02.000Z',
      },
    });
    expect(
      check(
        {
          T37_SCHEDULED_SLOT_UTC: '2026-12-17T04:37:00Z',
          T37_CORRELATION_ID: 't37-20261217T043700Z',
          T37_DISPATCHED_AT_UTC: '2026-12-17T04:37:01.000Z',
        },
        at('2026-12-17T04:37:02.000Z'),
      ),
    ).toMatchObject({ ok: true });
    expect(check({}, at('2026-12-17T04:32:00.000Z'))).toMatchObject({ ok: true });
    expect(check({}, at('2026-12-17T04:32:00.001Z'))).toEqual({
      ok: false,
      code: 'DISPATCH_SLOT_STALE',
    });
  });

  it.each([
    [{ T37_MONITOR_DISPATCH_SOURCE: 'manual' }, 'DISPATCH_SOURCE_UNEXPECTED'],
    [{ T37_GITHUB_REF: 'refs/heads/dev' }, 'DISPATCH_REF_UNEXPECTED'],
    [{ T37_MONITOR_LIVE_ENABLED: 'false' }, 'DISPATCH_LIVE_GATE_DISABLED'],
    [{ T37_MONITOR_ENABLED: 'false' }, 'DISPATCH_MONITOR_GATE_DISABLED'],
    [{ T37_SCHEDULED_SLOT_UTC: '2026-12-17T04:30:00Z' }, 'DISPATCH_SLOT_INVALID'],
    [{ T37_CORRELATION_ID: 't37-otro' }, 'DISPATCH_CORRELATION_INVALID'],
    [{ T37_DISPATCHED_AT_UTC: '2026-12-17T04:07:02Z' }, 'DISPATCH_TIMESTAMP_INVALID'],
    [{ T37_DISPATCHED_AT_UTC: '2026-12-17T03:00:00.000Z' }, 'DISPATCH_TIMESTAMP_OUT_OF_RANGE'],
  ])('rechaza metadatos inválidos: %j', (overrides, code) => {
    expect(check(overrides)).toEqual({ ok: false, code });
  });

  it('rechaza slot futuro o demasiado viejo y no registra contexto inválido como confiable', () => {
    expect(check({}, at('2026-12-17T04:05:59.000Z'))).toEqual({
      ok: false,
      code: 'DISPATCH_SLOT_IN_FUTURE',
    });
    expect(check()).toMatchObject({ ok: true });
    expect(
      readMonitorDispatchContext({
        T37_MONITOR_DISPATCH_SOURCE: 'external_scheduler',
        T37_MONITOR_SCHEDULED_SLOT_UTC: SLOT,
        T37_MONITOR_CORRELATION_ID: 't37-20261217T040700Z',
      }),
    ).toEqual({
      source: 'external_scheduler',
      scheduledSlotUtc: SLOT,
      correlationId: 't37-20261217T040700Z',
    });
    expect(
      readMonitorDispatchContext({
        T37_MONITOR_DISPATCH_SOURCE: 'external_scheduler',
        T37_MONITOR_SCHEDULED_SLOT_UTC: `${SLOT}\n::error::forged`,
        T37_MONITOR_CORRELATION_ID: TOKEN,
      }),
    ).toEqual({ source: 'external_scheduler', contextValid: false });
    expect(readMonitorDispatchContext({})).toEqual({ source: 'manual' });
  });
});
