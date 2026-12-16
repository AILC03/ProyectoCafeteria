export const GB = 1_000_000_000;
export const STORAGE_WARNING_BYTES = 5 * GB;
export const STORAGE_CRITICAL_BYTES = 7 * GB;
export const STORAGE_MAX_BYTES = 8 * GB;
export const DEFAULT_USAGE_MAX_AGE_HOURS = 24;
/** Margen conservador para manifest, state/last-success y metadatos del guard. */
export const PREFLIGHT_METADATA_OVERHEAD_BYTES = 16 * 1024;

function nonNegativeSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0)
    throw new Error(`${name} debe ser un entero seguro.`);
  return value;
}

export function applyStorageSafetyMargin(bytes: number, safetyMarginPct: number): number {
  const base = nonNegativeSafeInteger(bytes, 'bytes');
  if (!Number.isInteger(safetyMarginPct) || safetyMarginPct < 0 || safetyMarginPct > 100) {
    throw new Error('safetyMarginPct fuera de rango.');
  }
  const adjusted = Math.ceil((base * (100 + safetyMarginPct)) / 100);
  if (!Number.isSafeInteger(adjusted) || adjusted < 0)
    throw new Error('Proyeccion de almacenamiento invalida.');
  return adjusted;
}

/**
 * Estimacion conservadora antes de pg_dump: usa el maximo permitido del archivo
 * cifrado por categoria GFS, incluye una copia adicional para objeto parcial/
 * temporal y el overhead de manifest/state. Devuelve bytes SIN margen de
 * seguridad: el margen se aplica una sola vez en evaluateStorage.
 */
export function estimatePreflightPlannedBytes(input: {
  maxEncryptedBytes: number;
  categories: number;
  metadataOverheadBytes?: number;
}): number {
  const maxEncryptedBytes = nonNegativeSafeInteger(input.maxEncryptedBytes, 'maxEncryptedBytes');
  if (maxEncryptedBytes === 0) throw new Error('maxEncryptedBytes debe ser positivo.');
  if (!Number.isInteger(input.categories) || input.categories < 1 || input.categories > 4) {
    throw new Error('categories fuera de rango.');
  }
  const metadataBytes = nonNegativeSafeInteger(
    input.metadataOverheadBytes ?? PREFLIGHT_METADATA_OVERHEAD_BYTES,
    'metadataOverheadBytes',
  );
  const raw = maxEncryptedBytes * input.categories + maxEncryptedBytes + metadataBytes;
  if (!Number.isSafeInteger(raw)) throw new Error('Proyeccion de almacenamiento invalida.');
  return raw;
}

/**
 * Proyeccion antes del upload con el tamano real del cifrado, categorias GFS,
 * manifest/state y una copia conservadora para posible objeto parcial. Devuelve
 * bytes SIN margen de seguridad: el margen se aplica en evaluateStorage.
 */
export function computeUploadPlannedBytes(input: {
  encryptedBytes: number;
  categories: number;
  manifestBytes: number;
  stateBytes: number;
}): number {
  const encryptedBytes = nonNegativeSafeInteger(input.encryptedBytes, 'encryptedBytes');
  if (!Number.isInteger(input.categories) || input.categories < 1 || input.categories > 4) {
    throw new Error('categories fuera de rango.');
  }
  const manifestBytes = nonNegativeSafeInteger(input.manifestBytes, 'manifestBytes');
  const stateBytes = nonNegativeSafeInteger(input.stateBytes, 'stateBytes');
  const raw = encryptedBytes * input.categories + encryptedBytes + manifestBytes + stateBytes;
  if (!Number.isSafeInteger(raw)) throw new Error('Proyeccion de almacenamiento invalida.');
  return raw;
}

export type BucketObject = { key: string; size: number };
export type BackupCategory = 'daily' | 'intraday' | 'weekly' | 'monthly';

export type BucketSummary = {
  totalBytes: number;
  totalObjects: number;
  backupBytes: number;
  backupObjects: number;
  stateBytes: number;
  stateObjects: number;
  manifestBytes: number;
  manifestObjects: number;
  syntheticBytes: number;
  syntheticObjects: number;
};

export type StorageStatus = 'ok' | 'warning' | 'critical' | 'blocked';
export type StorageBasis =
  'bucket_inventory_plus_graphql_breakdown' | 'bucket_inventory_plus_account_upper_bound';

