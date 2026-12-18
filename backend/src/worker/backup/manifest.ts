import { isBackupKey, type BackupCategory, type BucketObject } from './guard.js';
import type { BackupTrigger } from './schedule.js';

export const MANIFEST_PREFIX = 'state/manifests/';
export const MANIFEST_VERSION = 1;

export type BackupManifestStatus = 'verified' | 'published' | 'state_publish_failed';

export type BackupManifestObject = {
  key: string;
  category: BackupCategory;
  sizeBytes: number;
  sha256: string;
  verified: true;
};

export type BackupManifestRecord = {
  version: typeof MANIFEST_VERSION;
  backupId: string;
  jobReference: string;
  trigger: BackupTrigger;
  originalSlot: string | null;
  capturedAt: string;
  createdAt: string;
  omittedSlots: string[];
  dumpBytes: number;
  encryptedBytes: number;
  sha256: string;
  encryption: 'age';
  dumpFormat: 'pg_dump-custom';
  categories: BackupCategory[];
  objects: BackupManifestObject[];
  status: BackupManifestStatus;
  stateKey: 'state/last-success.json';
  manifestUpdatedAt: string;
};

export function backupManifestKey(backupId: string): string {
  return `${MANIFEST_PREFIX}${backupId}.json`;
}

export function serializeManifest(record: BackupManifestRecord): Buffer {
  return Buffer.from(JSON.stringify(record), 'utf8');
}

export function createBackupManifestRecord(input: {
  backupId: string;
  jobReference: string;
  trigger: BackupTrigger;
  originalSlot: string | null;
  capturedAt: string;
  createdAt: string;
  omittedSlots?: string[];
  dumpBytes: number;
  encryptedBytes: number;
  sha256: string;
  categories: BackupCategory[];
  objects: BackupManifestObject[];
  status: BackupManifestStatus;
  manifestUpdatedAt?: string;
}): BackupManifestRecord {
  return {
    version: MANIFEST_VERSION,
    backupId: input.backupId,
    jobReference: input.jobReference,
    trigger: input.trigger,
    originalSlot: input.originalSlot,
    capturedAt: input.capturedAt,
    createdAt: input.createdAt,
    omittedSlots: [...(input.omittedSlots ?? [])],
    dumpBytes: input.dumpBytes,
    encryptedBytes: input.encryptedBytes,
    sha256: input.sha256,
    encryption: 'age',
    dumpFormat: 'pg_dump-custom',
    categories: input.categories,
    objects: input.objects,
    status: input.status,
    stateKey: 'state/last-success.json',
    manifestUpdatedAt: input.manifestUpdatedAt ?? input.capturedAt,
  };
}

export const MANIFEST_MIN_RETENTION_DAYS = 120;
export const MANIFEST_MIN_RETENTION_MS = MANIFEST_MIN_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const MANIFEST_STATUSES = new Set<BackupManifestStatus>([
  'verified',
  'published',
  'state_publish_failed',
]);
const CATEGORIES = new Set<BackupCategory>(['daily', 'intraday', 'weekly', 'monthly']);
const SHA256 = /^[a-f0-9]{64}$/i;

function validIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime());
}

export function parseBackupManifest(value: unknown): BackupManifestRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.version !== MANIFEST_VERSION) return null;
  if (typeof record.backupId !== 'string' || !record.backupId.trim()) return null;
  if (typeof record.jobReference !== 'string' || !record.jobReference.trim()) return null;
  if (!['manual', 'scheduled', 'catchup'].includes(String(record.trigger))) return null;
  if (record.originalSlot !== null && !validIsoDate(record.originalSlot)) return null;
  if (!validIsoDate(record.capturedAt) || !validIsoDate(record.createdAt)) return null;
  if (!validIsoDate(record.manifestUpdatedAt)) return null;
  if (
    typeof record.dumpBytes !== 'number' ||
    !Number.isSafeInteger(record.dumpBytes) ||
    record.dumpBytes < 0 ||
    typeof record.encryptedBytes !== 'number' ||
    !Number.isSafeInteger(record.encryptedBytes) ||
    record.encryptedBytes <= 0 ||
    typeof record.sha256 !== 'string' ||
    !SHA256.test(record.sha256) ||
    !MANIFEST_STATUSES.has(record.status as BackupManifestStatus)
  ) {
    return null;
  }
  if (!Array.isArray(record.categories) || !record.categories.length) return null;
  if (!record.categories.every((category) => CATEGORIES.has(category as BackupCategory)))
    return null;
  if (!Array.isArray(record.objects) || !record.objects.length) return null;
  const objects: BackupManifestObject[] = [];
  for (const item of record.objects) {
    if (typeof item !== 'object' || item === null) return null;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.key !== 'string' ||
      !isBackupKey(obj.key) ||
      !CATEGORIES.has(obj.category as BackupCategory) ||
      typeof obj.sizeBytes !== 'number' ||
      !Number.isSafeInteger(obj.sizeBytes) ||
      obj.sizeBytes <= 0 ||
      typeof obj.sha256 !== 'string' ||
      !SHA256.test(obj.sha256) ||
      obj.verified !== true
    ) {
      return null;
    }
    objects.push(obj as unknown as BackupManifestObject);
  }
  const omittedSlots = Array.isArray(record.omittedSlots)
    ? record.omittedSlots.filter((slot): slot is string => validIsoDate(slot))
    : [];
  return {
    ...(record as unknown as BackupManifestRecord),
    omittedSlots,
  };
}

