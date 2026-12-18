import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  evaluateStorage,
  STORAGE_CRITICAL_BYTES,
  STORAGE_MAX_BYTES,
  STORAGE_WARNING_BYTES,
  type BucketObject,
} from '../src/worker/backup/guard.js';
import {
  detectBackupInconsistencies,
  parseBackupManifest,
  type BackupManifestRecord,
  type LastSuccessReference,
} from '../src/worker/backup/manifest.js';
import {
  AwsCliR2Client,
  fetchCloudflareR2GraphqlUsage,
  type R2Client,
} from '../src/worker/backup/r2-client.js';
import { WORKER_STATUS_KEY } from '../src/worker/status.js';

export type MonitorSeverity = 'warning' | 'critical' | 'unknown';
export type MonitorStatus = 'OK' | 'WARNING' | 'CRITICAL' | 'UNKNOWN';
export type MonitorMode = 'STANDBY' | 'OPERATIONAL';
export type MonitorRpoEvaluation =
  'EVALUATED' | 'NOT_EVALUATED_STANDBY' | 'NOT_EVALUATED_PRE_WINDOW';

export type MonitorFinding = {
  severity: MonitorSeverity;
  code: string;
  message: string;
  observed?: string | number | boolean | null;
  threshold?: string | number | boolean | null;
};

export type MonitorDownloadCheck = {
  key: string;
  sha256Ok?: boolean;
  ageHeaderOk?: boolean;
  errorCode?: string | null;
  checkedAt?: string;
};

export type MonitorUsageSnapshot = {
  provider?: string;
  bucketBytesNow?: number;
  ownBucketGraphQLBytes?: number;
  otherBucketsRawBytes?: number;
  accountRawBytes?: number;
  safetyMarginPct?: number;
  measuredAt?: string;
  errorCode?: string | null;
};

export type MonitorBackupCategory = 'daily' | 'intraday' | 'weekly' | 'monthly';
export type MonitorRetentionRule = { lockDays: number; lifecycleDays: number };
export type MonitorRetentionPolicy = {
  version: 1;
  rules: Record<MonitorBackupCategory, MonitorRetentionRule>;
};
export type MonitorInventorySnapshot = {
  complete: boolean;
  collectedAt: string;
  durationMs?: number;
};

/**
 * Politica aprobada en T34/T37-CORR-6A. Se exige explicita en el snapshot para
 * que una politica desconocida o incompatible nunca habilite la clasificacion
 * historica. El monitor no modifica lifecycle ni locks.
 */
export const APPROVED_T37_RETENTION_POLICY: MonitorRetentionPolicy = {
  version: 1,
  rules: {
    daily: { lockDays: 7, lifecycleDays: 8 },
    intraday: { lockDays: 1, lifecycleDays: 2 },
    weekly: { lockDays: 28, lifecycleDays: 35 },
    monthly: { lockDays: 90, lifecycleDays: 120 },
  },
};

export type MonitorSnapshot = {
  version: 1;
  now: string;
  // Expectativa operativa independiente del estado reportado por el worker.
  // Ausente equivale a false (modo STANDBY por defecto durante la preparacion).
  expectBackups?: boolean | string;
  r2ReadError?: string | null;
  heartbeat?: { body: unknown | null; readError?: string | null };
  lastSuccess?: { body: unknown | null; readError?: string | null };
  manifests?: Array<{ key: string; body: unknown | null; readError?: string | null }>;
  objects?: BucketObject[];
  usage?: MonitorUsageSnapshot | null;
  downloadChecks?: MonitorDownloadCheck[];
  jobStatusByReference?: Record<string, string>;
  inventory?: MonitorInventorySnapshot | null;
  retentionPolicy?: MonitorRetentionPolicy | null;
};

export type MonitorMetrics = {
  heartbeatAgeMinutes: number | null;
  lastBackupAgeHours: number | null;
  rpoMaxGapHours: number | null;
  storageProjectedBytes: number | null;
  expectedSlots: number;
  omittedSlots: string[];
  publishedManifests: number;
  objects: number;
  lastSuccessState?:
    'NONE' | 'RECOVERABLE' | 'HISTORICAL_EXPIRATION_EXPECTED' | 'MISSING' | 'UNKNOWN';
  historicalLastSuccessKey?: string | null;
  recoverableBackupKey?: string | null;
  removalCauseConfirmed?: boolean;
};

export type MonitorEvaluation = {
  status: MonitorStatus;
  mode: MonitorMode;
  rpoEvaluation: MonitorRpoEvaluation;
  findings: MonitorFinding[];
  metrics: MonitorMetrics;
};

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const SLOT_GRACE_MS = 15 * MINUTE_MS;
const SLOT_CRITICAL_MS = 30 * MINUTE_MS;
const HEARTBEAT_WARNING_MIN = 10;
const HEARTBEAT_CRITICAL_MIN = 15;
const FRESHNESS_WARNING_H = 20;
const FRESHNESS_CRITICAL_H = 24;
const DEFAULT_SAFETY_MARGIN_PCT = 20;
const DAY_MS = 24 * HOUR_MS;
const INVENTORY_MAX_AGE_MS = 5 * MINUTE_MS;
const TIMESTAMP_SKEW_MS = 5 * MINUTE_MS;
const KEY_TIMESTAMP_CONSISTENCY_MS = 24 * HOUR_MS;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const LEGACY_BACKUP_KEY_PATTERN =
  /^postgres\/(daily|intraday|weekly|monthly)\/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.dump\.age$/;
const RETENTION_CATEGORIES: readonly MonitorBackupCategory[] = [
  'daily',
  'intraday',
  'weekly',
  'monthly',
];

type WorkerStatusBody = {
  updatedAt: string;
  scheduler?: {
    enabled?: boolean;
    scheduleEnabled?: boolean;
    windowStartAt?: string | null;
    windowEndAt?: string | null;
    cadenceHours?: number | null;
  };
  backlog?: {
    pending?: number;
    failed?: number;
    oldestDue?: string | null;
    processing?: number;
    expiredLeases?: number;
  };
  lastBackup?: {
    event?: string | null;
    backupId?: string | null;
    at?: string | null;
    trigger?: string | null;
    code?: string | null;
    durationMs?: number | null;
  };
};

type LastSuccessBody = {
  updatedAt?: string;
  capturedAt?: string;
  backupId?: string | null;
  jobReference?: string | null;
  objects?: Array<{ key?: string; sizeBytes?: number; sha256?: string }> | string;
};

function isoValid(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime());
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function safeCode(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^[A-Z0-9_]+$/.test(value) ? value : fallback;
}