export type StorageEvaluation = {
  status: StorageStatus;
  basis: StorageBasis;
  bucketBytes: number;
  ownBucketGraphQLBytes: number | null;
  ownBucketEstimateBytes: number;
  otherBucketsEstimatedBytes: number;
  currentEstimateBytes: number;
  plannedBytes: number;
  safetyMarginPct: number;
  projectedBytes: number;
  warningBytes: number;
  criticalBytes: number;
  maxBytes: number;
  measuredAt: string;
};

const BACKUP_KEY = /^postgres\/(daily|intraday|weekly|monthly)\/[^/]+\.dump\.age$/;

export function isBackupKey(key: string): boolean {
  return BACKUP_KEY.test(key);
}

export function summarizeBucket(objects: BucketObject[]): BucketSummary {
  const summary: BucketSummary = {
    totalBytes: 0,
    totalObjects: objects.length,
    backupBytes: 0,
    backupObjects: 0,
    stateBytes: 0,
    stateObjects: 0,
    manifestBytes: 0,
    manifestObjects: 0,
    syntheticBytes: 0,
    syntheticObjects: 0,
  };
  for (const object of objects) {
    if (!Number.isSafeInteger(object.size) || object.size < 0)
      throw new Error(`Tamano de objeto invalido: ${object.key}`);
    summary.totalBytes += object.size;
    if (isBackupKey(object.key)) {
      summary.backupBytes += object.size;
      summary.backupObjects += 1;
    } else if (
      object.key === 'state/last-success.json' ||
      object.key.startsWith('state/manifests/')
    ) {
      summary.stateBytes += object.size;
      summary.stateObjects += 1;
      if (object.key.startsWith('state/manifests/')) {
        summary.manifestBytes += object.size;
        summary.manifestObjects += 1;
      }
    } else {
      summary.syntheticBytes += object.size;
      summary.syntheticObjects += 1;
    }
  }
  return summary;
}

export function parseAccountUsage(
  env: Record<string, string | undefined>,
  now: Date = new Date(),
  maxAgeHours: number = DEFAULT_USAGE_MAX_AGE_HOURS,
): { usageBytes: number; measuredAt: string } {
  const rawBytes = env.R2_ACCOUNT_USAGE_BYTES?.trim();
  const rawMeasured = env.R2_ACCOUNT_USAGE_MEASURED_AT?.trim();
  if (!rawBytes) throw new Error('Falta R2_ACCOUNT_USAGE_BYTES.');
  if (!/^\d+$/.test(rawBytes))
    throw new Error('R2_ACCOUNT_USAGE_BYTES debe ser un entero no negativo.');
  if (!rawMeasured) throw new Error('Falta R2_ACCOUNT_USAGE_MEASURED_AT.');
  const measured = new Date(rawMeasured);
  if (Number.isNaN(measured.getTime()))
    throw new Error('R2_ACCOUNT_USAGE_MEASURED_AT no es una fecha ISO valida.');
  const ageMs = now.getTime() - measured.getTime();
  if (ageMs < -5 * 60_000) throw new Error('R2_ACCOUNT_USAGE_MEASURED_AT esta en el futuro.');
  if (ageMs > maxAgeHours * 3_600_000)
    throw new Error(
      `medicion R2 desactualizada: supera ${maxAgeHours} h; actualizar desde Dashboard.`,
    );
  return { usageBytes: Number(rawBytes), measuredAt: measured.toISOString() };
}

/**
 * Estimacion conservadora de almacenamiento:
 *   ownBucketEstimate = max(bucketBytesNow, ownBucketGraphQL)
 *   currentEstimate = ownBucketEstimate + otherBucketsEstimate
 *   projectedUsage = currentEstimate * safetyMargin + plannedBytes
 *
 * El margen se aplica una sola vez (a currentEstimate; plannedBytes ya es
 * conservador y no lleva margen). Si el proveedor no ofrece desglose por
 * bucket, se usa una cota superior: el bucket propio fresco + toda la muestra
 * de cuenta como estimacion de otros buckets (puede sobreestimar; nunca
 * subestimar por el propio bucket). La ausencia de cualquier fuente fiable
 * falla cerrado.
 */
