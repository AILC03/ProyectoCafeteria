import type { R2Client } from './backup/r2-client.js';
import { readCgroupMemory, type MemorySnapshot } from './backup/resources.js';

export const WORKER_STATUS_KEY = 'state/worker-status.json';
export const WORKER_STATUS_VERSION = 1;
export const DEFAULT_WORKER_STATUS_INTERVAL_MS = 5 * 60_000;
export const DEFAULT_WORKER_STATUS_TIMEOUT_MS = 10_000;
export const DEFAULT_WORKER_STATUS_MAX_ATTEMPTS = 2;
export const DEFAULT_WORKER_STATUS_RETRY_DELAY_MS = 500;

export type WorkerStatusConfig = {
  enabled: boolean;
  intervalMs: number;
  timeoutMs: number;
  maxAttempts: number;
  retryDelayMs: number;
  bucket?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
};

function bool(env: Record<string, string | undefined>, name: string): boolean {
  const raw = env[name]?.trim().toLowerCase();
  if (!raw || raw === 'false' || raw === '0') return false;
  if (raw === 'true' || raw === '1') return true;
  throw new Error(`${name} debe ser true o false.`);
}

function int(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`${name} debe ser un entero.`);
  const value = Number(raw);
  if (value < min || value > max) throw new Error(`${name} fuera de rango.`);
  return value;
}

/**
 * Configuracion independiente del scheduler de respaldos: el heartbeat R2
 * puede funcionar con todos los flags BACKUP_* deshabilitados, reutilizando
 * las credenciales R2 del worker (R2_ACCESS_KEY_ID/SECRET).
 */
export function parseWorkerStatusConfig(
  env: Record<string, string | undefined>,
): WorkerStatusConfig {
  const enabled = bool(env, 'WORKER_STATUS_ENABLED');
  const intervalMs = int(
    env,
    'WORKER_STATUS_INTERVAL_MS',
    DEFAULT_WORKER_STATUS_INTERVAL_MS,
    1000,
    3_600_000,
  );
  const timeoutMs = int(
    env,
    'WORKER_STATUS_TIMEOUT_MS',
    DEFAULT_WORKER_STATUS_TIMEOUT_MS,
    100,
    60_000,
  );
  const maxAttempts = int(
    env,
    'WORKER_STATUS_MAX_ATTEMPTS',
    DEFAULT_WORKER_STATUS_MAX_ATTEMPTS,
    1,
    3,
  );
  const retryDelayMs = int(
    env,
    'WORKER_STATUS_RETRY_DELAY_MS',
    DEFAULT_WORKER_STATUS_RETRY_DELAY_MS,
    0,
    10_000,
  );
  const config: WorkerStatusConfig = {
    enabled,
    intervalMs,
    timeoutMs,
    maxAttempts,
    retryDelayMs,
    bucket: env.R2_BUCKET?.trim(),
    endpoint: env.R2_ENDPOINT?.trim(),
    accessKeyId: env.R2_ACCESS_KEY_ID?.trim(),
    secretAccessKey: env.R2_SECRET_ACCESS_KEY?.trim(),
  };
  if (!enabled) return config;
  const missing = (
    [
      ['R2_BUCKET', config.bucket],
      ['R2_ENDPOINT', config.endpoint],
      ['R2_ACCESS_KEY_ID', config.accessKeyId],
      ['R2_SECRET_ACCESS_KEY', config.secretAccessKey],
    ] as const
  )
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(`WORKER_STATUS_ENABLED sin configuracion R2: ${missing.join(', ')}.`);
  }
  return config;
}

export type WorkerStatusBacklog = {
  pending: number;
  failed: number;
  oldestDue: string | null;
  processing: number;
  expiredLeases: number;
};