function parseWorkerStatus(body: unknown): WorkerStatusBody | null {
  const record = asObject(body);
  if (!record) return null;
  if (record.version !== 1 || !isoValid(record.updatedAt)) return null;
  const backlog = asObject(record.backlog);
  if (!backlog) return null;
  for (const key of ['pending', 'failed', 'processing', 'expiredLeases']) {
    const value = backlog[key];
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null;
  }
  if (backlog.oldestDue !== null && backlog.oldestDue !== undefined && !isoValid(backlog.oldestDue))
    return null;
  return record as unknown as WorkerStatusBody;
}

function parseLastSuccess(body: unknown): LastSuccessBody | null {
  const record = asObject(body);
  if (!record) return null;
  if (!isoValid(record.updatedAt) && !isoValid(record.capturedAt)) return null;
  if (!Array.isArray(record.objects) && typeof record.objects !== 'string') return null;
  return record as LastSuccessBody;
}

function referencesFromLastSuccess(state: LastSuccessBody | null): LastSuccessReference | null {
  if (!state) return null;
  const objects: Array<{ key: string; sizeBytes?: number }> = [];
  if (Array.isArray(state.objects)) {
    for (const item of state.objects) {
      const record = asObject(item);
      if (typeof record?.key === 'string' && record.key.startsWith('postgres/')) {
        objects.push({
          key: record.key,
          sizeBytes: typeof record.sizeBytes === 'number' ? record.sizeBytes : undefined,
        });
      }
    }
  } else if (typeof state.objects === 'string') {
    for (const key of state.objects.split(/\s+/).filter(Boolean)) {
      if (key.startsWith('postgres/')) objects.push({ key });
    }
  }
  return {
    backupId: typeof state.backupId === 'string' ? state.backupId : null,
    jobReference: typeof state.jobReference === 'string' ? state.jobReference : null,
    objects,
  };
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isValidRetentionPolicy(value: unknown): value is MonitorRetentionPolicy {
  const record = asObject(value);
  if (!record || record.version !== 1) return false;
  const rules = asObject(record.rules);
  if (!rules) return false;
  for (const category of RETENTION_CATEGORIES) {
    const rule = asObject(rules[category]);
    if (!rule) return false;
    if (!isPositiveInteger(rule.lockDays) || !isPositiveInteger(rule.lifecycleDays)) return false;
    if (rule.lifecycleDays <= rule.lockDays) return false;
  }
  return true;
}

export function isApprovedRetentionPolicy(value: unknown): value is MonitorRetentionPolicy {
  if (!isValidRetentionPolicy(value)) return false;
  return RETENTION_CATEGORIES.every((category) => {
    const rule = value.rules[category];
    const approved = APPROVED_T37_RETENTION_POLICY.rules[category];
    return rule.lockDays === approved.lockDays && rule.lifecycleDays === approved.lifecycleDays;
  });
}

function parseLegacyBackupKey(
  key: string,
): { category: MonitorBackupCategory; timestampMs: number } | null {
  const match = LEGACY_BACKUP_KEY_PATTERN.exec(key);
  if (!match) return null;
  const category = match[1] as MonitorBackupCategory;
  const iso = `${match[2]}T${match[3]}:${match[4]}:${match[5]}.${match[6]}Z`;
  const timestampMs = Date.parse(iso);
  if (!Number.isFinite(timestampMs) || new Date(timestampMs).toISOString() !== iso) return null;
  return { category, timestampMs };
}

/**
 * Formato historico T35 documentado: last-success previo a manifiestos T37.
 * No se generaliza a respaldos nuevos con backupId/capturedAt/manifiesto.
 */
function isLegacyT35LastSuccessFormat(body: unknown): boolean {
  const record = asObject(body);
  if (!record) return false;
  for (const field of [
    'capturedAt',
    'backupId',
    'jobReference',
    'manifestKey',
    'trigger',
    'originalSlot',
  ]) {
    if (record[field] !== undefined && record[field] !== null) return false;
  }
  if (!isoValid(record.updatedAt)) return false;
  if (!isPositiveInteger(record.cadenceHours) || !isPositiveInteger(record.sizeBytes)) return false;
  if (!Array.isArray(record.objects) || record.objects.length !== 1) return false;
  const item = asObject(record.objects[0]);
  if (!item) return false;
  if (typeof item.key !== 'string' || !isPositiveInteger(item.sizeBytes)) return false;
  if (item.sizeBytes !== record.sizeBytes) return false;
  if (typeof item.sha256 !== 'string' || !SHA256_PATTERN.test(item.sha256)) return false;
  return true;
}

function hasCompleteFreshInventory(snapshot: MonitorSnapshot, now: Date): boolean {
  const inventory = snapshot.inventory;
  if (!inventory || inventory.complete !== true || !isoValid(inventory.collectedAt)) return false;
  if (
    inventory.durationMs !== undefined &&
    (!Number.isSafeInteger(inventory.durationMs) ||
      inventory.durationMs < 0 ||
      inventory.durationMs > INVENTORY_MAX_AGE_MS)
  ) {
    return false;
  }
  const collectedMs = Date.parse(inventory.collectedAt);
  if (!Number.isFinite(collectedMs)) return false;
  if (collectedMs > now.getTime() + TIMESTAMP_SKEW_MS) return false;
  if (now.getTime() - collectedMs > INVENTORY_MAX_AGE_MS) return false;
  if (snapshot.r2ReadError) return false;
  return true;
}

function hasValidatedMonitoringUsage(snapshot: MonitorSnapshot, now: Date): boolean {
  const usage = snapshot.usage;
  if (!usage || usage.errorCode || !isoValid(usage.measuredAt)) return false;
  const measuredMs = Date.parse(usage.measuredAt);
  if (!Number.isFinite(measuredMs)) return false;
  if (measuredMs > now.getTime() + TIMESTAMP_SKEW_MS) return false;
  if (now.getTime() - measuredMs > 24 * HOUR_MS) return false;
  for (const field of [
    'bucketBytesNow',
    'ownBucketGraphQLBytes',
    'otherBucketsRawBytes',
    'accountRawBytes',
  ] as const) {
    const value = usage[field];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) return false;
  }
  if (
    usage.safetyMarginPct !== undefined &&
    (!Number.isInteger(usage.safetyMarginPct) ||
      usage.safetyMarginPct < 0 ||
      usage.safetyMarginPct > 100)
  ) {
    return false;
  }
  const objects = snapshot.objects ?? [];
  const bucketBytesNow =
    usage.bucketBytesNow ?? objects.reduce((total, object) => total + object.size, 0);
  const hasBreakdown =
    typeof usage.ownBucketGraphQLBytes === 'number' &&
    typeof usage.otherBucketsRawBytes === 'number';
  try {
    // Ejecuta las mismas validaciones aritmeticas que el evaluador de almacenamiento.
    evaluateStorage({
      bucketBytes: bucketBytesNow,
      ...(hasBreakdown
        ? {
            ownBucketGraphQLBytes: usage.ownBucketGraphQLBytes,
            otherBucketsEstimatedBytes: usage.otherBucketsRawBytes,
          }
        : { accountUsageRawBytes: usage.accountRawBytes ?? 0 }),
      plannedBytes: 0,
      safetyMarginPct: usage.safetyMarginPct ?? DEFAULT_SAFETY_MARGIN_PCT,
      measuredAt: usage.measuredAt,
    });
  } catch {
    return false;
  }
  return true;
}