export function evaluateStorage(input: {
  bucketBytes: number;
  ownBucketGraphQLBytes?: number | null;
  otherBucketsEstimatedBytes?: number | null;
  accountUsageRawBytes?: number | null;
  plannedBytes: number;
  safetyMarginPct: number;
  measuredAt: string;
}): StorageEvaluation {
  const bucketBytes = nonNegativeSafeInteger(input.bucketBytes, 'bucketBytes');
  const plannedBytes = nonNegativeSafeInteger(input.plannedBytes, 'plannedBytes');
  if (
    !Number.isInteger(input.safetyMarginPct) ||
    input.safetyMarginPct < 0 ||
    input.safetyMarginPct > 100
  ) {
    throw new Error('safetyMarginPct fuera de rango.');
  }
  if (!input.measuredAt || Number.isNaN(new Date(input.measuredAt).getTime())) {
    throw new Error('measuredAt invalido.');
  }

  let basis: StorageBasis;
  let ownBucketGraphQLBytes: number | null = null;
  let ownBucketEstimateBytes: number;
  let otherBucketsEstimatedBytes: number;

  const hasBreakdown =
    input.ownBucketGraphQLBytes !== undefined &&
    input.ownBucketGraphQLBytes !== null &&
    input.otherBucketsEstimatedBytes !== undefined &&
    input.otherBucketsEstimatedBytes !== null;

  if (hasBreakdown) {
    ownBucketGraphQLBytes = nonNegativeSafeInteger(
      input.ownBucketGraphQLBytes!,
      'ownBucketGraphQLBytes',
    );
    otherBucketsEstimatedBytes = nonNegativeSafeInteger(
      input.otherBucketsEstimatedBytes!,
      'otherBucketsEstimatedBytes',
    );
    ownBucketEstimateBytes = Math.max(bucketBytes, ownBucketGraphQLBytes);
    basis = 'bucket_inventory_plus_graphql_breakdown';
  } else {
    if (input.accountUsageRawBytes === undefined || input.accountUsageRawBytes === null) {
      throw new Error('R2_STORAGE_METRICS_INCOMPLETE');
    }
    const accountRaw = nonNegativeSafeInteger(input.accountUsageRawBytes, 'accountUsageRawBytes');
    // Sin desglose no se conoce la parte de otros buckets: sumar la muestra
    // completa al bucket fresco es una cota superior deliberada (puede
    // duplicar el propio bucket, nunca lo omite).
    ownBucketEstimateBytes = bucketBytes;
    otherBucketsEstimatedBytes = accountRaw;
    basis = 'bucket_inventory_plus_account_upper_bound';
  }

  const currentEstimateBytes = ownBucketEstimateBytes + otherBucketsEstimatedBytes;
  if (!Number.isSafeInteger(currentEstimateBytes))
    throw new Error('Estimacion de almacenamiento invalida.');
  const marginedCurrent = applyStorageSafetyMargin(currentEstimateBytes, input.safetyMarginPct);
  const projectedBytes = marginedCurrent + plannedBytes;
  if (!Number.isSafeInteger(projectedBytes))
    throw new Error('Proyeccion de almacenamiento invalida.');

  const status: StorageStatus =
    projectedBytes >= STORAGE_MAX_BYTES
      ? 'blocked'
      : projectedBytes >= STORAGE_CRITICAL_BYTES
        ? 'critical'
        : projectedBytes >= STORAGE_WARNING_BYTES
          ? 'warning'
          : 'ok';

  return {
    status,
    basis,
    bucketBytes,
    ownBucketGraphQLBytes,
    ownBucketEstimateBytes,
    otherBucketsEstimatedBytes,
    currentEstimateBytes,
    plannedBytes,
    safetyMarginPct: input.safetyMarginPct,
    projectedBytes,
    warningBytes: STORAGE_WARNING_BYTES,
    criticalBytes: STORAGE_CRITICAL_BYTES,
    maxBytes: STORAGE_MAX_BYTES,
    measuredAt: new Date(input.measuredAt).toISOString(),
  };
}

export function gfsCategories(now: Date = new Date()): BackupCategory[] {
  const hour = now.getUTCHours();
  if (hour < 12) return ['intraday'];
  const categories: BackupCategory[] = ['daily'];
  if (now.getUTCDay() === 0) categories.push('weekly');
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  if (tomorrow.getUTCDate() === 1) categories.push('monthly');
  return categories;
}