export type WorkerStatusLastBackup = {
  event:
    'backup_started' | 'backup_succeeded' | 'backup_failed' | 'backup_already_published' | null;
  backupId: string | null;
  at: string | null;
  trigger: string | null;
  code: string | null;
  durationMs: number | null;
  objects: number | null;
  capturedAt: string | null;
  delayMs: number | null;
  omittedSlotCount: number | null;
};

export type WorkerStatusScheduler = {
  enabled: boolean;
  scheduleEnabled: boolean;
  windowStartAt: string | null;
  windowEndAt: string | null;
  cadenceHours: number | null;
  lastSlot: string | null;
  lastTrigger: string | null;
  lastCapturedAt: string | null;
};

export type WorkerStatusStorage = {
  status: string | null;
  provider: string | null;
  bucketBytes: number | null;
  currentEstimateBytes: number | null;
  projectedBytes: number | null;
  measuredAt: string | null;
};

export type WorkerStatusResources = {
  rssBytes: number;
  heapUsedBytes: number;
  cgroupAvailable: boolean;
  cgroupLimitBytes: number | null;
  cgroupUsageBytes: number | null;
};

export type WorkerStatusPayload = {
  version: typeof WORKER_STATUS_VERSION;
  updatedAt: string;
  workerStartedAt: string;
  backlog: WorkerStatusBacklog;
  lastBackup: WorkerStatusLastBackup;
  scheduler: WorkerStatusScheduler;
  storage: WorkerStatusStorage | null;
  resources: WorkerStatusResources | null;
};

const SAFE_CODE = /^[A-Z0-9_]+$/;
const SAFE_EVENTS = new Set([
  'backup_started',
  'backup_succeeded',
  'backup_failed',
  'backup_already_published',
]);
const SAFE_TRIGGERS = new Set(['manual', 'scheduled', 'catchup']);
const SAFE_STORAGE_EVENTS = new Set([
  'backup_preflight',
  'backup_storage_upload',
  'backup_storage_warning',
  'backup_storage_critical',
]);

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= 128 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

function asIso(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export class WorkerStatusTracker {
  private lastBackup: WorkerStatusLastBackup = {
    event: null,
    backupId: null,
    at: null,
    trigger: null,
    code: null,
    durationMs: null,
    objects: null,
    capturedAt: null,
    delayMs: null,
    omittedSlotCount: null,
  };
  private scheduler: WorkerStatusScheduler;
  private storage: WorkerStatusStorage | null = null;

  constructor(scheduler: WorkerStatusScheduler) {
    this.scheduler = { ...scheduler };
  }

  /** Alimenta el tracker desde líneas JSON saneadas del backup; ignora el resto. */
  recordLine(line: string): void {
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }
    if (typeof event !== 'object' || event === null || typeof event.event !== 'string') return;
    if (SAFE_EVENTS.has(event.event)) {
      const trigger = asString(event.trigger);
      this.lastBackup = {
        event: event.event as WorkerStatusLastBackup['event'],
        backupId: asString(event.backupId),
        at: asIso(event.at),
        trigger: trigger && SAFE_TRIGGERS.has(trigger) ? trigger : null,
        code: typeof event.code === 'string' && SAFE_CODE.test(event.code) ? event.code : null,
        durationMs: asNumber(event.durationMs),
        objects: asNumber(event.objects),
        capturedAt: asIso(event.capturedAt),
        delayMs: asNumber(event.delayMs),
        omittedSlotCount: asNumber(event.omittedSlotCount),
      };
      const originalSlot = asIso(event.originalSlot);
      this.scheduler = {
        ...this.scheduler,
        lastSlot: originalSlot ?? this.scheduler.lastSlot,
        lastTrigger: trigger && SAFE_TRIGGERS.has(trigger) ? trigger : this.scheduler.lastTrigger,
        lastCapturedAt: asIso(event.capturedAt) ?? this.scheduler.lastCapturedAt,
      };
      return;
    }
    if (SAFE_STORAGE_EVENTS.has(event.event)) {
      const status =
        event.event === 'backup_storage_warning'
          ? 'warning'
          : event.event === 'backup_storage_critical'
            ? 'critical'
            : asString(event.result);
      this.storage = {
        status: status && SAFE_CODE.test(status.toUpperCase()) ? status.toUpperCase() : null,
        provider: asString(event.provider),
        bucketBytes: asNumber(event.bucketBytes),
        currentEstimateBytes: asNumber(event.currentEstimateBytes),
        projectedBytes: asNumber(event.projectedBytes),
        measuredAt: asIso(event.measuredAt),
      };
    }
  }

  snapshot(): {
    lastBackup: WorkerStatusLastBackup;
    scheduler: WorkerStatusScheduler;
    storage: WorkerStatusStorage | null;
  } {
    return {
      lastBackup: { ...this.lastBackup },
      scheduler: { ...this.scheduler },
      storage: this.storage ? { ...this.storage } : null,
    };
  }
}