export type ManifestRetentionPlan = {
  keep: string[];
  eligibleForReview: string[];
  reasons: Record<string, string>;
};

/**
 * Politica local de retencion de manifiestos (no elimina objetos):
 * - retencion minima de 120 dias desde manifestUpdatedAt (o capturedAt);
 * - conservar mientras exista algun objeto de respaldo asociado en el inventario;
 * - un manifiesto invalido o con fecha invalida se conserva por seguridad.
 * Los manifiestos elegibles para revision solo pueden descartarse tras
 * reconciliacion autorizada, nunca por rotacion automatica.
 */
export function planManifestRetention(input: {
  manifests: Array<{ key: string; manifest: BackupManifestRecord | null }>;
  objects: BucketObject[];
  now: Date;
  minRetentionDays?: number;
}): ManifestRetentionPlan {
  if (Number.isNaN(input.now.getTime())) throw new Error('now invalido.');
  const minDays = input.minRetentionDays ?? MANIFEST_MIN_RETENTION_DAYS;
  if (!Number.isFinite(minDays) || minDays < 0) throw new Error('minRetentionDays invalido.');
  const inventory = new Map(input.objects.map((object) => [object.key, object.size]));
  const keep: string[] = [];
  const eligibleForReview: string[] = [];
  const reasons: Record<string, string> = {};
  for (const entry of input.manifests) {
    const manifest = entry.manifest;
    if (!manifest) {
      keep.push(entry.key);
      reasons[entry.key] = 'invalid_manifest';
      continue;
    }
    if (!inventory.has(entry.key)) {
      keep.push(entry.key);
      reasons[entry.key] = 'manifest_object_missing';
      continue;
    }
    const associated = manifest.objects.filter((object) => inventory.has(object.key));
    if (associated.length > 0) {
      keep.push(entry.key);
      reasons[entry.key] = 'associated_backup_exists';
      continue;
    }
    const updatedAt = new Date(manifest.manifestUpdatedAt ?? manifest.capturedAt).getTime();
    if (!Number.isFinite(updatedAt)) {
      keep.push(entry.key);
      reasons[entry.key] = 'invalid_timestamp';
      continue;
    }
    if (input.now.getTime() - updatedAt < minDays * 24 * 60 * 60 * 1000) {
      keep.push(entry.key);
      reasons[entry.key] = 'min_retention';
      continue;
    }
    eligibleForReview.push(entry.key);
    reasons[entry.key] = 'min_retention_elapsed_no_associated_objects';
  }
  return { keep, eligibleForReview, reasons };
}

export type BackupInconsistency = {
  code: string;
  severity: 'warning' | 'critical';
  key?: string;
};

export type LastSuccessReference = {
  backupId?: string | null;
  jobReference?: string | null;
  objects?: Array<{ key: string; sizeBytes?: number }>;
};

/**
 * Detecta inconsistencias entre manifiestos, inventario S3, last-success y,
 * cuando se conoce, estado del job. Un objeto no referenciado por last-success
 * pero si por un manifiesto historico es valido; solo se denuncia como
 * potencial huerfano si ningun manifiesto ni last-success lo referencia.
 */