type HistoricalExpirationClassification =
  | { applies: true; key: string; threshold: string }
  | { applies: false; key: string | null; threshold: null };

function classifyHistoricalLastSuccessExpiration(input: {
  snapshot: MonitorSnapshot;
  now: Date;
  standby: boolean;
  expectationValid: boolean;
  expectBackups: boolean;
  scheduleEnabled: boolean;
  schedulerDisabledConfirmed: boolean;
  lastSuccessState: LastSuccessBody | null;
}): HistoricalExpirationClassification {
  const { snapshot, now, standby, lastSuccessState } = input;
  const no = (key: string | null = null): HistoricalExpirationClassification => ({
    applies: false,
    key,
    threshold: null,
  });

  if (
    !standby ||
    !input.expectationValid ||
    input.expectBackups ||
    input.scheduleEnabled ||
    !input.schedulerDisabledConfirmed
  ) {
    return no();
  }
  if (!lastSuccessState || snapshot.lastSuccess?.readError) return no();
  if (!hasCompleteFreshInventory(snapshot, now)) return no();
  if (!isLegacyT35LastSuccessFormat(snapshot.lastSuccess?.body)) return no();
  if ((snapshot.manifests ?? []).length > 0) return no();
  const objects = snapshot.objects ?? [];
  if (objects.some((object) => object.key.startsWith('state/manifests/'))) return no();
  const policy = snapshot.retentionPolicy;
  if (!isApprovedRetentionPolicy(policy)) return no();

  const legacyItem = asObject((lastSuccessState.objects as unknown[])[0]);
  const key = typeof legacyItem?.key === 'string' ? legacyItem.key : null;
  if (!key) return no();
  const parsedKey = parseLegacyBackupKey(key);
  if (!parsedKey) return no(key);
  const rule = policy.rules[parsedKey.category];
  if (!rule) return no(key);

  // Ausencia confirmada por inventario completo/reciente: si esta presente no clasifica.
  if (objects.some((object) => object.key === key)) return no(key);

  // Cualquier error/indicio de corrupcion sobre el objeto referenciado bloquea la clasificacion.
  for (const check of snapshot.downloadChecks ?? []) {
    if (check.key !== key) continue;
    if (check.errorCode || check.sha256Ok === false || check.ageHeaderOk === false) return no(key);
  }
  if (snapshot.heartbeat?.readError && snapshot.heartbeat.readError !== 'not_found') return no(key);
  if (!hasValidatedMonitoringUsage(snapshot, now)) return no(key);

  const updatedAt = lastSuccessState.updatedAt;
  if (!isoValid(updatedAt)) return no(key);
  const keyMs = parsedKey.timestampMs;
  const updatedMs = Date.parse(updatedAt);
  const nowMs = now.getTime();
  const inventoryMs = Date.parse(snapshot.inventory!.collectedAt);
  if (!Number.isFinite(keyMs) || !Number.isFinite(updatedMs) || !Number.isFinite(inventoryMs)) {
    return no(key);
  }
  if (keyMs > nowMs + TIMESTAMP_SKEW_MS || updatedMs > nowMs + TIMESTAMP_SKEW_MS) return no(key);
  if (updatedMs < keyMs - TIMESTAMP_SKEW_MS) return no(key);
  if (updatedMs - keyMs > KEY_TIMESTAMP_CONSISTENCY_MS) return no(key);

  // La antiguedad se corrobora con updatedAt de last-success, no solo con la fecha del nombre.
  // La ausencia se confirma en inventory.collectedAt: no puede clasificarse una
  // ausencia observada antes del vencimiento aunque la evaluacion sea posterior.
  const referenceMs = Math.max(keyMs, updatedMs);
  if (inventoryMs < referenceMs + rule.lockDays * DAY_MS) return no(key);
  if (inventoryMs < referenceMs + rule.lifecycleDays * DAY_MS) return no(key);

  return { applies: true, key, threshold: `${rule.lifecycleDays}d` };
}

function alignedSlots(start: Date, endExclusive: Date, cadenceHours: number): Date[] {
  const slotMs = cadenceHours * HOUR_MS;
  const result: Date[] = [];
  const first = Math.ceil(start.getTime() / slotMs) * slotMs;
  for (let at = first; at < endExclusive.getTime() && result.length < 1000; at += slotMs) {
    result.push(new Date(at));
  }
  return result;
}

function sortFindings(findings: MonitorFinding[]): MonitorFinding[] {
  const rank: Record<MonitorSeverity, number> = { critical: 0, unknown: 1, warning: 2 };
  return [...findings].sort(
    (a, b) => rank[a.severity] - rank[b.severity] || a.code.localeCompare(b.code),
  );
}

