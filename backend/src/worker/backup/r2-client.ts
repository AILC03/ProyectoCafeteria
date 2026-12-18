import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { minimalChildEnv } from './core.js';
import { parseBucketListingPage, type BucketObject } from './guard.js';

export type R2Metadata = Record<string, string>;

export interface R2Client {
  listObjects(): Promise<BucketObject[]>;
  putObject(key: string, body: Buffer, metadata?: R2Metadata): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  verifyObjectSha256?(key: string, expectedSha256: string): Promise<boolean>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<{ size: number; metadata: R2Metadata } | undefined>;
}

export type AwsCliR2Options = {
  bucket: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  timeoutMs?: number;
  /** Cota de paginacion del listado S3; default 100 paginas de hasta 1000 claves. */
  maxListPages?: number;
  pageSize?: number;
  /** Inyectable solo para pruebas unitarias; por defecto ejecuta AWS CLI. */
  execute?: (
    args: string[],
    env: NodeJS.ProcessEnv,
    timeoutMs: number,
  ) => Promise<{ stdout: Buffer; stderr: Buffer; code: number }>;
};

const DEFAULT_MAX_LIST_PAGES = 100;
const DEFAULT_PAGE_SIZE = 1000;

/**
 * Clasificacion conservadora de fallos de AWS CLI. Nunca transforma un error
 * generico en una ausencia confirmada: solo separa causas utiles para logs y
 * validacion de estado; el evaluador mantiene los errores de lectura como
 * UNKNOWN y solo el inventario completo confirma ausencia.
 */
export function classifyAwsCliFailure(stderr: Buffer | Uint8Array | string): string {
  const text = typeof stderr === 'string' ? stderr : Buffer.from(stderr).toString('utf8');
  if (/\(NoSuchKey\)|\(NotFound\)|\b404\b|Not Found/i.test(text)) return 'R2_OBJECT_NOT_FOUND';
  if (/\(AccessDenied\)|\(AllAccessDisabled\)|\(Forbidden\)|\b403\b/i.test(text)) {
    return 'R2_ACCESS_DENIED';
  }
  if (/\(TooManyRequests\)|\(SlowDown\)|\(Throttling\)|\b429\b/i.test(text)) {
    return 'R2_RATE_LIMITED';
  }
  if (
    /\(InternalError\)|\(ServiceUnavailable\)|\(BadGateway\)|\(RequestTimeout\)|\b50[0-9]\b|\b5\d\d\b/i.test(
      text,
    )
  ) {
    return 'R2_PROVIDER_UNAVAILABLE';
  }
  return 'R2_OPERATION_FAILED';
}

function runProcess(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
): Promise<{ stdout: Buffer; stderr: Buffer; code: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      reject(new Error('R2_TIMEOUT'));
    }, timeoutMs);
    timer.unref?.();
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('R2_NETWORK_ERROR'));
    });
    child.once('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: Buffer.concat(stdout),
        stderr: Buffer.concat(stderr),
        code: code ?? 1,
      });
    });
  });
}

/**
 * Cliente R2 mínimo sobre AWS CLI (ya usado en el workflow) para evitar añadir
 * el SDK de AWS al bundle del backend. Las credenciales van por entorno, nunca
 * por argumentos.
 */
