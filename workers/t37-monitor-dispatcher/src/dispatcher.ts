/**
 * T37-C5-CORR-5B — dispatcher independiente de solo programación.
 *
 * Este módulo no importa APIs de Node.js ni módulos de aplicación. Su única
 * responsabilidad es solicitar a la API oficial de GitHub Actions la ejecución
 * del workflow T37 fijado en constantes, usando un token de mínimo privilegio.
 * No envía señales a Healthchecks.io ni interpreta HTTP 2xx como éxito del
 * monitor: solo confirma aceptación de la solicitud de dispatch.
 */

export const DISPATCHER_TRIGGER_SOURCE = "external_scheduler" as const;
export const DISPATCHER_CRON = "7,37 * * * *" as const;
export const DISPATCHER_OWNER = "AILC03" as const;
export const DISPATCHER_REPO = "ProyectoCafeteria" as const;
export const DISPATCHER_WORKFLOW_FILE = "t37-external-monitor.yml" as const;
export const DISPATCHER_WORKFLOW_REF = "main" as const;
export const DISPATCHER_WORKFLOW_NAME = "T37 external monitor" as const;
export const DISPATCHER_API_VERSION = "2026-03-10" as const;
export const DISPATCHER_API_BASE = "https://api.github.com" as const;
export const DISPATCHER_TIMEOUT_MS = 10_000;

export type DispatcherEnv = {
  GITHUB_DISPATCH_TOKEN?: string;
};

export type ScheduledControllerLike = {
  cron: string;
  scheduledTime: number;
};

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type DispatchLog = (entry: Record<string, unknown>) => void;

export type ScheduledSlot = {
  slotUtc: string;
  correlationId: string;
  displayTitle: string;
  minute: 7 | 37;
};

export type DispatchOutcome =
  | {
      outcome: "accepted";
      code: "DISPATCH_ACCEPTED";
      triggerSource: typeof DISPATCHER_TRIGGER_SOURCE;
      scheduledSlotUtc: string;
      correlationId: string;
      httpStatus: 200 | 204;
      workflowRunId?: number;
      dispatchedAtUtc: string;
    }
  | {
      outcome: "deduplicated";
      code: "DISPATCH_ALREADY_REQUESTED";
      triggerSource: typeof DISPATCHER_TRIGGER_SOURCE;
      scheduledSlotUtc: string;
      correlationId: string;
      existingRunId?: number;
      httpStatus: 200;
    }
  | {
      outcome: "failed";
      code: string;
      httpStatus?: number;
      ambiguous?: boolean;
      triggerSource?: typeof DISPATCHER_TRIGGER_SOURCE;
      scheduledSlotUtc?: string;
      correlationId?: string;
    };

export type RunScheduledDispatchOptions = {
  controller: ScheduledControllerLike;
  env: DispatcherEnv;
  now?: () => Date;
  fetchImpl?: FetchLike;
  log?: DispatchLog;
  timeoutMs?: number;
};

const SLOT_UTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):00Z$/;
const DISPATCHED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