export function evaluateMonitorSnapshot(snapshot: MonitorSnapshot): MonitorEvaluation {
  const findings: MonitorFinding[] = [];
  const add = (
    severity: MonitorSeverity,
    code: string,
    message: string,
    observed?: MonitorFinding['observed'],
    threshold?: MonitorFinding['threshold'],
  ) => {
    findings.push({ severity, code, message, observed, threshold });
  };
  const metrics: MonitorMetrics = {
    heartbeatAgeMinutes: null,
    lastBackupAgeHours: null,
    rpoMaxGapHours: null,
    storageProjectedBytes: null,
    expectedSlots: 0,
    omittedSlots: [],
    publishedManifests: 0,
    objects: Array.isArray(snapshot.objects) ? snapshot.objects.length : 0,
    lastSuccessState: 'UNKNOWN',
    historicalLastSuccessKey: null,
    recoverableBackupKey: null,
    removalCauseConfirmed: false,
  };

  let mode: MonitorMode = 'OPERATIONAL';
  let rpoEvaluation: MonitorRpoEvaluation = 'EVALUATED';

  const finish = (): MonitorEvaluation => {
    const sorted = sortFindings(findings);
    const status: MonitorStatus = sorted.some((item) => item.severity === 'unknown')
      ? 'UNKNOWN'
      : sorted.some((item) => item.severity === 'critical')
        ? 'CRITICAL'
        : sorted.some((item) => item.severity === 'warning')
          ? 'WARNING'
          : 'OK';
    return { status, mode, rpoEvaluation, findings: sorted, metrics };
  };

  if (snapshot.version !== 1 || !isoValid(snapshot.now)) {
    add('unknown', 'SNAPSHOT_INVALID', 'Snapshot de monitor invalido.');
    return finish();
  }
  const now = new Date(snapshot.now);

  // La expectativa es un dato de configuracion del monitor, no del worker.
  // Ausente o vacia equivale a false; un valor invalido es UNKNOWN y se
  // evalua en modo operativo estricto para no ocultar incidencias reales.
  let expectBackups: boolean;
  let expectationValid = true;
  const rawExpectation = snapshot.expectBackups;
  if (rawExpectation === undefined || rawExpectation === null || rawExpectation === '') {
    expectBackups = false;
  } else if (typeof rawExpectation === 'boolean') {
    expectBackups = rawExpectation;
  } else if (typeof rawExpectation === 'string') {
    const normalized = rawExpectation.trim().toLowerCase();
    if (!normalized) {
      expectBackups = false;
    } else if (normalized === 'true') {
      expectBackups = true;
    } else if (normalized === 'false') {
      expectBackups = false;
    } else {
      expectationValid = false;
      expectBackups = true;
      add(
        'unknown',
        'MONITOR_EXPECT_BACKUPS_INVALID',
        'T37_MONITOR_EXPECT_BACKUPS debe ser true o false; se evalua en modo operativo estricto.',
      );
    }
  } else {
    expectationValid = false;
    expectBackups = true;
    add(
      'unknown',
      'MONITOR_EXPECT_BACKUPS_INVALID',
      'T37_MONITOR_EXPECT_BACKUPS debe ser true o false; se evalua en modo operativo estricto.',
    );
  }

  // Si R2 no pudo leerse, el estado es desconocido; no se confunde con
  // heartbeat vencido ni se emiten falsos críticos derivados de datos ausentes.
  if (snapshot.r2ReadError) {
    add(
      'unknown',
      'R2_INACCESSIBLE',
      'No se pudo leer R2; estado del worker y respaldos desconocido.',
      safeCode(snapshot.r2ReadError, 'R2_UNAVAILABLE'),
    );
    return finish();
  }
  if (!Array.isArray(snapshot.objects)) {
    add('unknown', 'R2_INVENTORY_UNAVAILABLE', 'Inventario R2 no disponible.');
    return finish();
  }
  const objects = snapshot.objects;

  // Heartbeat del worker (escritura independiente del scheduler).
  let parsedHeartbeat: WorkerStatusBody | null = null;
  if (snapshot.heartbeat?.readError) {
    if (snapshot.heartbeat.readError === 'not_found') {
      add('critical', 'WORKER_STATUS_MISSING', 'state/worker-status.json no existe.');
    } else {
      add(
        'unknown',
        'WORKER_STATUS_READ_FAILED',
        'No se pudo leer state/worker-status.json; estado del worker desconocido.',
        safeCode(snapshot.heartbeat.readError, 'R2_UNAVAILABLE'),
      );
    }
  } else {
    const heartbeat = parseWorkerStatus(snapshot.heartbeat?.body);
    if (!heartbeat) {
      add('unknown', 'WORKER_STATUS_INVALID', 'state/worker-status.json invalido o ausente.');
    } else {
      parsedHeartbeat = heartbeat;
      const heartbeatAgeMinutes =
        (now.getTime() - new Date(heartbeat.updatedAt).getTime()) / MINUTE_MS;
      metrics.heartbeatAgeMinutes = Math.max(0, heartbeatAgeMinutes);
      if (heartbeatAgeMinutes >= HEARTBEAT_CRITICAL_MIN) {
        add(
          'critical',
          'WORKER_HEARTBEAT_STALE',
          'Heartbeat del worker vencido.',
          Math.round(heartbeatAgeMinutes),
          HEARTBEAT_CRITICAL_MIN,
        );
      } else if (heartbeatAgeMinutes >= HEARTBEAT_WARNING_MIN) {
        add(
          'warning',
          'WORKER_HEARTBEAT_STALE',
          'Heartbeat del worker cercano a vencerse.',
          Math.round(heartbeatAgeMinutes),
          HEARTBEAT_WARNING_MIN,
        );
      }

      const backlog = heartbeat.backlog!;
      if ((backlog.failed ?? 0) > 5) {
        add('critical', 'BACKLOG_FAILED', 'Demasiados jobs/outbox FAILED.', backlog.failed, 5);
      } else if ((backlog.failed ?? 0) > 0) {
        add('warning', 'BACKLOG_FAILED', 'Hay jobs/outbox FAILED.', backlog.failed, 1);
      }
      if ((backlog.expiredLeases ?? 0) > 0) {
        add(
          'warning',
          'BACKLOG_EXPIRED_LEASES',
          'Hay leases vencidos en jobs/outbox PROCESSING.',
          backlog.expiredLeases,
          1,
        );
      }
      if (backlog.oldestDue) {
        const oldestDueSeconds = (now.getTime() - new Date(backlog.oldestDue).getTime()) / 1000;
        if (oldestDueSeconds > 300) {
          add(
            'critical',
            'BACKLOG_OLDEST',
            'Backlog pendiente demasiado antiguo.',
            Math.round(oldestDueSeconds),
            300,
          );
        } else if (oldestDueSeconds > 60) {
          add(
            'warning',
            'BACKLOG_OLDEST',
            'Backlog pendiente antiguo.',
            Math.round(oldestDueSeconds),
            60,
          );
        }
      }
      const failedCode = heartbeat.lastBackup?.code ?? null;
      if (heartbeat.lastBackup?.event === 'backup_failed') {
        const severe =
          typeof failedCode === 'string' &&
          /^(R2_|STORAGE_|BACKUP_TLS_|BACKUP_DUMP_TOO_LARGE|BACKUP_ENCRYPTED_TOO_LARGE|BACKUP_TEMP_TOO_LARGE)/.test(
            failedCode,
          );
        add(
          severe ? 'critical' : 'warning',
          'BACKUP_LAST_FAILED',
          'El ultimo evento de respaldo fue backup_failed.',
          failedCode ?? 'BACKUP_FAILED',
        );
      }
    }
  }

  // Modo operativo y coherencia entre expectativa y scheduler reportado.
  // STANDBY solo aplica con expectativa valida false y scheduler deshabilitado.
  const scheduler = parsedHeartbeat?.scheduler;
  const scheduleEnabled = scheduler?.scheduleEnabled === true;
  const schedulerDisabledConfirmed =
    parsedHeartbeat !== null &&
    scheduler !== undefined &&
    scheduler.enabled === false &&
    scheduler.scheduleEnabled === false;
  const standby = expectationValid && !expectBackups && !scheduleEnabled;
  if (standby) {
    mode = 'STANDBY';
    rpoEvaluation = 'NOT_EVALUATED_STANDBY';
  } else if (expectBackups && !scheduleEnabled) {
    add(
      'critical',
      'SCHEDULER_DISABLED_UNEXPECTED',
      'Scheduler de respaldos deshabilitado aunque T37_MONITOR_EXPECT_BACKUPS=true.',
    );
  } else if (!expectBackups && scheduleEnabled) {
    add(
      'critical',
      'SCHEDULER_UNEXPECTEDLY_ENABLED',
      'Scheduler de respaldos habilitado aunque T37_MONITOR_EXPECT_BACKUPS=false.',
    );
  }

  // Ventana autorizada del scheduler (cuando el scheduler esta habilitado).
  let schedulerWindowValid = false;
  let windowStart: Date | null = null;
  let windowEnd: Date | null = null;
  if (scheduleEnabled && scheduler) {
    if (
      isoValid(scheduler.windowStartAt) &&
      isoValid(scheduler.windowEndAt) &&
      typeof scheduler.cadenceHours === 'number' &&
      Number.isInteger(scheduler.cadenceHours) &&
      scheduler.cadenceHours >= 1 &&
      scheduler.cadenceHours <= 24 &&
      new Date(scheduler.windowStartAt).getTime() < new Date(scheduler.windowEndAt).getTime()
    ) {
      schedulerWindowValid = true;
      windowStart = new Date(scheduler.windowStartAt);
      windowEnd = new Date(scheduler.windowEndAt);
    } else {
      add('unknown', 'SCHEDULER_INVALID', 'Ventana/cadencia del scheduler invalida.');
    }
  }
  const preWindow =
    !standby &&
    schedulerWindowValid &&
    windowStart !== null &&
    now.getTime() < windowStart.getTime();

  // Estado/objetos de ultimo exito y manifiestos.
  const lastSuccessState = parseLastSuccess(snapshot.lastSuccess?.body);
  if (snapshot.lastSuccess?.readError) {
    if (snapshot.lastSuccess.readError === 'not_found') {
      add('critical', 'LAST_SUCCESS_MISSING', 'state/last-success.json no existe.');
    } else {
      add(
        'unknown',
        'LAST_SUCCESS_READ_FAILED',
        'No se pudo leer state/last-success.json.',
        safeCode(snapshot.lastSuccess.readError, 'R2_UNAVAILABLE'),
      );
    }
  } else if (!lastSuccessState) {
    add('critical', 'LAST_SUCCESS_INVALID', 'state/last-success.json invalido.');
  }

  const parsedManifests: Array<{ key: string; manifest: BackupManifestRecord | null }> = [];
  const publishedManifests: BackupManifestRecord[] = [];
  for (const entry of snapshot.manifests ?? []) {
    if (entry.readError && entry.readError !== 'not_found') {
      add(
        'unknown',
        'MANIFEST_READ_FAILED',
        'No se pudo leer un manifiesto.',
        safeCode(entry.readError, 'R2_UNAVAILABLE'),
      );
      continue;
    }
    const manifest = parseBackupManifest(entry.body);
    parsedManifests.push({ key: entry.key, manifest });
    if (manifest?.status === 'published') publishedManifests.push(manifest);
  }
  metrics.publishedManifests = publishedManifests.length;

  const historicalExpiration = classifyHistoricalLastSuccessExpiration({
    snapshot,
    now,
    standby,
    expectationValid,
    expectBackups,
    scheduleEnabled,
    schedulerDisabledConfirmed,
    lastSuccessState,
  });
  if (historicalExpiration.applies) {
    add(
      'warning',
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
      'Objeto referenciado por last-success ausente fuera de la ventana de retencion; expiracion esperada no confirmada.',
      historicalExpiration.key,
      historicalExpiration.threshold,
    );
  }
  const expectedHistoricalMissingKeys = historicalExpiration.applies
    ? new Set([historicalExpiration.key])
    : undefined;

  if (lastSuccessState) {
    const capturedAt = isoValid(lastSuccessState.capturedAt)
      ? lastSuccessState.capturedAt
      : lastSuccessState.updatedAt;
    if (standby || preWindow) {
      // Fuera de operacion esperada solo se reporta antiguedad informativa;
      // no se emiten CAPTURED_AT_MISSING, BACKUP_FRESHNESS ni RPO_GAP.
      if (preWindow) rpoEvaluation = 'NOT_EVALUATED_PRE_WINDOW';
      if (isoValid(capturedAt)) {
        const ageHours = (now.getTime() - new Date(capturedAt).getTime()) / HOUR_MS;
        metrics.lastBackupAgeHours = Math.max(0, ageHours);
      }
    } else {
      if (!isoValid(lastSuccessState.capturedAt)) {
        add('warning', 'CAPTURED_AT_MISSING', 'state/last-success.json sin capturedAt valido.');
      }
      if (isoValid(capturedAt)) {
        // Al cierre de la ventana autorizada la antiguedad se congela en
        // windowEnd para no generar falsos positivos por el orden de cierre.
        const ageReference =
          schedulerWindowValid && windowEnd && now.getTime() > windowEnd.getTime()
            ? windowEnd
            : now;
        const ageHours = (ageReference.getTime() - new Date(capturedAt).getTime()) / HOUR_MS;
        metrics.lastBackupAgeHours = Math.max(0, ageHours);
        if (ageHours >= FRESHNESS_CRITICAL_H) {
          add(
            'critical',
            'BACKUP_FRESHNESS',
            'Antiguedad de la instantanea recuperable supera el RPO de 24 h.',
            Math.round(ageHours * 10) / 10,
            FRESHNESS_CRITICAL_H,
          );
        } else if (ageHours >= FRESHNESS_WARNING_H) {
          add(
            'warning',
            'BACKUP_FRESHNESS',
            'Antiguedad de la instantanea recuperable supera el aviso de 20 h.',
            Math.round(ageHours * 10) / 10,
            FRESHNESS_WARNING_H,
          );
        }
        const captures = publishedManifests
          .map((manifest) => new Date(manifest.capturedAt).getTime())
          .filter((time) => Number.isFinite(time))
          .sort((a, b) => a - b);
        let maxGapHours = 0;
        for (let i = 1; i < captures.length; i += 1) {
          maxGapHours = Math.max(maxGapHours, (captures[i]! - captures[i - 1]!) / HOUR_MS);
        }
        metrics.rpoMaxGapHours = Math.round(maxGapHours * 10) / 10;
        if (maxGapHours >= FRESHNESS_CRITICAL_H) {
          add(
            'critical',
            'RPO_GAP',
            'Brecha entre instantaneas recuperables supera 24 h.',
            maxGapHours,
            FRESHNESS_CRITICAL_H,
          );
        } else if (maxGapHours >= FRESHNESS_WARNING_H) {
          add(
            'warning',
            'RPO_GAP',
            'Brecha entre instantaneas recuperables supera 20 h.',
            maxGapHours,
            FRESHNESS_WARNING_H,
          );
        }
      }
    }
  } else if (preWindow) {
    rpoEvaluation = 'NOT_EVALUATED_PRE_WINDOW';
  }

  const lastSuccessRef = referencesFromLastSuccess(lastSuccessState);
  if (lastSuccessRef) {
    for (const finding of detectBackupInconsistencies({
      manifests: parsedManifests,
      objects,
      lastSuccess: lastSuccessRef,
      jobStatusByReference: snapshot.jobStatusByReference,
      expectedHistoricalMissingKeys,
    })) {
      add(
        finding.severity,
        finding.code,
        'Inconsistencia entre manifiestos, objetos, last-success o job.',
        finding.key ?? null,
      );
    }
  } else {
    // Sin last-success valido se conserva deteccion de manifiestos/objetos.
    for (const finding of detectBackupInconsistencies({
      manifests: parsedManifests,
      objects,
      jobStatusByReference: snapshot.jobStatusByReference,
    })) {
      add(
        finding.severity,
        finding.code,
        'Inconsistencia entre manifiestos y objetos.',
        finding.key ?? null,
      );
    }
  }

  // Slots esperados y omitidos dentro de la ventana autorizada del scheduler.
  if (
    schedulerWindowValid &&
    scheduler &&
    windowStart &&
    windowEnd &&
    typeof scheduler.cadenceHours === 'number'
  ) {
    const end = now.getTime() < windowEnd.getTime() ? now : windowEnd;
    const expected = alignedSlots(windowStart, end, scheduler.cadenceHours);
    metrics.expectedSlots = expected.length;
    const covered = new Set(
      publishedManifests
        .map((manifest) => manifest.originalSlot)
        .filter((slot): slot is string => isoValid(slot)),
    );
    for (const slot of expected) {
      // Al cruzar el cierre de ventana no se reclaman slots posteriores a este.
      const slotReference = now.getTime() < windowEnd.getTime() ? now : windowEnd;
      if (slot.getTime() + SLOT_GRACE_MS > slotReference.getTime()) continue;
      if (covered.has(slot.toISOString())) continue;
      metrics.omittedSlots.push(slot.toISOString());
      const overdueMs = slotReference.getTime() - slot.getTime();
      if (overdueMs >= SLOT_CRITICAL_MS) {
        add(
          'critical',
          'SLOT_OMITTED',
          'Slot programado sin respaldo publicado.',
          slot.toISOString(),
          '30m',
        );
      } else {
        add(
          'warning',
          'SLOT_MISSING',
          'Slot programado aun sin respaldo publicado.',
          slot.toISOString(),
          '15m',
        );
      }
    }
  }

  // Almacenamiento R2 con estimacion conservadora (margen una sola vez).
  if (!snapshot.usage) {
    add('unknown', 'STORAGE_UNKNOWN', 'Metricas de almacenamiento no disponibles.');
  } else if (snapshot.usage.errorCode) {
    const code = safeCode(snapshot.usage.errorCode, 'R2_METRICS_ERROR');
    add(
      'unknown',
      code === 'R2_METRICS_AUTH' ? 'GRAPHQL_AUTH_ERROR' : 'STORAGE_METRICS_ERROR',
      'No se pudo obtener/validar almacenamiento R2 (fail-closed).',
      code,
    );
  } else {
    const usage = snapshot.usage;
    const bucketBytesNow =
      usage.bucketBytesNow ?? objects.reduce((total, object) => total + object.size, 0);
    const measuredAt = isoValid(usage.measuredAt) ? usage.measuredAt : null;
    if (!measuredAt) {
      add('unknown', 'STORAGE_MEASURED_AT_INVALID', 'metricas R2 sin measuredAt valido.');
    } else {
      try {
        const hasBreakdown =
          typeof usage.ownBucketGraphQLBytes === 'number' &&
          typeof usage.otherBucketsRawBytes === 'number';
        const evaluation = evaluateStorage({
          bucketBytes: bucketBytesNow,
          ...(hasBreakdown
            ? {
                ownBucketGraphQLBytes: usage.ownBucketGraphQLBytes,
                otherBucketsEstimatedBytes: usage.otherBucketsRawBytes,
              }
            : { accountUsageRawBytes: usage.accountRawBytes ?? 0 }),
          plannedBytes: 0,
          safetyMarginPct: usage.safetyMarginPct ?? DEFAULT_SAFETY_MARGIN_PCT,
          measuredAt,
        });
        metrics.storageProjectedBytes = evaluation.projectedBytes;
        if (evaluation.status === 'blocked' || evaluation.projectedBytes >= STORAGE_MAX_BYTES) {
          add(
            'critical',
            'STORAGE_BLOCKED',
            'Almacenamiento R2 proyectado >= 8 GB (bloqueo inclusivo).',
            evaluation.projectedBytes,
            STORAGE_MAX_BYTES,
          );
        } else if (
          evaluation.status === 'critical' ||
          evaluation.projectedBytes >= STORAGE_CRITICAL_BYTES
        ) {
          add(
            'critical',
            'STORAGE_CRITICAL',
            'Almacenamiento R2 proyectado >= 7 GB.',
            evaluation.projectedBytes,
            STORAGE_CRITICAL_BYTES,
          );
        } else if (
          evaluation.status === 'warning' ||
          evaluation.projectedBytes >= STORAGE_WARNING_BYTES
        ) {
          add(
            'warning',
            'STORAGE_WARNING',
            'Almacenamiento R2 proyectado >= 5 GB.',
            evaluation.projectedBytes,
            STORAGE_WARNING_BYTES,
          );
        }
      } catch {
        add('unknown', 'STORAGE_METRICS_INVALID', 'Metricas de almacenamiento inconsistentes.');
      }
    }
  }

  // Verificacion por descarga de objetos (SHA-256 y cabecera age).
  for (const check of snapshot.downloadChecks ?? []) {
    if (check.errorCode) {
      add(
        'unknown',
        'OBJECT_READ_FAILED',
        'No se pudo descargar/verificar un objeto referenciado.',
        safeCode(check.errorCode, 'R2_UNAVAILABLE'),
      );
      continue;
    }
    if (check.sha256Ok === false) {
      add('critical', 'OBJECT_SHA_MISMATCH', 'SHA-256 descargado no coincide.', check.key);
    }
    if (check.ageHeaderOk === false) {
      add('critical', 'OBJECT_AGE_HEADER_INVALID', 'Cabecera age invalida.', check.key);
    }
  }

  // Separacion explicita de estados del ultimo respaldo referenciado.
  if (!lastSuccessState || snapshot.lastSuccess?.readError) {
    metrics.lastSuccessState = 'UNKNOWN';
  } else {
    const referencedObjects = lastSuccessRef?.objects ?? [];
    const referencedKey = referencedObjects[0]?.key ?? null;
    metrics.historicalLastSuccessKey = referencedKey;
    if (!referencedKey || referencedObjects.length === 0) {
      metrics.lastSuccessState = 'NONE';
    } else {
      const inventory = new Map(objects.map((object) => [object.key, object.size]));
      const missingAny = referencedObjects.some((object) => !inventory.has(object.key));
      if (missingAny) {
        metrics.lastSuccessState = historicalExpiration.applies
          ? 'HISTORICAL_EXPIRATION_EXPECTED'
          : 'MISSING';
      } else {
        const allRecoverable = referencedObjects.every((referenced) => {
          const inventorySize = inventory.get(referenced.key);
          if (inventorySize === undefined) return false;
          const sizeMatches =
            referenced.sizeBytes === undefined || inventorySize === referenced.sizeBytes;
          const check = (snapshot.downloadChecks ?? []).find((item) => item.key === referenced.key);
          return (
            sizeMatches &&
            check !== undefined &&
            !check.errorCode &&
            check.sha256Ok === true &&
            check.ageHeaderOk === true
          );
        });
        metrics.lastSuccessState = allRecoverable ? 'RECOVERABLE' : 'UNKNOWN';
        metrics.recoverableBackupKey = allRecoverable ? referencedKey : null;
      }
    }
  }

  return finish();
}