export class AwsCliR2Client implements R2Client {
  private readonly timeoutMs: number;
  private readonly maxListPages: number;
  private readonly pageSize: number;
  private readonly execute: NonNullable<AwsCliR2Options['execute']>;
  constructor(private readonly options: AwsCliR2Options) {
    this.timeoutMs = options.timeoutMs ?? 120_000;
    const maxListPages = options.maxListPages ?? DEFAULT_MAX_LIST_PAGES;
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    if (!Number.isInteger(maxListPages) || maxListPages < 1 || maxListPages > 1000)
      throw new Error('maxListPages fuera de rango.');
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000)
      throw new Error('pageSize fuera de rango.');
    this.maxListPages = maxListPages;
    this.pageSize = pageSize;
    this.execute =
      options.execute ?? ((args, env, timeoutMs) => runProcess('aws', args, env, timeoutMs));
  }

  private env(): NodeJS.ProcessEnv {
    return minimalChildEnv({
      AWS_ACCESS_KEY_ID: this.options.accessKeyId,
      AWS_SECRET_ACCESS_KEY: this.options.secretAccessKey,
      AWS_DEFAULT_REGION: 'auto',
      AWS_EC2_METADATA_DISABLED: 'true',
      AWS_PAGER: '',
      AWS_MAX_ATTEMPTS: '1',
    });
  }

  private async aws(args: string[]): Promise<Buffer> {
    const result = await this.execute(args, this.env(), this.timeoutMs);
    if (result.code !== 0) throw new Error(classifyAwsCliFailure(result.stderr));
    return result.stdout;
  }

  async listObjects(): Promise<BucketObject[]> {
    const all: BucketObject[] = [];
    const seenKeys = new Set<string>();
    const seenTokens = new Set<string>();
    let continuationToken: string | undefined;
    for (let page = 0; page < this.maxListPages; page += 1) {
      const args = [
        's3api',
        'list-objects-v2',
        '--bucket',
        this.options.bucket,
        '--endpoint-url',
        this.options.endpoint,
        '--max-keys',
        String(this.pageSize),
        '--output',
        'json',
      ];
      if (continuationToken) args.push('--continuation-token', continuationToken);
      const stdout = await this.aws(args);
      let raw: unknown;
      try {
        raw = JSON.parse(stdout.toString('utf8'));
      } catch {
        throw new Error('R2_LISTING_INVALID');
      }
      let parsed: ReturnType<typeof parseBucketListingPage>;
      try {
        parsed = parseBucketListingPage(raw);
      } catch (error) {
        if (error instanceof Error && /^R2_[A-Z0-9_]+$/.test(error.message)) throw error;
        throw new Error('R2_LISTING_INVALID', { cause: error });
      }
      for (const object of parsed.objects) {
        if (seenKeys.has(object.key)) throw new Error('R2_LISTING_INVALID');
        seenKeys.add(object.key);
        all.push(object);
      }
      if (!parsed.isTruncated) return all;
      const next = parsed.nextContinuationToken!;
      if (seenTokens.has(next) || next === continuationToken) {
        throw new Error('R2_LISTING_INCOMPLETE');
      }
      seenTokens.add(next);
      continuationToken = next;
    }
    throw new Error('R2_LISTING_INCOMPLETE');
  }

  async putObject(key: string, body: Buffer, metadata: R2Metadata = {}): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'cafeteria-r2-'));
    const file = join(dir, 'body.bin');
    try {
      await writeFile(file, body, { mode: 0o600 });
      await chmod(file, 0o600).catch(() => undefined);
      const meta = Object.entries(metadata)
        .map(([name, value]) => `${name}=${value}`)
        .join(',');
      const args = [
        's3api',
        'put-object',
        '--bucket',
        this.options.bucket,
        '--key',
        key,
        '--body',
        file,
        '--endpoint-url',
        this.options.endpoint,
      ];
      if (meta) args.push('--metadata', meta);
      await this.aws(args);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async getObject(key: string): Promise<Buffer> {
    const dir = await mkdtemp(join(tmpdir(), 'cafeteria-r2-'));
    const file = join(dir, 'object.bin');
    try {
      await this.aws([
        's3api',
        'get-object',
        '--bucket',
        this.options.bucket,
        '--key',
        key,
        '--endpoint-url',
        this.options.endpoint,
        file,
      ]);
      return await readFile(file);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async verifyObjectSha256(key: string, expectedSha256: string): Promise<boolean> {
    const dir = await mkdtemp(join(tmpdir(), 'cafeteria-r2-'));
    const file = join(dir, 'verify.bin');
    try {
      await this.aws([
        's3api',
        'get-object',
        '--bucket',
        this.options.bucket,
        '--key',
        key,
        '--endpoint-url',
        this.options.endpoint,
        file,
      ]);
      const hash = createHash('sha256');
      await new Promise<void>((resolve, reject) => {
        const stream = createReadStream(file);
        stream.on('data', (chunk) => hash.update(chunk));
        stream.once('error', reject);
        stream.once('end', () => resolve());
      });
      return hash.digest('hex') === expectedSha256;
    } catch {
      return false;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.aws([
      's3api',
      'delete-object',
      '--bucket',
      this.options.bucket,
      '--key',
      key,
      '--endpoint-url',
      this.options.endpoint,
    ]);
  }

  async headObject(key: string): Promise<{ size: number; metadata: R2Metadata } | undefined> {
    const dir = await mkdtemp(join(tmpdir(), 'cafeteria-r2-'));
    const file = join(dir, 'head.json');
    try {
      const result = await runProcess(
        'aws',
        [
          's3api',
          'head-object',
          '--bucket',
          this.options.bucket,
          '--key',
          key,
          '--endpoint-url',
          this.options.endpoint,
          '--output',
          'json',
        ],
        this.env(),
        this.timeoutMs,
      );
      if (result.code !== 0) {
        await writeFile(file, '');
        return undefined;
      }
      const parsed = JSON.parse(result.stdout.toString('utf8')) as {
        ContentLength?: number;
        Metadata?: R2Metadata;
      };
      return {
        size: Number(parsed.ContentLength ?? 0),
        metadata: parsed.Metadata ?? {},
      };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

export type CloudflareMetricsOptions = {
  accountId: string;
  apiToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
};

export type CloudflareGraphqlMetricsOptions = CloudflareMetricsOptions & {
  maxAgeHours?: number;
  safetyMarginPct?: number;
  lookbackHours?: number;
  requiredBucket?: string;
  pageLimit?: number;
};

export type R2MetricsUsage = {
  bytes: number;
  measuredAt: string;
  provider?: 'rest' | 'graphql';
  rawBytes?: number;
  safetyMarginPct?: number;
  bucketCount?: number;
  /** true solo si la respuesta permite separar bucket propio y otros buckets. */
  hasBucketBreakdown?: boolean;
  ownBucketRawBytes?: number;
  otherBucketsRawBytes?: number;
};

const DEFAULT_METRICS_TIMEOUT_MS = 20_000;
const DEFAULT_METRICS_ATTEMPTS = 3;
const DEFAULT_METRICS_RETRY_DELAY_MS = 250;
const DEFAULT_GRAPHQL_MAX_AGE_HOURS = 24;
const DEFAULT_GRAPHQL_SAFETY_MARGIN_PCT = 20;
const DEFAULT_GRAPHQL_LOOKBACK_HOURS = 744; // 31 días, máximo documentado de GraphQL R2
const DEFAULT_GRAPHQL_PAGE_LIMIT = 10_000;
const MAX_GRAPHQL_REQUESTS = 64;
const GRAPHQL_FUTURE_TOLERANCE_MS = 5 * 60_000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

function positiveInt(value: number, fallback: number): number {
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback;
}

type RetryOptions = {
  timeoutMs: number;
  maxAttempts: number;
  retryDelayMs: number;
  sleep: (ms: number) => Promise<void>;
  authErrorCode: string;
  timeoutErrorCode: string;
  unavailableErrorCode: string;
};

async function fetchWithRetry(
  fetcher: typeof fetch,
  input: string,
  init: RequestInit,
  options: RetryOptions,
): Promise<Response> {
  let lastCode = options.unavailableErrorCode;
  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    const controller = new AbortController();
    let timedOut = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Error(options.timeoutErrorCode));
      }, options.timeoutMs);
      timeoutId.unref?.();
    });
    let response: Response | undefined;
    try {
      response = await Promise.race([
        fetcher(input, { ...init, signal: controller.signal }),
        timeoutPromise,
      ]);
    } catch (error) {
      lastCode =
        timedOut ||
        (error instanceof Error &&
          (error.name === 'TimeoutError' ||
            error.name === 'AbortError' ||
            error.message === options.timeoutErrorCode))
          ? options.timeoutErrorCode
          : options.unavailableErrorCode;
      if (attempt >= options.maxAttempts) throw new Error(lastCode, { cause: error });
      await options.sleep(options.retryDelayMs * attempt);
      continue;
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
    if (response.ok) return response;
    if (response.status === 401 || response.status === 403) {
      throw new Error(options.authErrorCode);
    }
    if (response.status === 429 || response.status >= 500) {
      lastCode = options.unavailableErrorCode;
      if (attempt >= options.maxAttempts) throw new Error(lastCode);
      await options.sleep(options.retryDelayMs * attempt);
      continue;
    }
    throw new Error(options.unavailableErrorCode);
  }
  throw new Error(lastCode);
}

function metricsRetryOptions(
  options: CloudflareMetricsOptions,
  authErrorCode: string,
): RetryOptions {
  return {
    timeoutMs: positiveInt(
      options.timeoutMs ?? DEFAULT_METRICS_TIMEOUT_MS,
      DEFAULT_METRICS_TIMEOUT_MS,
    ),
    maxAttempts: Math.min(
      5,
      positiveInt(options.maxAttempts ?? DEFAULT_METRICS_ATTEMPTS, DEFAULT_METRICS_ATTEMPTS),
    ),
    retryDelayMs: Math.max(0, options.retryDelayMs ?? DEFAULT_METRICS_RETRY_DELAY_MS),
    sleep: options.sleep ?? defaultSleep,
    authErrorCode,
    timeoutErrorCode: 'R2_METRICS_TIMEOUT',
    unavailableErrorCode: 'R2_METRICS_UNAVAILABLE',
  };
}

export async function fetchCloudflareR2Usage(
  options: CloudflareMetricsOptions & { fetchImpl?: typeof fetch },
): Promise<R2MetricsUsage> {
  const fetcher = options.fetchImpl ?? fetch;
  const response = await fetchWithRetry(
    fetcher,
    `https://api.cloudflare.com/client/v4/accounts/${options.accountId}/r2/metrics`,
    { headers: { Authorization: `Bearer ${options.apiToken}` } },
    metricsRetryOptions(options, 'R2_METRICS_UNAVAILABLE'),
  );
  let payload: {
    success?: boolean;
    result?: Record<string, Record<string, { payloadSize?: number; metadataSize?: number }>>;
  };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new Error('R2_METRICS_INVALID');
  }
  if (!payload.success || !payload.result) throw new Error('R2_METRICS_INVALID');
  let bytes = 0;
  for (const storageClass of ['standard', 'infrequentAccess']) {
    const group = payload.result[storageClass];
    if (!group) continue;
    for (const state of ['published', 'uploaded']) {
      const metric = group[state];
      if (!metric) continue;
      bytes += Number(metric.payloadSize ?? 0) + Number(metric.metadataSize ?? 0);
    }
  }
  if (!Number.isSafeInteger(bytes) || bytes < 0) throw new Error('R2_METRICS_INVALID');
  const now = (options.now ?? (() => new Date()))();
  return {
    bytes,
    rawBytes: bytes,
    measuredAt: now.toISOString(),
    provider: 'rest',
    hasBucketBreakdown: false,
  };
}