class DispatcherFetchTimeout extends Error {
  constructor(readonly timeoutCode: string) {
    super(timeoutCode);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeRunId(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

export function parseScheduledSlotUtc(
  value: string | null | undefined,
): { ok: true; slot: ScheduledSlot } | { ok: false; code: string } {
  if (typeof value !== "string")
    return { ok: false, code: "INVALID_SCHEDULED_SLOT" };
  const match = SLOT_UTC_PATTERN.exec(value);
  if (!match) return { ok: false, code: "INVALID_SCHEDULED_SLOT" };
  const minute = Number(match[5]);
  if (minute !== 7 && minute !== 37)
    return { ok: false, code: "INVALID_SCHEDULED_SLOT" };
  const millis = Date.parse(value);
  if (!Number.isFinite(millis))
    return { ok: false, code: "INVALID_SCHEDULED_SLOT" };
  if (new Date(millis).toISOString().replace(".000Z", "Z") !== value) {
    return { ok: false, code: "INVALID_SCHEDULED_SLOT" };
  }
  return {
    ok: true,
    slot: {
      slotUtc: value,
      correlationId: `t37-${value.replace(/[-:]/g, "")}`,
      displayTitle: `${DISPATCHER_WORKFLOW_NAME} ${value}`,
      minute,
    },
  };
}

export function resolveScheduledSlot(
  scheduledTime: number,
): { ok: true; slot: ScheduledSlot } | { ok: false; code: string } {
  if (
    !Number.isSafeInteger(scheduledTime) ||
    scheduledTime < 0
  ) {
    return { ok: false, code: "INVALID_SCHEDULED_TIME" };
  }
  const date = new Date(scheduledTime);
  if (
    !Number.isFinite(date.getTime()) ||
    date.getTime() !== scheduledTime
  ) {
    return { ok: false, code: "INVALID_SCHEDULED_TIME" };
  }
  // Cloudflare puede entregar scheduledTime con los segundos reales del
  // disparo dentro del minuto programado. Se trunca al inicio del mismo
  // minuto UTC; nunca se redondea al slot más cercano ni se corrige el minuto.
  const normalizedMs = Math.floor(scheduledTime / 60_000) * 60_000;
  const normalizedDate = new Date(normalizedMs);
  if (!Number.isFinite(normalizedDate.getTime())) {
    return { ok: false, code: "INVALID_SCHEDULED_TIME" };
  }
  return parseScheduledSlotUtc(normalizedDate.toISOString().replace(".000Z", "Z"));
}

export function buildDispatchPayload(
  slot: ScheduledSlot,
  dispatchedAtUtc: string,
): {
  ref: typeof DISPATCHER_WORKFLOW_REF;
  inputs: {
    mode: "live";
    dispatch_source: typeof DISPATCHER_TRIGGER_SOURCE;
    scheduled_slot_utc: string;
    correlation_id: string;
    dispatched_at_utc: string;
  };
} {
  return {
    ref: DISPATCHER_WORKFLOW_REF,
    inputs: {
      mode: "live",
      dispatch_source: DISPATCHER_TRIGGER_SOURCE,
      scheduled_slot_utc: slot.slotUtc,
      correlation_id: slot.correlationId,
      dispatched_at_utc: dispatchedAtUtc,
    },
  };
}

export function buildWorkflowRunsUrl(): string {
  return (
    `${DISPATCHER_API_BASE}/repos/${DISPATCHER_OWNER}/${DISPATCHER_REPO}` +
    `/actions/workflows/${DISPATCHER_WORKFLOW_FILE}/runs` +
    "?event=workflow_dispatch&branch=main&per_page=100"
  );
}

export function buildDispatchUrl(): string {
  return (
    `${DISPATCHER_API_BASE}/repos/${DISPATCHER_OWNER}/${DISPATCHER_REPO}` +
    `/actions/workflows/${DISPATCHER_WORKFLOW_FILE}/dispatches`
  );
}

function buildApiHeaders(
  token: string,
  includeContentType: boolean,
): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": DISPATCHER_API_VERSION,
    "User-Agent": "coffees-pos-qa-monitor-dispatcher",
    ...(includeContentType ? { "Content-Type": "application/json" } : {}),
  };
}

function httpFailureCode(
  prefix: "PREFLIGHT" | "DISPATCH",
  status: number,
): string {
  if (status === 401) return `${prefix}_UNAUTHORIZED`;
  if (status === 403) return `${prefix}_FORBIDDEN`;
  if (status === 404) return `${prefix}_NOT_FOUND`;
  if (status === 422) return `${prefix}_UNPROCESSABLE`;
  if (status === 429) return `${prefix}_RATE_LIMITED`;
  if (status >= 500 && status <= 599) return `${prefix}_SERVER_ERROR`;
  return `${prefix}_UNEXPECTED_STATUS`;
}

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  timeoutCode: string,
): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new DispatcherFetchTimeout(timeoutCode));
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      fetchImpl(url, {
        ...init,
        signal: controller.signal,
        // "manual" es compatible con compatibility_date 2026-12-17 sin el
        // flag fetch_redirect_error; las respuestas 3xx se rechazan por los
        // gates de status existentes sin seguirlas ni leer su cuerpo.
        redirect: "manual",
        cache: "no-store",
      }),
      timeout,
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function cancelBody(response: Response): Promise<void> {
  try {
    const cancel = response.body?.cancel;
    if (cancel) await cancel.call(response.body);
  } catch {
    // El cuerpo de error no se necesita; nunca se registra su contenido.
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

export async function runScheduledDispatch(
  options: RunScheduledDispatchOptions,
): Promise<DispatchOutcome> {
  const now = options.now ?? (() => new Date());
  const log =
    options.log ??
    ((entry: Record<string, unknown>) => console.log(JSON.stringify(entry)));
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
      ? Math.min(60_000, Math.floor(options.timeoutMs!))
      : DISPATCHER_TIMEOUT_MS;

  const finish = (
    outcome: DispatchOutcome,
    extra: Record<string, unknown> = {},
  ): DispatchOutcome => {
    try {
      log({
        event: "t37_monitor_dispatch",
        at: now().toISOString(),
        trigger_source: DISPATCHER_TRIGGER_SOURCE,
        ...extra,
        outcome: outcome.outcome,
        code: outcome.code,
        ...("httpStatus" in outcome && outcome.httpStatus !== undefined
          ? { http_status: outcome.httpStatus }
          : {}),
        ...("ambiguous" in outcome && outcome.ambiguous === true
          ? { ambiguous: true }
          : {}),
      });
    } catch {
      // Un fallo de logging no debe provocar un reintento del handler.
    }
    return outcome;
  };

  if (options.controller.cron !== DISPATCHER_CRON) {
    return finish({ outcome: "failed", code: "UNEXPECTED_CRON" });
  }

  const slotResult = resolveScheduledSlot(options.controller.scheduledTime);
  if (!slotResult.ok) {
    return finish({ outcome: "failed", code: slotResult.code });
  }
  const slot = slotResult.slot;
  const observedScheduledTime = new Date(options.controller.scheduledTime);
  const logContext = {
    scheduled_slot_utc: slot.slotUtc,
    correlation_id: slot.correlationId,
    scheduled_time_ms: options.controller.scheduledTime,
    scheduled_time_utc: observedScheduledTime.toISOString(),
  };

  const token = options.env.GITHUB_DISPATCH_TOKEN?.trim();
  if (!token || /[\r\n]/.test(token)) {
    return finish({ outcome: "failed", code: "TOKEN_MISSING" }, logContext);
  }

  const dispatchedAtDate = now();
  const dispatchedAtUtc = dispatchedAtDate.toISOString();
  if (!DISPATCHED_AT_PATTERN.test(dispatchedAtUtc)) {
    return finish(
      { outcome: "failed", code: "INVALID_DISPATCH_TIME" },
      logContext,
    );
  }

  // Reconciliación previa de solo lectura: si ya existe un run con el título
  // determinista del slot, no se vuelve a solicitar el dispatch. Un fallo en
  // esta comprobación es fail-closed para no duplicar solicitudes.
  let preflightResponse: Response;
  try {
    preflightResponse = await fetchWithTimeout(
      fetchImpl,
      buildWorkflowRunsUrl(),
      {
        method: "GET",
        headers: buildApiHeaders(token, false),
      },
      timeoutMs,
      "PREFLIGHT_TIMEOUT",
    );
  } catch (error) {
    return finish(
      {
        outcome: "failed",
        code:
          error instanceof DispatcherFetchTimeout
            ? "PREFLIGHT_TIMEOUT"
            : "PREFLIGHT_NETWORK_ERROR",
        ambiguous: true,
      },
      logContext,
    );
  }

  if (preflightResponse.status !== 200) {
    const status = preflightResponse.status;
    await cancelBody(preflightResponse);
    return finish(
      {
        outcome: "failed",
        code: httpFailureCode("PREFLIGHT", status),
        httpStatus: status,
      },
      logContext,
    );
  }

  const preflightJson = await readJson(preflightResponse);
  if (!isRecord(preflightJson) || !Array.isArray(preflightJson.workflow_runs)) {
    return finish(
      { outcome: "failed", code: "PREFLIGHT_INVALID_RESPONSE" },
      logContext,
    );
  }

  const existing = preflightJson.workflow_runs.find(
    (run) =>
      isRecord(run) &&
      run.event === "workflow_dispatch" &&
      run.head_branch === DISPATCHER_WORKFLOW_REF &&
      run.display_title === slot.displayTitle,
  );
  if (existing && isRecord(existing)) {
    const existingRunId = safeRunId(existing.id);
    return finish(
      {
        outcome: "deduplicated",
        code: "DISPATCH_ALREADY_REQUESTED",
        triggerSource: DISPATCHER_TRIGGER_SOURCE,
        scheduledSlotUtc: slot.slotUtc,
        correlationId: slot.correlationId,
        httpStatus: 200,
        ...(existingRunId !== undefined ? { existingRunId } : {}),
      },
      {
        ...logContext,
        deduplicated: true,
        ...(existingRunId !== undefined
          ? { existing_run_id: existingRunId }
          : {}),
      },
    );
  }

  const payload = buildDispatchPayload(slot, dispatchedAtUtc);
  let dispatchResponse: Response;
  try {
    dispatchResponse = await fetchWithTimeout(
      fetchImpl,
      buildDispatchUrl(),
      {
        method: "POST",
        headers: buildApiHeaders(token, true),
        body: JSON.stringify(payload),
      },
      timeoutMs,
      "DISPATCH_TIMEOUT",
    );
  } catch (error) {
    const timeout = error instanceof DispatcherFetchTimeout;
    return finish(
      {
        outcome: "failed",
        code: timeout
          ? "DISPATCH_AMBIGUOUS_TIMEOUT"
          : "DISPATCH_AMBIGUOUS_NETWORK_ERROR",
        ambiguous: true,
      },
      { ...logContext, dispatched_at_utc: dispatchedAtUtc },
    );
  }

  if (dispatchResponse.status === 204) {
    await cancelBody(dispatchResponse);
    return finish(
      {
        outcome: "accepted",
        code: "DISPATCH_ACCEPTED",
        triggerSource: DISPATCHER_TRIGGER_SOURCE,
        scheduledSlotUtc: slot.slotUtc,
        correlationId: slot.correlationId,
        httpStatus: 204,
        dispatchedAtUtc,
      },
      {
        ...logContext,
        dispatched_at_utc: dispatchedAtUtc,
        post_accepted: true,
      },
    );
  }

  if (dispatchResponse.status === 200) {
    const body = await readJson(dispatchResponse);
    const workflowRunId =
      isRecord(body) && safeRunId(body.workflow_run_id) !== undefined
        ? safeRunId(body.workflow_run_id)
        : undefined;
    return finish(
      {
        outcome: "accepted",
        code: "DISPATCH_ACCEPTED",
        triggerSource: DISPATCHER_TRIGGER_SOURCE,
        scheduledSlotUtc: slot.slotUtc,
        correlationId: slot.correlationId,
        httpStatus: 200,
        dispatchedAtUtc,
        ...(workflowRunId !== undefined ? { workflowRunId } : {}),
      },
      {
        ...logContext,
        dispatched_at_utc: dispatchedAtUtc,
        post_accepted: true,
        ...(workflowRunId !== undefined
          ? { workflow_run_id: workflowRunId }
          : {}),
      },
    );
  }

  const status = dispatchResponse.status;
  await cancelBody(dispatchResponse);
  const ambiguous = status >= 500 && status <= 599;
  return finish(
    {
      outcome: "failed",
      code: httpFailureCode("DISPATCH", status),
      httpStatus: status,
      ...(ambiguous ? { ambiguous: true } : {}),
    },
    {
      ...logContext,
      dispatched_at_utc: dispatchedAtUtc,
      ...(ambiguous ? { ambiguous: true } : {}),
    },
  );
}