export function sanitizedMonitorLine(finding: MonitorFinding): string {
  const level =
    finding.severity === 'critical' || finding.severity === 'unknown' ? 'error' : 'warning';
  return `::${level}::${finding.severity.toUpperCase()} ${finding.code} observed=${String(
    finding.observed ?? 'n/a',
  )} threshold=${String(finding.threshold ?? 'n/a')} ${finding.message}`;
}

function parseSnapshot(raw: unknown): MonitorSnapshot {
  const record = asObject(raw);
  if (!record || record.version !== 1 || !isoValid(record.now)) {
    throw new Error('MONITOR_FIXTURE_INVALID');
  }
  return record as unknown as MonitorSnapshot;
}

export async function runFixtureMonitor(path: string): Promise<MonitorEvaluation> {
  const raw = JSON.parse(await readFile(path, 'utf8')) as unknown;
  const snapshot = parseSnapshot(raw);
  return evaluateMonitorSnapshot(snapshot);
}

function safeReadError(error: unknown): string {
  if (error instanceof Error && /^[A-Z0-9_]+$/.test(error.message)) return error.message;
  return 'R2_UNAVAILABLE';
}

export function resolveExpectBackupsExpectation(value: string | undefined): boolean | 'invalid' {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === 'false') return false;
  if (normalized === 'true') return true;
  return 'invalid';
}