export function detectBackupInconsistencies(input: {
  manifests: Array<{ key: string; manifest: BackupManifestRecord | null }>;
  objects: BucketObject[];
  lastSuccess?: LastSuccessReference | null;
  jobStatusByReference?: Record<string, string>;
  /**
   * Claves de last-success ya clasificadas de forma explicita como ausencia
   * historica esperada por el evaluador (solo STANDBY y con todas sus
   * condiciones). No afecta manifiestos ni otros objetos referenciados.
   */
  expectedHistoricalMissingKeys?: ReadonlySet<string>;
}): BackupInconsistency[] {
  const findings: BackupInconsistency[] = [];
  const inventory = new Map(input.objects.map((object) => [object.key, object.size]));
  const manifestByBackupId = new Map<string, BackupManifestRecord>();
  const publishedReferenced = new Set<string>();
  const allManifestReferenced = new Set<string>();

  for (const entry of input.manifests) {
    const manifest = entry.manifest;
    if (!manifest) {
      findings.push({ code: 'MANIFEST_INVALID', severity: 'critical', key: entry.key });
      continue;
    }
    manifestByBackupId.set(manifest.backupId, manifest);
    if (manifest.status === 'state_publish_failed') {
      findings.push({
        code: 'MANIFEST_STATE_PUBLISH_FAILED',
        severity: 'critical',
        key: entry.key,
      });
    } else if (manifest.status === 'verified') {
      findings.push({ code: 'MANIFEST_NOT_PUBLISHED', severity: 'warning', key: entry.key });
    }
    if (manifest.objects.length === 0) {
      findings.push({ code: 'MANIFEST_NO_OBJECTS', severity: 'critical', key: entry.key });
    }
    for (const object of manifest.objects) {
      allManifestReferenced.add(object.key);
      if (manifest.status === 'published') publishedReferenced.add(object.key);
      const size = inventory.get(object.key);
      if (size === undefined) {
        findings.push({
          code: 'MANIFEST_OBJECT_MISSING',
          severity: 'critical',
          key: object.key,
        });
      } else if (size !== object.sizeBytes) {
        findings.push({
          code: 'MANIFEST_OBJECT_SIZE_MISMATCH',
          severity: 'critical',
          key: object.key,
        });
      }
    }
  }

  const lastSuccessReferenced = new Set<string>();
  if (input.lastSuccess) {
    for (const object of input.lastSuccess.objects ?? []) {
      lastSuccessReferenced.add(object.key);
      const size = inventory.get(object.key);
      if (size === undefined) {
        if (!input.expectedHistoricalMissingKeys?.has(object.key)) {
          findings.push({
            code: 'LAST_SUCCESS_OBJECT_MISSING',
            severity: 'critical',
            key: object.key,
          });
        }
      } else if (object.sizeBytes !== undefined && size !== object.sizeBytes) {
        findings.push({
          code: 'LAST_SUCCESS_OBJECT_SIZE_MISMATCH',
          severity: 'critical',
          key: object.key,
        });
      }
    }
    const manifest = input.lastSuccess.backupId
      ? manifestByBackupId.get(input.lastSuccess.backupId)
      : undefined;
    if (input.lastSuccess.backupId && !manifest) {
      findings.push({
        code: 'LAST_SUCCESS_MANIFEST_MISSING',
        severity: 'critical',
        key: `state/manifests/${input.lastSuccess.backupId}.json`,
      });
    }
    if (
      manifest &&
      input.lastSuccess.jobReference &&
      manifest.jobReference !== input.lastSuccess.jobReference
    ) {
      findings.push({ code: 'LAST_SUCCESS_JOB_MISMATCH', severity: 'critical' });
    }
    if (input.lastSuccess.jobReference && input.jobStatusByReference) {
      const status = input.jobStatusByReference[input.lastSuccess.jobReference];
      if (status && status !== 'SUCCEEDED') {
        findings.push({ code: 'LAST_SUCCESS_JOB_NOT_SUCCEEDED', severity: 'critical' });
      }
    }
  }

  for (const object of input.objects) {
    if (!isBackupKey(object.key)) continue;
    if (publishedReferenced.has(object.key)) continue;
    if (allManifestReferenced.has(object.key)) {
      findings.push({
        code: 'OBJECT_IN_UNPUBLISHED_MANIFEST',
        severity: 'warning',
        key: object.key,
      });
      continue;
    }
    if (lastSuccessReferenced.has(object.key)) continue;
    findings.push({
      code: 'UNREFERENCED_BACKUP_OBJECT',
      severity: 'warning',
      key: object.key,
    });
  }

  return findings;
}