export function schedulerMetadataFromConfig(input: {
  enabled: boolean;
  scheduleEnabled: boolean;
  windowStartAt?: Date;
  windowEndAt?: Date;
  cadenceHours: number;
}): WorkerStatusScheduler {
  return {
    enabled: input.enabled,
    scheduleEnabled: input.scheduleEnabled,
    windowStartAt: input.windowStartAt?.toISOString() ?? null,
    windowEndAt: input.windowEndAt?.toISOString() ?? null,
    cadenceHours: input.cadenceHours,
    lastSlot: null,
    lastTrigger: null,
    lastCapturedAt: null,
  };
}

export async function collectWorkerResources(
  readMemory: () => Promise<MemorySnapshot> = () => readCgroupMemory(),
): Promise<WorkerStatusResources> {
  const memory = process.memoryUsage();
  let cgroup: MemorySnapshot;
  try {
    cgroup = await readMemory();
  } catch {
    cgroup = {
      available: false,
      limitBytes: null,
      usageBytes: null,
      source: 'unavailable',
    };
  }
  return {
    rssBytes: Math.max(0, Math.round(memory.rss)),
    heapUsedBytes: Math.max(0, Math.round(memory.heapUsed)),
    cgroupAvailable: cgroup.available,
    cgroupLimitBytes: cgroup.limitBytes,
    cgroupUsageBytes: cgroup.usageBytes,
  };
}

export function createWorkerStatusPayload(input: {
  now: Date;
  workerStartedAt: Date;
  backlog: WorkerStatusBacklog;
  tracker: WorkerStatusTracker;
  resources?: WorkerStatusResources | null;
}): WorkerStatusPayload {
  const snapshot = input.tracker.snapshot();
  return {
    version: WORKER_STATUS_VERSION,
    updatedAt: input.now.toISOString(),
    workerStartedAt: input.workerStartedAt.toISOString(),
    backlog: {
      pending: Math.max(0, Math.trunc(input.backlog.pending)),
      failed: Math.max(0, Math.trunc(input.backlog.failed)),
      oldestDue: asIso(input.backlog.oldestDue),
      processing: Math.max(0, Math.trunc(input.backlog.processing)),
      expiredLeases: Math.max(0, Math.trunc(input.backlog.expiredLeases)),
    },
    lastBackup: snapshot.lastBackup,
    scheduler: snapshot.scheduler,
    storage: snapshot.storage,
    resources: input.resources ?? null,
  };
}