export type LiveMonitorCollectorDeps = {
  client?: Pick<R2Client, 'listObjects' | 'getObject'>;
  fetchUsage?: typeof fetchCloudflareR2GraphqlUsage;
  monotonicNow?: () => number;
};

export async function collectLiveMonitorSnapshot(
  env: Record<string, string | undefined> = process.env,
  now: Date = new Date(),
  deps: LiveMonitorCollectorDeps = {},
): Promise<MonitorSnapshot> {
  if (env.T37_MONITOR_LIVE_ENABLED !== 'true') {
    throw new Error('MONITOR_LIVE_DISABLED');
  }
  const bucket = env.R2_BUCKET?.trim();
  const endpoint = env.R2_ENDPOINT?.trim();
  const accessKeyId = env.R2_READONLY_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_READONLY_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error('MONITOR_LIVE_CONFIG_INVALID');
  }
  const client =
    deps.client ??
    new AwsCliR2Client({
      bucket,
      endpoint,
      accessKeyId,
      secretAccessKey,
      timeoutMs: 30_000,
    });
  const fetchUsage = deps.fetchUsage ?? fetchCloudflareR2GraphqlUsage;
  const monotonic = deps.monotonicNow ?? (() => performance.now());
  const measureElapsed = (startedMs: number): number => {
    const elapsed = monotonic() - startedMs;
    return Number.isFinite(elapsed) && elapsed >= 0 ? Math.ceil(elapsed) : -1;
  };
  const collectionStartedMs = monotonic();
  const snapshot: MonitorSnapshot = {
    version: 1,
    now: now.toISOString(),
    expectBackups: resolveExpectBackupsExpectation(env.T37_MONITOR_EXPECT_BACKUPS),
  };
  let objects: BucketObject[];
  try {
    objects = await client.listObjects();
  } catch (error) {
    snapshot.r2ReadError = safeReadError(error);
    return snapshot;
  }
  const inventoryDurationMs = measureElapsed(collectionStartedMs);
  const inventoryCollectedAt =
    inventoryDurationMs >= 0
      ? new Date(now.getTime() + inventoryDurationMs).toISOString()
      : now.toISOString();
  snapshot.objects = objects;
  snapshot.inventory = {
    complete: true,
    collectedAt: inventoryCollectedAt,
    durationMs: inventoryDurationMs,
  };
  snapshot.retentionPolicy = APPROVED_T37_RETENTION_POLICY;
  const inventory = new Set(objects.map((object) => object.key));

  const readJson = async (
    key: string,
  ): Promise<{ body: unknown | null; readError?: string | null }> => {
    if (!inventory.has(key)) return { body: null, readError: 'not_found' };
    try {
      return { body: JSON.parse((await client.getObject(key)).toString('utf8')) as unknown };
    } catch (error) {
      return { body: null, readError: safeReadError(error) };
    }
  };

  snapshot.heartbeat = await readJson(WORKER_STATUS_KEY);
  snapshot.lastSuccess = await readJson('state/last-success.json');
  const manifestKeys = objects
    .map((object) => object.key)
    .filter((key) => key.startsWith('state/manifests/') && key.endsWith('.json'))
    .sort();
  snapshot.manifests = [];
  for (const key of manifestKeys) {
    const read = await readJson(key);
    snapshot.manifests.push({ key, ...read });
  }

  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const metricsToken = env.CLOUDFLARE_R2_METRICS_API_TOKEN?.trim();
  if (accountId && metricsToken) {
    try {
      const usage = await fetchUsage({
        accountId,
        apiToken: metricsToken,
        now: () => now,
        maxAgeHours: 24,
        safetyMarginPct: DEFAULT_SAFETY_MARGIN_PCT,
        lookbackHours: 744,
        requiredBucket: bucket,
      });
      snapshot.usage = {
        provider: 'graphql',
        bucketBytesNow: objects.reduce((total, object) => total + object.size, 0),
        ownBucketGraphQLBytes: usage.hasBucketBreakdown ? usage.ownBucketRawBytes : undefined,
        otherBucketsRawBytes: usage.hasBucketBreakdown ? usage.otherBucketsRawBytes : undefined,
        accountRawBytes: usage.rawBytes,
        safetyMarginPct: usage.safetyMarginPct ?? DEFAULT_SAFETY_MARGIN_PCT,
        measuredAt: usage.measuredAt,
      };
    } catch (error) {
      snapshot.usage = {
        provider: 'graphql',
        errorCode: safeReadError(error),
        measuredAt: now.toISOString(),
      };
    }
  } else {
    snapshot.usage = null;
  }

  const lastState = parseLastSuccess(snapshot.lastSuccess.body);
  const ref = referencesFromLastSuccess(lastState);
  const firstObject = ref?.objects?.[0];
  snapshot.downloadChecks = [];
  // La ausencia ya establecida por un inventario completo se evalua sin GET
  // redundante. Si la clave figuraba en el inventario y desaparece antes de la
  // descarga, el fallo se conserva como error de lectura/desconocido.
  if (firstObject && inventory.has(firstObject.key)) {
    const metadata = Array.isArray(lastState?.objects)
      ? lastState.objects.find((item) => asObject(item)?.key === firstObject.key)
      : undefined;
    const expectedSha =
      typeof asObject(metadata)?.sha256 === 'string'
        ? (asObject(metadata)!.sha256 as string)
        : undefined;
    try {
      const body = await client.getObject(firstObject.key);
      const sha256 = createHash('sha256').update(body).digest('hex');
      const header = body.subarray(0, 21).toString('utf8');
      snapshot.downloadChecks.push({
        key: firstObject.key,
        sha256Ok: expectedSha ? sha256 === expectedSha : undefined,
        ageHeaderOk: header === 'age-encryption.org/v1',
        checkedAt: now.toISOString(),
      });
    } catch (error) {
      snapshot.downloadChecks.push({
        key: firstObject.key,
        errorCode: safeReadError(error),
      });
    }
  }
  if (snapshot.inventory) {
    snapshot.inventory.durationMs = measureElapsed(collectionStartedMs);
  }
  return snapshot;
}