const R2_STORAGE_GRAPHQL_QUERY = `
query T35R2StorageUsage(
  $accountTag: string!
  $startDate: Time
  $endDate: Time
  $limit: Int!
) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      r2StorageAdaptiveGroups(
        limit: $limit
        filter: { datetime_geq: $startDate, datetime_lt: $endDate }
      ) {
        max { objectCount uploadCount payloadSize metadataSize }
        dimensions { datetime bucketName }
      }
    }
  }
}
`;

type GraphqlStorageRow = {
  max?: {
    objectCount?: unknown;
    uploadCount?: unknown;
    payloadSize?: unknown;
    metadataSize?: unknown;
  } | null;
  dimensions?: { datetime?: unknown; bucketName?: unknown } | null;
};

type ParsedStorageMetric = {
  bucketName: string;
  timeMs: number;
  datetime: string;
  objectCount: number;
  uploadCount: number;
  payloadSize: number;
  metadataSize: number;
};

function nonNegativeSafeInteger(value: unknown, name: string): number {
  if (value === null || value === undefined) throw new Error('R2_METRICS_INVALID');
  const numberValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(numberValue) || numberValue < 0) {
    throw new Error(`R2_METRICS_INVALID_${name}`);
  }
  return numberValue;
}

function parseGraphqlStorageRows(rows: unknown): ParsedStorageMetric[] {
  if (!Array.isArray(rows)) throw new Error('R2_METRICS_INVALID');
  const deduped = new Map<string, ParsedStorageMetric>();
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') throw new Error('R2_METRICS_INVALID');
    const row = raw as GraphqlStorageRow;
    if (!row.max || typeof row.max !== 'object') throw new Error('R2_METRICS_INVALID');
    if (!row.dimensions || typeof row.dimensions !== 'object')
      throw new Error('R2_METRICS_INVALID');
    const bucketName = row.dimensions.bucketName;
    const datetimeRaw = row.dimensions.datetime;
    if (typeof bucketName !== 'string' || bucketName.length === 0)
      throw new Error('R2_METRICS_INVALID');
    if (typeof datetimeRaw !== 'string') throw new Error('R2_METRICS_INVALID');
    const time = new Date(datetimeRaw);
    if (Number.isNaN(time.getTime())) throw new Error('R2_METRICS_INVALID');
    const parsed: ParsedStorageMetric = {
      bucketName,
      timeMs: time.getTime(),
      datetime: time.toISOString(),
      objectCount: nonNegativeSafeInteger(row.max.objectCount, 'OBJECT_COUNT'),
      uploadCount: nonNegativeSafeInteger(row.max.uploadCount, 'UPLOAD_COUNT'),
      payloadSize: nonNegativeSafeInteger(row.max.payloadSize, 'PAYLOAD_SIZE'),
      metadataSize: nonNegativeSafeInteger(row.max.metadataSize, 'METADATA_SIZE'),
    };
    const key = `${bucketName}\u0000${parsed.datetime}`;
    const existing = deduped.get(key);
    if (existing) {
      if (
        existing.objectCount !== parsed.objectCount ||
        existing.uploadCount !== parsed.uploadCount ||
        existing.payloadSize !== parsed.payloadSize ||
        existing.metadataSize !== parsed.metadataSize
      ) {
        throw new Error('R2_METRICS_DUPLICATE_CONFLICT');
      }
      continue;
    }
    deduped.set(key, parsed);
  }
  return [...deduped.values()];
}

