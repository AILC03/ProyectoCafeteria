import {
  collectLiveMonitorSnapshot,
  evaluateMonitorSnapshot,
  monitorExitCode,
  sanitizedMonitorLine,
  type MonitorEvaluation,
  type MonitorSnapshot,
} from './monitor.js';
import {
  sendHealthchecksSignal,
  type HealthchecksResult,
  type HealthchecksSignal,
} from './healthchecks.js';
import { parseScheduledSlotUtc } from '../../workers/t37-monitor-dispatcher/src/dispatcher.js';

export type RunLiveMonitorOptions = {
  env?: Record<string, string | undefined>;
  now?: () => Date;
  collect?: (env: Record<string, string | undefined>, now: Date) => Promise<MonitorSnapshot>;
  evaluate?: (snapshot: MonitorSnapshot) => MonitorEvaluation;
  signal?: (signal: HealthchecksSignal) => Promise<HealthchecksResult>;
  log?: (line: string) => void;
};

function safeSignalResult(result: HealthchecksResult): HealthchecksResult {
  const code = /^[A-Z0-9_]+$/.test(result.code) ? result.code : 'HEALTHCHECKS_FAILED';
  return {
    ok: result.ok === true,
    code,
    attempts: Number.isSafeInteger(result.attempts) ? result.attempts : 0,
    ...(Number.isSafeInteger(result.status) ? { status: result.status } : {}),
  };
}

export type MonitorDispatchContext =
  | { source: 'manual' }
  | { source: 'external_scheduler'; scheduledSlotUtc: string; correlationId: string }
  | { source: 'external_scheduler'; contextValid: false };

/**
 * Identifica el origen y el slot solo para trazabilidad de logs. No concede
 * permisos ni sustituye los gates/Environment del workflow.
 */
export function readMonitorDispatchContext(
  env: Record<string, string | undefined>,
): MonitorDispatchContext {
  if (env.T37_MONITOR_DISPATCH_SOURCE !== 'external_scheduler') {
    return { source: 'manual' };
  }
  const parsedSlot = parseScheduledSlotUtc(env.T37_MONITOR_SCHEDULED_SLOT_UTC);
  if (!parsedSlot.ok || env.T37_MONITOR_CORRELATION_ID !== parsedSlot.slot.correlationId) {
    return { source: 'external_scheduler', contextValid: false };
  }
  return {
    source: 'external_scheduler',
    scheduledSlotUtc: parsedSlot.slot.slotUtc,
    correlationId: parsedSlot.slot.correlationId,
  };
}

/**
 * Orquesta una ejecución live del monitor con las señales Healthchecks.io.
 * - start al comenzar;
 * - success cuando el evaluador completa (incluso CRITICAL/UNKNOWN operativos);
 * - failure cuando el monitor no puede completar su propia evaluación.
 * El código de salida de la evaluación se conserva (0 OK/WARNING, 1 CRITICAL/UNKNOWN);
 * un fallo del propio monitor devuelve 2. Nunca registra la Ping URL.
 */
export async function runLiveMonitor(options: RunLiveMonitorOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? ((line: string) => console.log(line));
  const collect = options.collect ?? collectLiveMonitorSnapshot;
  const evaluate = options.evaluate ?? evaluateMonitorSnapshot;
  const send =
    options.signal ??
    ((signal: HealthchecksSignal) =>
      sendHealthchecksSignal({ url: env.HEALTHCHECKS_PING_URL, signal }));

  const emitSignal = async (signal: HealthchecksSignal): Promise<HealthchecksResult> => {
    let result: HealthchecksResult;
    try {
      result = safeSignalResult(await send(signal));
    } catch {
      result = { ok: false, code: 'HEALTHCHECKS_SIGNAL_ERROR', attempts: 0 };
    }
    log(
      JSON.stringify({
        event: 'healthchecks_signal',
        at: now().toISOString(),
        signal,
        ok: result.ok,
        code: result.code,
        attempts: result.attempts,
        ...(result.status !== undefined ? { status: result.status } : {}),
      }),
    );
    return result;
  };

  log(
    JSON.stringify({
      event: 'monitor_dispatch_context',
      at: now().toISOString(),
      ...readMonitorDispatchContext(env),
    }),
  );
  await emitSignal('start');

  let evaluation: MonitorEvaluation;
  try {
    const snapshot = await collect(env, now());
    evaluation = evaluate(snapshot);
  } catch {
    await emitSignal('failure');
    log(
      JSON.stringify({
        event: 'monitor_live_failed',
        at: now().toISOString(),
        code: 'MONITOR_LIVE_FAILURE',
      }),
    );
    log('MONITOR_STATUS=UNKNOWN');
    return 2;
  }

  for (const finding of evaluation.findings) log(sanitizedMonitorLine(finding));
  log(`MONITOR_STATUS=${evaluation.status}`);
  log(`MONITOR_MODE=${evaluation.mode}`);
  log(`MONITOR_RPO_EVALUATION=${evaluation.rpoEvaluation}`);
  log(`MONITOR_METRICS=${JSON.stringify(evaluation.metrics)}`);
  // La señal de éxito refleja que el monitor pudo evaluar; las incidencias
  // operativas se reportan por separado y el código de salida del evaluador
  // se conserva intacto.
  await emitSignal('success');
  return monitorExitCode(evaluation);
}

if (process.argv[1]?.endsWith('monitor-live.ts')) {
  try {
    process.exitCode = await runLiveMonitor();
  } catch {
    process.stderr.write('monitor_live_failed\n');
    process.exitCode = 2;
  }
}