function argument(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

export function monitorExitCode(evaluation: MonitorEvaluation): number {
  return evaluation.status === 'CRITICAL' || evaluation.status === 'UNKNOWN' ? 1 : 0;
}

async function main(argv: string[]): Promise<void> {
  const mode = argument(argv, '--mode') ?? process.env.MONITOR_MODE ?? 'fixture';
  let evaluation: MonitorEvaluation;
  let selfFailure = false;
  if (mode === 'live') {
    try {
      const snapshot = await collectLiveMonitorSnapshot(process.env);
      evaluation = evaluateMonitorSnapshot(snapshot);
    } catch {
      selfFailure = true;
      evaluation = {
        status: 'UNKNOWN',
        mode: 'OPERATIONAL',
        rpoEvaluation: 'EVALUATED',
        findings: [
          {
            severity: 'unknown',
            code: 'MONITOR_LIVE_UNAVAILABLE',
            message: 'Modo live deshabilitado o configuracion incompleta.',
          },
        ],
        metrics: {
          heartbeatAgeMinutes: null,
          lastBackupAgeHours: null,
          rpoMaxGapHours: null,
          storageProjectedBytes: null,
          expectedSlots: 0,
          omittedSlots: [],
          publishedManifests: 0,
          objects: 0,
        },
      };
    }
  } else if (mode === 'fixture') {
    const fixture =
      argument(argv, '--fixture') ??
      process.env.T37_MONITOR_FIXTURE_PATH ??
      'scripts/fixtures/t37-monitor-status.json';
    try {
      evaluation = await runFixtureMonitor(fixture);
    } catch {
      selfFailure = true;
      evaluation = {
        status: 'UNKNOWN',
        mode: 'OPERATIONAL',
        rpoEvaluation: 'EVALUATED',
        findings: [
          {
            severity: 'unknown',
            code: 'MONITOR_FIXTURE_INVALID',
            message: 'Fixture del monitor invalido o ausente.',
          },
        ],
        metrics: {
          heartbeatAgeMinutes: null,
          lastBackupAgeHours: null,
          rpoMaxGapHours: null,
          storageProjectedBytes: null,
          expectedSlots: 0,
          omittedSlots: [],
          publishedManifests: 0,
          objects: 0,
        },
      };
    }
  } else {
    selfFailure = true;
    evaluation = {
      status: 'UNKNOWN',
      mode: 'OPERATIONAL',
      rpoEvaluation: 'EVALUATED',
      findings: [
        {
          severity: 'unknown',
          code: 'MONITOR_MODE_INVALID',
          message: 'Modo de monitor invalido (fixture|live).',
        },
      ],
      metrics: {
        heartbeatAgeMinutes: null,
        lastBackupAgeHours: null,
        rpoMaxGapHours: null,
        storageProjectedBytes: null,
        expectedSlots: 0,
        omittedSlots: [],
        publishedManifests: 0,
        objects: 0,
      },
    };
  }
  for (const finding of evaluation.findings) console.log(sanitizedMonitorLine(finding));
  console.log(`MONITOR_STATUS=${evaluation.status}`);
  console.log(`MONITOR_MODE=${evaluation.mode}`);
  console.log(`MONITOR_RPO_EVALUATION=${evaluation.rpoEvaluation}`);
  console.log(`MONITOR_METRICS=${JSON.stringify(evaluation.metrics)}`);
  process.exitCode = selfFailure ? 2 : monitorExitCode(evaluation);
}

if (process.argv[1]?.endsWith('monitor.ts')) {
  await main(process.argv.slice(2));
}
