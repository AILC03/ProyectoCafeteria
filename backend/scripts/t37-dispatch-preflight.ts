/**
 * T37-C5-CORR-5B — validación de metadatos del dispatch externo antes de que
 * el job live use el Environment qa-monitor o ejecute el monitor.
 *
 * El origen y el slot declarados por inputs NO son una prueba criptográfica de
 * identidad: la autorización real depende de GitHub Actions, de la rama main,
 * de las variables de repositorio y del Environment protegido qa-monitor. Esta
 * validación rechaza metadatos incompletos, destinos inesperados o slots
 * viejos/futuros para no ejecutar señales de monitor fuera de la ventana.
 */
import { parseScheduledSlotUtc } from '../../workers/t37-monitor-dispatcher/src/dispatcher.js';

export const DISPATCH_MAX_SLOT_AGE_MS = 25 * 60_000;
export const DISPATCH_MAX_FUTURE_SKEW_MS = 60_000;
const DISPATCHED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export type ExternalDispatchContext = {
  triggerSource: 'external_scheduler';
  scheduledSlotUtc: string;
  correlationId: string;
  dispatchedAtUtc: string;
};

export type ExternalDispatchValidation =
  { ok: true; context: ExternalDispatchContext } | { ok: false; code: string };

export function validateExternalDispatch(
  env: Record<string, string | undefined>,
  now: Date = new Date(),
): ExternalDispatchValidation {
  if (env.T37_MONITOR_DISPATCH_SOURCE !== 'external_scheduler') {
    return { ok: false, code: 'DISPATCH_SOURCE_UNEXPECTED' };
  }
  if (env.T37_GITHUB_REF !== 'refs/heads/main') {
    return { ok: false, code: 'DISPATCH_REF_UNEXPECTED' };
  }
  if (env.T37_MONITOR_LIVE_ENABLED !== 'true') {
    return { ok: false, code: 'DISPATCH_LIVE_GATE_DISABLED' };
  }
  if (env.T37_MONITOR_ENABLED !== 'true') {
    return { ok: false, code: 'DISPATCH_MONITOR_GATE_DISABLED' };
  }

  const parsedSlot = parseScheduledSlotUtc(env.T37_SCHEDULED_SLOT_UTC);
  if (!parsedSlot.ok) return { ok: false, code: 'DISPATCH_SLOT_INVALID' };
  const slot = parsedSlot.slot;
  if (env.T37_CORRELATION_ID !== slot.correlationId) {
    return { ok: false, code: 'DISPATCH_CORRELATION_INVALID' };
  }

  const dispatchedAtUtc = env.T37_DISPATCHED_AT_UTC;
  if (
    typeof dispatchedAtUtc !== 'string' ||
    !DISPATCHED_AT_PATTERN.test(dispatchedAtUtc) ||
    !Number.isFinite(Date.parse(dispatchedAtUtc))
  ) {
    return { ok: false, code: 'DISPATCH_TIMESTAMP_INVALID' };
  }

  const nowMs = now.getTime();
  const slotMs = Date.parse(slot.slotUtc);
  const dispatchedMs = Date.parse(dispatchedAtUtc);
  if (!Number.isFinite(nowMs)) return { ok: false, code: 'DISPATCH_CLOCK_INVALID' };
  if (slotMs - nowMs > DISPATCH_MAX_FUTURE_SKEW_MS) {
    return { ok: false, code: 'DISPATCH_SLOT_IN_FUTURE' };
  }
  if (nowMs - slotMs > DISPATCH_MAX_SLOT_AGE_MS) {
    return { ok: false, code: 'DISPATCH_SLOT_STALE' };
  }
  if (
    dispatchedMs < slotMs - DISPATCH_MAX_FUTURE_SKEW_MS ||
    dispatchedMs > nowMs + DISPATCH_MAX_FUTURE_SKEW_MS
  ) {
    return { ok: false, code: 'DISPATCH_TIMESTAMP_OUT_OF_RANGE' };
  }

  return {
    ok: true,
    context: {
      triggerSource: 'external_scheduler',
      scheduledSlotUtc: slot.slotUtc,
      correlationId: slot.correlationId,
      dispatchedAtUtc,
    },
  };
}

async function main(): Promise<void> {
  const result = validateExternalDispatch(process.env);
  if (!result.ok) {
    process.stderr.write(`::error::T37_DISPATCH_PREFLIGHT_FAILED code=${result.code}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `${JSON.stringify({
      event: 't37_dispatch_preflight',
      outcome: 'ok',
      ...result.context,
    })}\n`,
  );
}

if (process.argv[1]?.endsWith('t37-dispatch-preflight.ts')) {
  await main();
}
