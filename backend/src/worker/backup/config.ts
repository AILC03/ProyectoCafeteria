import { validateBackupDatabaseTls, type BackupTlsConfig } from './tls.js';

export type R2MetricsProvider = 'rest' | 'graphql' | 'manual';

export type BackupConfig = {
  enabled: boolean;
  scheduleEnabled: boolean;
  runOnStart: boolean;
  cadenceHours: number;
  windowStartAt?: Date;
  windowEndAt?: Date;
  catchUpGraceMs: number;
  manualRequestId: string;
  databaseUrl?: string;
  tls?: BackupTlsConfig;
  requireVerifyFull: boolean;
  ageRecipient?: string;
  r2Bucket?: string;
  r2Endpoint?: string;
  r2AccessKeyId?: string;
  r2SecretAccessKey?: string;
  cloudflareAccountId?: string;
  cloudflareMetricsToken?: string;
  metricsProvider: R2MetricsProvider;
  graphqlMaxAgeHours: number;
  graphqlSafetyMarginPct: number;
  graphqlLookbackHours: number;
  accountUsageBytes?: string;
  accountUsageMeasuredAt?: string;
  minFreeBytes: number;
  maxDumpBytes: number;
  maxEncryptedBytes: number;
  maxTempBytes: number;
  minMemoryBytes: number;
  memoryWarnPct: number;
  memoryCriticalPct: number;
  memoryCancelPct: number;
  monitorIntervalMs: number;
  childNice: number;
  timeoutMs: number;
  pollMs: number;
  maxAttempts: number;
  leaseMs: number;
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

function metricsProvider(
  env: Record<string, string | undefined>,
  hasToken: boolean,
  hasAccount: boolean,
): R2MetricsProvider {
  const raw = env.BACKUP_R2_METRICS_PROVIDER?.trim().toLowerCase() || 'auto';
  if (raw === 'auto') return hasToken && hasAccount ? 'rest' : 'manual';
  if (raw === 'rest' || raw === 'graphql' || raw === 'manual') return raw;
  throw new Error('BACKUP_R2_METRICS_PROVIDER debe ser auto, rest, graphql o manual.');
}

function optionalDate(env: Record<string, string | undefined>, name: string): Date | undefined {
  const raw = env[name]?.trim();
  if (!raw) return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new Error(`${name} debe ser una fecha ISO valida.`);
  return date;
}

export function parseBackupConfig(env: Record<string, string | undefined>): BackupConfig {
  const enabled = bool(env, 'BACKUP_ENABLED');
  const requireVerifyFull = bool(env, 'BACKUP_REQUIRE_VERIFY_FULL');
  const scheduleEnabled = enabled && bool(env, 'BACKUP_SCHEDULE_ENABLED');
  const runOnStart = enabled && bool(env, 'BACKUP_RUN_ON_START');
  const cadenceHours = int(env, 'BACKUP_CADENCE_HOURS', 12, 1, 24);
  const windowStartAt = optionalDate(env, 'BACKUP_WINDOW_START_AT');
  const windowEndAt = optionalDate(env, 'BACKUP_WINDOW_END_AT');
  if ((windowStartAt && !windowEndAt) || (!windowStartAt && windowEndAt)) {
    throw new Error('BACKUP_WINDOW_START_AT y BACKUP_WINDOW_END_AT deben definirse juntos.');
  }
  if (windowStartAt && windowEndAt && windowStartAt.getTime() >= windowEndAt.getTime()) {
    throw new Error('BACKUP_WINDOW_START_AT debe ser anterior a BACKUP_WINDOW_END_AT.');
  }
  if (scheduleEnabled && (!windowStartAt || !windowEndAt)) {
    throw new Error(
      'BACKUP_WINDOW_START_AT y BACKUP_WINDOW_END_AT son obligatorios con BACKUP_SCHEDULE_ENABLED=true.',
    );
  }
  const catchUpGraceMs = int(env, 'BACKUP_CATCHUP_GRACE_MS', 5 * 60 * 1000, 0, 60 * 60 * 1000);
  const cloudflareAccountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const cloudflareMetricsToken = env.CLOUDFLARE_R2_METRICS_API_TOKEN?.trim();
  const graphqlMaxAgeHours = int(env, 'BACKUP_R2_GRAPHQL_MAX_AGE_HOURS', 24, 1, 744);
  const graphqlSafetyMarginPct = int(env, 'BACKUP_R2_GRAPHQL_SAFETY_MARGIN_PCT', 20, 0, 100);
  const graphqlLookbackHours = int(env, 'BACKUP_R2_GRAPHQL_LOOKBACK_HOURS', 744, 1, 744);
  if (graphqlLookbackHours < graphqlMaxAgeHours) {
    throw new Error('BACKUP_R2_GRAPHQL_LOOKBACK_HOURS debe ser mayor o igual a MAX_AGE_HOURS.');
  }
  const provider = metricsProvider(
    env,
    Boolean(cloudflareMetricsToken),
    Boolean(cloudflareAccountId),
  );
  const config: BackupConfig = {
    enabled,
    scheduleEnabled,
    runOnStart,
    cadenceHours,
    windowStartAt,
    windowEndAt,
    catchUpGraceMs,
    manualRequestId: env.BACKUP_MANUAL_REQUEST_ID?.trim() || 'manual-start',
    databaseUrl: env.BACKUP_DATABASE_URL?.trim(),
    requireVerifyFull,
    ageRecipient: env.AGE_PUBLIC_RECIPIENT?.trim(),
    r2Bucket: env.R2_BUCKET?.trim(),
    r2Endpoint: env.R2_ENDPOINT?.trim(),
    r2AccessKeyId: env.R2_ACCESS_KEY_ID?.trim(),
    r2SecretAccessKey: env.R2_SECRET_ACCESS_KEY?.trim(),
    cloudflareAccountId,
    cloudflareMetricsToken,
    metricsProvider: provider,
    graphqlMaxAgeHours,
    graphqlSafetyMarginPct,
    graphqlLookbackHours,
    accountUsageBytes: env.R2_ACCOUNT_USAGE_BYTES?.trim(),
    accountUsageMeasuredAt: env.R2_ACCOUNT_USAGE_MEASURED_AT?.trim(),
    minFreeBytes: int(env, 'BACKUP_MIN_FREE_BYTES', 256 * 1024 * 1024, 1, Number.MAX_SAFE_INTEGER),
    maxDumpBytes: int(env, 'BACKUP_MAX_DUMP_BYTES', 100 * 1024 * 1024, 1, Number.MAX_SAFE_INTEGER),
    maxEncryptedBytes: int(
      env,
      'BACKUP_MAX_ENCRYPTED_BYTES',
      110 * 1024 * 1024,
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    maxTempBytes: int(env, 'BACKUP_MAX_TEMP_BYTES', 512 * 1024 * 1024, 1, Number.MAX_SAFE_INTEGER),
    minMemoryBytes: int(
      env,
      'BACKUP_MIN_MEMORY_BYTES',
      128 * 1024 * 1024,
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    memoryWarnPct: int(env, 'BACKUP_MEMORY_WARN_PCT', 70, 1, 100),
    memoryCriticalPct: int(env, 'BACKUP_MEMORY_CRITICAL_PCT', 85, 1, 100),
    memoryCancelPct: int(env, 'BACKUP_MEMORY_CANCEL_PCT', 90, 1, 100),
    monitorIntervalMs: int(env, 'BACKUP_RESOURCE_MONITOR_INTERVAL_MS', 500, 100, 60_000),
    childNice: int(env, 'BACKUP_CHILD_NICE', 10, 0, 19),
    timeoutMs: int(env, 'BACKUP_TIMEOUT_MS', 15 * 60_000, 30_000, 60 * 60_000),
    pollMs: int(env, 'BACKUP_POLL_MS', 60_000, 5_000, 15 * 60_000),
    maxAttempts: int(env, 'BACKUP_MAX_ATTEMPTS', 3, 1, 8),
    leaseMs: int(env, 'BACKUP_LEASE_MS', 20 * 60_000, 60_000, 60 * 60_000),
  };
  if (
    config.memoryWarnPct >= config.memoryCriticalPct ||
    config.memoryCriticalPct >= config.memoryCancelPct
  ) {
    throw new Error('Umbrales de memoria deben cumplir warn < critical < cancel.');
  }
  if (config.databaseUrl) {
    config.tls = validateBackupDatabaseTls(config.databaseUrl, env, { requireVerifyFull });
  }
  if (!enabled) return config;
  const missing: string[] = [];
  for (const [name, value] of Object.entries({
    BACKUP_DATABASE_URL: config.databaseUrl,
    AGE_PUBLIC_RECIPIENT: config.ageRecipient,
    R2_BUCKET: config.r2Bucket,
    R2_ENDPOINT: config.r2Endpoint,
    R2_ACCESS_KEY_ID: config.r2AccessKeyId,
    R2_SECRET_ACCESS_KEY: config.r2SecretAccessKey,
  })) {
    if (!value) missing.push(name);
  }
  if (missing.length)
    throw new Error(`Backup habilitado sin configuración: ${missing.join(', ')}.`);
  if (!/^age1[0-9a-z]{20,}$/i.test(config.ageRecipient!))
    throw new Error('AGE_PUBLIC_RECIPIENT no es válido.');
  if (config.metricsProvider === 'rest' || config.metricsProvider === 'graphql') {
    if (!config.cloudflareMetricsToken || !config.cloudflareAccountId) {
      throw new Error(
        'Proveedor de métricas R2 requiere CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_R2_METRICS_API_TOKEN.',
      );
    }
  } else if (
    config.metricsProvider === 'manual' &&
    (!config.accountUsageBytes || !config.accountUsageMeasuredAt)
  ) {
    throw new Error(
      'Sin token de métricas se requieren R2_ACCOUNT_USAGE_BYTES y R2_ACCOUNT_USAGE_MEASURED_AT.',
    );
  }
  if (config.cloudflareMetricsToken && !config.cloudflareAccountId)
    throw new Error('CLOUDFLARE_R2_METRICS_API_TOKEN requiere CLOUDFLARE_ACCOUNT_ID.');
  return config;
}