export async function fetchCloudflareR2GraphqlUsage(
  options: CloudflareGraphqlMetricsOptions,
): Promise<R2MetricsUsage> {
  const fetcher = options.fetchImpl ?? fetch;
  const now = (options.now ?? (() => new Date()))();
  const nowMs = now.getTime();
  const maxAgeHours = options.maxAgeHours ?? DEFAULT_GRAPHQL_MAX_AGE_HOURS;
  const safetyMarginPct = options.safetyMarginPct ?? DEFAULT_GRAPHQL_SAFETY_MARGIN_PCT;
  const lookbackHours = options.lookbackHours ?? DEFAULT_GRAPHQL_LOOKBACK_HOURS;
  const pageLimit = options.pageLimit ?? DEFAULT_GRAPHQL_PAGE_LIMIT;
  if (
    !Number.isFinite(maxAgeHours) ||
    maxAgeHours <= 0 ||
    maxAgeHours > 744 ||
    !Number.isFinite(lookbackHours) ||
    lookbackHours <= 0 ||
    lookbackHours > 744 ||
    lookbackHours < maxAgeHours ||
    !Number.isFinite(safetyMarginPct) ||
    safetyMarginPct < 0 ||
    safetyMarginPct > 100 ||
    !Number.isInteger(pageLimit) ||
    pageLimit < 1 ||
    pageLimit > 10_000
  ) {
    throw new Error('R2_METRICS_CONFIG_INVALID');
  }
  const retry = metricsRetryOptions(options, 'R2_METRICS_AUTH');
  const startMs = nowMs - Math.floor(lookbackHours * 3_600_000);
  const pending: Array<{ start: number; end: number }> = [{ start: startMs, end: nowMs }];
  const rawRows: unknown[] = [];
  let requests = 0;
  while (pending.length > 0) {
    const window = pending.pop()!;
    if (window.end <= window.start) continue;
    requests += 1;
    if (requests > MAX_GRAPHQL_REQUESTS) throw new Error('R2_METRICS_INCOMPLETE');
    const body = JSON.stringify({
      query: R2_STORAGE_GRAPHQL_QUERY,
      operationName: 'T35R2StorageUsage',
      variables: {
        accountTag: options.accountId,
        startDate: new Date(window.start).toISOString(),
        endDate: new Date(window.end).toISOString(),
        limit: pageLimit,
      },
    });
    const response = await fetchWithRetry(
      fetcher,
      'https://api.cloudflare.com/client/v4/graphql',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiToken}`,
          'Content-Type': 'application/json',
        },
        body,
      },
      retry,
    );
    let payload: {
      errors?: unknown;
      data?: { viewer?: { accounts?: Array<{ r2StorageAdaptiveGroups?: unknown }> } };
    };
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      throw new Error('R2_METRICS_INVALID');
    }
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      throw new Error('R2_METRICS_INVALID');
    }
    const accounts = payload.data?.viewer?.accounts;
    if (!Array.isArray(accounts) || accounts.length !== 1) throw new Error('R2_METRICS_INVALID');
    const rows = accounts[0]?.r2StorageAdaptiveGroups;
    if (!Array.isArray(rows)) throw new Error('R2_METRICS_INVALID');
    if (rows.length >= pageLimit) {
      const mid = Math.floor((window.start + window.end) / 2);
      if (mid <= window.start || mid >= window.end) throw new Error('R2_METRICS_INCOMPLETE');
      pending.push({ start: window.start, end: mid }, { start: mid, end: window.end });
      continue;
    }
    rawRows.push(...rows);
  }
  const parsedRows = parseGraphqlStorageRows(rawRows);
  if (parsedRows.length === 0) throw new Error('R2_METRICS_EMPTY');
  const latestByBucket = new Map<string, ParsedStorageMetric>();
  for (const row of parsedRows) {
    if (row.timeMs > nowMs + GRAPHQL_FUTURE_TOLERANCE_MS) {
      throw new Error('R2_METRICS_INVALID');
    }
    const current = latestByBucket.get(row.bucketName);
    if (!current || row.timeMs > current.timeMs) latestByBucket.set(row.bucketName, row);
  }
  if (options.requiredBucket && !latestByBucket.has(options.requiredBucket)) {
    throw new Error('R2_METRICS_INCOMPLETE');
  }
  const maxAgeMs = Math.floor(maxAgeHours * 3_600_000);
  let rawBytes = 0;
  let ownBucketRawBytes: number | undefined;
  let oldestLatestMs = nowMs;
  for (const [bucketName, row] of latestByBucket.entries()) {
    const ageMs = nowMs - row.timeMs;
    if (ageMs > maxAgeMs) throw new Error('R2_METRICS_STALE');
    if (row.uploadCount > 0) throw new Error('R2_METRICS_INCOMPLETE_MULTIPART');
    const subtotal = row.payloadSize + row.metadataSize;
    if (!Number.isSafeInteger(subtotal) || rawBytes > Number.MAX_SAFE_INTEGER - subtotal) {
      throw new Error('R2_METRICS_INVALID');
    }
    if (options.requiredBucket && bucketName === options.requiredBucket) {
      ownBucketRawBytes = subtotal;
    }
    rawBytes += subtotal;
    if (row.timeMs < oldestLatestMs) oldestLatestMs = row.timeMs;
  }
  const adjusted = Math.ceil((rawBytes * (100 + safetyMarginPct)) / 100);
  if (!Number.isSafeInteger(adjusted) || adjusted < 0) throw new Error('R2_METRICS_INVALID');
  const hasBreakdown = options.requiredBucket !== undefined && ownBucketRawBytes !== undefined;
  return {
    bytes: adjusted,
    measuredAt: new Date(oldestLatestMs).toISOString(),
    provider: 'graphql',
    rawBytes,
    safetyMarginPct,
    bucketCount: latestByBucket.size,
    hasBucketBreakdown: hasBreakdown,
    ownBucketRawBytes: hasBreakdown ? ownBucketRawBytes : undefined,
    otherBucketsRawBytes: hasBreakdown ? rawBytes - ownBucketRawBytes! : undefined,
  };
}

export type Freshness = {
  verified: boolean;
  lastSuccessAt: string | null;
  ageHours: number | null;
  warning: boolean;
  critical: boolean;
  reason?: string;
  /** Metadatos de state/last-success.json cuando la referencia fue verificada. */
  backupId?: string | null;
  jobReference?: string | null;
  capturedAt?: string | null;
};

export function evaluateFreshness(
  lastSuccessAt: Date | null,
  now: Date,
  warningHours = 20,
  criticalHours = 24,
): Freshness {
  if (!lastSuccessAt) {
    return {
      verified: false,
      lastSuccessAt: null,
      ageHours: null,
      warning: false,
      critical: true,
      reason: 'NO_VERIFIED_BACKUP',
    };
  }
  const ageHours = (now.getTime() - lastSuccessAt.getTime()) / 3_600_000;
  return {
    verified: true,
    lastSuccessAt: lastSuccessAt.toISOString(),
    ageHours,
    warning: ageHours >= warningHours,
    critical: ageHours >= criticalHours,
  };
}

type LastSuccessState = {
  updatedAt?: string;
  capturedAt?: string;
  backupId?: string;
  jobReference?: string;
  objects?: Array<{ key?: string; sizeBytes?: number; sha256?: string }> | string;
  sizeBytes?: number;
  durationSeconds?: number;
};

/**
 * La frescura no se basa solo en state/last-success.json: se lista R2 y se
 * exige que los objetos referenciados existan en el inventario real.
 */
export async function readVerifiedLastSuccess(
  client: R2Client,
  now: Date,
  warningHours = 20,
  criticalHours = 24,
): Promise<Freshness> {
  let objects: BucketObject[];
  try {
    objects = await client.listObjects();
  } catch {
    return evaluateFreshness(null, now, warningHours, criticalHours);
  }
  let state: LastSuccessState;
  try {
    state = JSON.parse((await client.getObject('state/last-success.json')).toString('utf8'));
  } catch {
    return evaluateFreshness(null, now, warningHours, criticalHours);
  }
  if (!state.updatedAt || Number.isNaN(new Date(state.updatedAt).getTime()))
    return evaluateFreshness(null, now, warningHours, criticalHours);
  const referenced: Array<{ key: string; sizeBytes?: number }> = [];
  if (Array.isArray(state.objects)) {
    for (const item of state.objects) {
      if (typeof item.key === 'string' && item.key.startsWith('postgres/'))
        referenced.push({ key: item.key, sizeBytes: item.sizeBytes });
    }
  } else if (typeof state.objects === 'string') {
    for (const key of state.objects.split(/\s+/).filter(Boolean))
      if (key.startsWith('postgres/')) referenced.push({ key });
  }
  if (referenced.length === 0) return evaluateFreshness(null, now, warningHours, criticalHours);
  const inventory = new Map(objects.map((object) => [object.key, object.size]));
  for (const item of referenced) {
    const size = inventory.get(item.key);
    if (size === undefined || size <= 0)
      return evaluateFreshness(null, now, warningHours, criticalHours);
    if (item.sizeBytes !== undefined && size !== item.sizeBytes)
      return evaluateFreshness(null, now, warningHours, criticalHours);
  }
  const capturedAt =
    typeof state.capturedAt === 'string' && !Number.isNaN(new Date(state.capturedAt).getTime())
      ? state.capturedAt
      : state.updatedAt;
  const freshness = evaluateFreshness(new Date(capturedAt), now, warningHours, criticalHours);
  return {
    ...freshness,
    backupId: typeof state.backupId === 'string' ? state.backupId : null,
    jobReference: typeof state.jobReference === 'string' ? state.jobReference : null,
    capturedAt,
  };
}