export type WorkerStatusWriterOptions = {
  client: Pick<R2Client, 'putObject'>;
  intervalMs: number;
  timeoutMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  log?: (line: string) => void;
  now?: () => Date;
  build: () => Promise<WorkerStatusPayload> | WorkerStatusPayload;
  sleep?: (ms: number) => Promise<void>;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

/**
 * Escritura periodica del heartbeat saneado en R2. Nunca lanza hacia el
 * procesamiento operativo del worker: los fallos se registran con codigo
 * saneado y se reintentan de forma acotada en el siguiente ciclo. El timer no
 * mantiene vivo el proceso y stop() cancela y espera como maximo el timeout.
 */
export class WorkerStatusWriter {
  private readonly log: (line: string) => void;
  private readonly now: () => Date;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private timer: NodeJS.Timeout | undefined;
  private inFlight: Promise<void> | undefined;
  private stopped = false;
  private started = false;

  constructor(private readonly options: WorkerStatusWriterOptions) {
    if (!Number.isFinite(options.intervalMs) || options.intervalMs < 1) {
      throw new Error('WORKER_STATUS_INTERVAL_MS invalido.');
    }
    this.log = options.log ?? ((line) => process.stdout.write(`${line}\n`));
    this.now = options.now ?? (() => new Date());
    this.timeoutMs = options.timeoutMs ?? DEFAULT_WORKER_STATUS_TIMEOUT_MS;
    this.maxAttempts = options.maxAttempts ?? DEFAULT_WORKER_STATUS_MAX_ATTEMPTS;
    this.retryDelayMs = options.retryDelayMs ?? DEFAULT_WORKER_STATUS_RETRY_DELAY_MS;
    this.sleep = options.sleep ?? defaultSleep;
  }

  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    this.schedule(0);
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.runCycle();
    }, delayMs);
    this.timer.unref?.();
  }

  private runCycle(): void {
    if (this.stopped || this.inFlight) return;
    const active = this.publishCycle()
      .then(() => undefined)
      .finally(() => {
        this.inFlight = undefined;
        if (!this.stopped) this.schedule(this.options.intervalMs);
      });
    this.inFlight = active;
  }

  private emit(event: Record<string, unknown>): void {
    this.log(JSON.stringify(event));
  }

  private withTimeout<T>(promise: Promise<T>, code: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(code));
      }, this.timeoutMs);
      timer.unref?.();
      promise.then(
        (value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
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

  private safeErrorCode(error: unknown, fallback: string): string {
    if (
      error instanceof Error &&
      (error.message === 'WORKER_STATUS_TIMEOUT' ||
        error.message === 'WORKER_STATUS_COLLECT_FAILED')
    ) {
      return error.message;
    }
    return fallback;
  }

  /** Ciclo completo con reintentos acotados; usado por start() y pruebas. */
  async publishCycle(): Promise<boolean> {
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      if (this.stopped) return false;
      try {
        let payload: WorkerStatusPayload;
        try {
          payload = await this.withTimeout(
            Promise.resolve().then(() => this.options.build()),
            'WORKER_STATUS_COLLECT_FAILED',
          );
        } catch (error) {
          throw new Error(this.safeErrorCode(error, 'WORKER_STATUS_COLLECT_FAILED'), {
            cause: error,
          });
        }
        const body = Buffer.from(JSON.stringify(payload), 'utf8');
        await this.withTimeout(
          Promise.resolve().then(() =>
            this.options.client.putObject(WORKER_STATUS_KEY, body, {
              contentType: 'application/json',
              schemaVersion: String(WORKER_STATUS_VERSION),
            }),
          ),
          'WORKER_STATUS_TIMEOUT',
        );
        this.emit({
          event: 'worker_status_written',
          at: this.now().toISOString(),
          bytes: body.byteLength,
          attempt,
        });
        return true;
      } catch (error) {
        const code = this.safeErrorCode(error, 'WORKER_STATUS_WRITE_FAILED');
        this.emit({
          event: 'worker_status_write_failed',
          at: this.now().toISOString(),
          code,
          attempt,
        });
        if (attempt < this.maxAttempts && !this.stopped) await this.sleep(this.retryDelayMs);
      }
    }
    return false;
  }

  async waitForIdle(): Promise<void> {
    await this.inFlight?.catch(() => undefined);
  }

  /** Cancela el timer y espera el ciclo en curso (acotado por timeout). */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    await this.inFlight?.catch(() => undefined);
  }
}