export function rotationPlan(
  objects: BucketObject[],
  category: BackupCategory,
  keep: number,
): { keep: string[]; remove: string[] } {
  if (!Number.isInteger(keep) || keep < 1) throw new Error('keep debe ser un entero positivo.');
  const prefix = `postgres/${category}/`;
  const keys = objects
    .map((object) => object.key)
    .filter((key) => key.startsWith(prefix) && isBackupKey(key))
    .sort((a, b) => b.localeCompare(a));
  return { keep: keys.slice(0, keep), remove: keys.slice(keep) };
}

export type BucketListingPage = {
  objects: BucketObject[];
  isTruncated: boolean;
  nextContinuationToken?: string;
};

export function parseBucketListingPage(input: unknown): BucketListingPage {
  if (typeof input !== 'object' || input === null) throw new Error('Listado R2 invalido.');
  const record = input as {
    Contents?: unknown;
    IsTruncated?: unknown;
    NextContinuationToken?: unknown;
  };
  if (typeof record.IsTruncated !== 'boolean')
    throw new Error('Listado R2 sin IsTruncated valido.');
  if (record.Contents !== undefined && !Array.isArray(record.Contents)) {
    throw new Error('Contents R2 invalido.');
  }
  const entries = (record.Contents as unknown[] | undefined) ?? [];
  const objects = entries.map((entry) => {
    if (typeof entry !== 'object' || entry === null) throw new Error('Objeto R2 invalido.');
    const object = entry as { Key?: unknown; Size?: unknown };
    if (typeof object.Key !== 'string' || object.Key.length === 0)
      throw new Error('Objeto R2 sin Key.');
    const size = typeof object.Size === 'string' ? Number(object.Size) : object.Size;
    if (!Number.isSafeInteger(size) || (size as number) < 0)
      throw new Error(`Objeto R2 con Size invalido: ${object.Key}`);
    return { key: object.Key, size: size as number };
  });
  if (!record.IsTruncated) {
    return { objects, isTruncated: false };
  }
  if (typeof record.NextContinuationToken !== 'string' || !record.NextContinuationToken.trim()) {
    throw new Error('R2_LISTING_INCOMPLETE');
  }
  return {
    objects,
    isTruncated: true,
    nextContinuationToken: record.NextContinuationToken,
  };
}

export function parseBucketListing(input: unknown): BucketObject[] {
  const page = parseBucketListingPage(input);
  if (page.isTruncated) {
    throw new Error(
      'El listado R2 esta truncado; se requiere paginacion antes de calcular almacenamiento/rotacion.',
    );
  }
  return page.objects;
}

export function formatStorageLines(evaluation: StorageEvaluation, summary: BucketSummary): string {
  return [
    `STORAGE_STATUS=${evaluation.status}`,
    `STORAGE_BASIS=${evaluation.basis}`,
    `BUCKET_BYTES=${evaluation.bucketBytes}`,
    `BUCKET_OBJECTS=${summary.totalObjects}`,
    `OWN_BUCKET_GRAPHQL_BYTES=${evaluation.ownBucketGraphQLBytes ?? 'n/a'}`,
    `OWN_BUCKET_ESTIMATE_BYTES=${evaluation.ownBucketEstimateBytes}`,
    `OTHER_BUCKETS_ESTIMATE_BYTES=${evaluation.otherBucketsEstimatedBytes}`,
    `CURRENT_ESTIMATE_BYTES=${evaluation.currentEstimateBytes}`,
    `BACKUP_BYTES=${summary.backupBytes}`,
    `BACKUP_OBJECTS=${summary.backupObjects}`,
    `STATE_BYTES=${summary.stateBytes}`,
    `STATE_OBJECTS=${summary.stateObjects}`,
    `MANIFEST_BYTES=${summary.manifestBytes}`,
    `MANIFEST_OBJECTS=${summary.manifestObjects}`,
    `SYNTHETIC_BYTES=${summary.syntheticBytes}`,
    `SYNTHETIC_OBJECTS=${summary.syntheticObjects}`,
    `PLANNED_BYTES=${evaluation.plannedBytes}`,
    `SAFETY_MARGIN_PCT=${evaluation.safetyMarginPct}`,
    `PROJECTED_BYTES=${evaluation.projectedBytes}`,
    `ACCOUNT_MEASURED_AT=${evaluation.measuredAt}`,
    `WARNING_BYTES=${evaluation.warningBytes}`,
    `CRITICAL_BYTES=${evaluation.criticalBytes}`,
    `MAX_BYTES=${evaluation.maxBytes}`,
  ].join('\n');
}
