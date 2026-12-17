import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  APPROVED_T37_RETENTION_POLICY,
  collectLiveMonitorSnapshot,
  evaluateMonitorSnapshot,
  isApprovedRetentionPolicy,
  isValidRetentionPolicy,
  monitorExitCode,
  type MonitorRetentionPolicy,
  type MonitorSnapshot,
} from '../scripts/monitor.js';
import { runLiveMonitor } from '../scripts/monitor-live.js';
import {
  AwsCliR2Client,
  classifyAwsCliFailure,
  type R2Client,
} from '../src/worker/backup/r2-client.js';

const T35_KEY =
  'postgres/intraday/2026-12-15T06-49-07-435Z-2076cbe6-1a26-4227-8b8f-8c56aeacb565.dump.age';
const T35_UPDATED_AT = '2026-12-15T06:49:15.062Z';
const T35_SHA = 'd8d40bded11a7c79c87fc59a746debaea3859eb075f3f996f032031fe200eaa8';
const NOW_AFTER_T35_ELIGIBILITY = '2026-12-17T08:58:50.000Z';
const T35_LAST_SUCCESS_BODY = {
  updatedAt: T35_UPDATED_AT,
  cadenceHours: 12,
  sizeBytes: 125688,
  objects: [{ key: T35_KEY, sizeBytes: 125688, sha256: T35_SHA }],
};

function heartbeatBody(now: string, schedulerEnabled = false) {
  const updatedAt = new Date(Date.parse(now) - 60_000).toISOString();
  return {
    version: 1,
    updatedAt,
    backlog: { pending: 0, failed: 0, oldestDue: null, processing: 0, expiredLeases: 0 },
    scheduler: {
      enabled: schedulerEnabled,
      scheduleEnabled: schedulerEnabled,
      windowStartAt: schedulerEnabled ? '2026-12-16T00:00:00.000Z' : null,
      windowEndAt: schedulerEnabled ? '2026-12-19T00:00:00.000Z' : null,
      cadenceHours: 12,
    },
  };
}

function usage(now: string) {
  return {
    provider: 'graphql',
    bucketBytesNow: 961,
    ownBucketGraphQLBytes: 961,
    otherBucketsRawBytes: 0,
    safetyMarginPct: 20,
    measuredAt: now,
  };
}

function t35Snapshot(
  now = NOW_AFTER_T35_ELIGIBILITY,
  overrides: Partial<MonitorSnapshot> = {},
): MonitorSnapshot {
  return {
    version: 1,
    now,
    expectBackups: 'false',
    heartbeat: { body: heartbeatBody(now) },
    lastSuccess: { body: structuredClone(T35_LAST_SUCCESS_BODY) },
    manifests: [],
    objects: [
      { key: 'state/last-success.json', size: 283 },
      { key: 'state/worker-status.json', size: 678 },
    ],
    usage: usage(now),
    downloadChecks: [],
    inventory: { complete: true, collectedAt: now },
    retentionPolicy: APPROVED_T37_RETENTION_POLICY,
    ...overrides,
  };
}

function legacyManifest() {
  return {
    version: 1,
    backupId: 'b0000000-0000-4000-8000-000000000009',
    jobReference: 'manual:t35-manual-20261215-064854-UTC',
    trigger: 'manual',
    originalSlot: null,
    capturedAt: '2026-12-15T06:49:07.435Z',
    createdAt: '2026-12-15T06:49:07.435Z',
    omittedSlots: [],
    dumpBytes: 125472,
    encryptedBytes: 125688,
    sha256: T35_SHA,
    encryption: 'age',
    dumpFormat: 'pg_dump-custom',
    categories: ['intraday'],
    objects: [
      {
        key: T35_KEY,
        category: 'intraday',
        sizeBytes: 125688,
        sha256: T35_SHA,
        verified: true,
      },
    ],
    status: 'published',
    stateKey: 'state/last-success.json',
    manifestUpdatedAt: '2026-12-15T06:49:15.065Z',
  };
}

describe('T37-C5-CORR-6B clasificacion historica estricta', () => {
  it('01 objeto historico presente y valido permanece OK y recuperable', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      objects: [
        { key: T35_KEY, size: 125688 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [
        { key: T35_KEY, sha256Ok: true, ageHeaderOk: true, checkedAt: NOW_AFTER_T35_ELIGIBILITY },
      ],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('OK');
    expect(result.findings).toEqual([]);
    expect(result.mode).toBe('STANDBY');
    expect(result.metrics.lastSuccessState).toBe('RECOVERABLE');
    expect(result.metrics.recoverableBackupKey).toBe(T35_KEY);
    expect(result.metrics.historicalLastSuccessKey).toBe(T35_KEY);
  });

  it('02 objeto historico ausente antes del vencimiento conserva CRITICAL estricto', () => {
    const beforeEligibility = '2026-12-17T06:49:10.000Z';
    const result = evaluateMonitorSnapshot(t35Snapshot(beforeEligibility));
    expect(result.status).toBe('CRITICAL');
    expect(result.mode).toBe('STANDBY');
    expect(result.findings).toEqual([
      expect.objectContaining({ code: 'LAST_SUCCESS_OBJECT_MISSING', severity: 'critical' }),
    ]);
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
    expect(result.metrics.lastSuccessState).toBe('MISSING');
  });

  it('03 objeto historico ausente tras elegibilidad produce WARNING sin causa confirmada', () => {
    const result = evaluateMonitorSnapshot(t35Snapshot(NOW_AFTER_T35_ELIGIBILITY));
    expect(result.status).toBe('WARNING');
    expect(result.mode).toBe('STANDBY');
    expect(result.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
    expect(result.findings).toEqual([
      expect.objectContaining({
        code: 'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
        severity: 'warning',
        observed: T35_KEY,
      }),
    ]);
    expect(result.findings[0]!.message).toMatch(/no confirmada/i);
    expect(result.metrics.lastSuccessState).toBe('HISTORICAL_EXPIRATION_EXPECTED');
    expect(result.metrics.recoverableBackupKey).toBeNull();
    expect(result.metrics.removalCauseConfirmed).toBe(false);
    expect(monitorExitCode(result)).toBe(0);
  });

  it('04 politica de lifecycle desconocida no habilita la clasificacion', () => {
    for (const policy of [null, undefined]) {
      const result = evaluateMonitorSnapshot(
        t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, { retentionPolicy: policy }),
      );
      expect(result.status).toBe('CRITICAL');
      expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
      expect(result.findings.map((item) => item.code)).not.toContain(
        'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
      );
    }
  });

  it('05 politica de lifecycle incompatible no habilita la clasificacion', () => {
    const structurallyInvalid = {
      version: 1,
      rules: {
        ...APPROVED_T37_RETENTION_POLICY.rules,
        intraday: { lockDays: 2, lifecycleDays: 2 },
      },
    } as MonitorRetentionPolicy;
    const validButNotApproved = {
      version: 1,
      rules: {
        ...APPROVED_T37_RETENTION_POLICY.rules,
        monthly: { lockDays: 1, lifecycleDays: 2 },
      },
    } as MonitorRetentionPolicy;
    expect(isValidRetentionPolicy(APPROVED_T37_RETENTION_POLICY)).toBe(true);
    expect(isApprovedRetentionPolicy(APPROVED_T37_RETENTION_POLICY)).toBe(true);
    expect(isValidRetentionPolicy(structurallyInvalid)).toBe(false);
    expect(isValidRetentionPolicy(validButNotApproved)).toBe(true);
    expect(isApprovedRetentionPolicy(validButNotApproved)).toBe(false);
    for (const policy of [structurallyInvalid, validButNotApproved]) {
      const result = evaluateMonitorSnapshot(
        t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, { retentionPolicy: policy }),
      );
      expect(result.status).toBe('CRITICAL');
      expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
      expect(result.findings.map((item) => item.code)).not.toContain(
        'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
      );
    }
  });

  it('06 lock todavia vigente conserva CRITICAL', () => {
    const withinLock = '2026-12-16T06:49:15.000Z';
    const beforeLifecycle = '2026-12-17T05:00:00.000Z';
    for (const now of [withinLock, beforeLifecycle]) {
      const result = evaluateMonitorSnapshot(t35Snapshot(now));
      expect(result.status).toBe('CRITICAL');
      expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
      expect(result.findings.map((item) => item.code)).not.toContain(
        'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
      );
    }
  });

  it('07 referencia historica invalida no se clasifica', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      lastSuccess: {
        body: {
          ...T35_LAST_SUCCESS_BODY,
          objects: [
            { ...T35_LAST_SUCCESS_BODY.objects[0], key: 'postgres/intraday/invalida.dump.age' },
          ],
        },
      },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('08 fecha futura o inconsistente no se clasifica', () => {
    const futureUpdated = t35Snapshot('2026-12-14T00:00:00.000Z');
    const futureResult = evaluateMonitorSnapshot(futureUpdated);
    expect(futureResult.status).toBe('CRITICAL');
    expect(futureResult.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');

    const inconsistent = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      lastSuccess: {
        body: { ...T35_LAST_SUCCESS_BODY, updatedAt: '2026-12-14T00:00:00.000Z' },
      },
    });
    const inconsistentResult = evaluateMonitorSnapshot(inconsistent);
    expect(inconsistentResult.status).toBe('CRITICAL');
    expect(inconsistentResult.findings.map((item) => item.code)).toContain(
      'LAST_SUCCESS_OBJECT_MISSING',
    );
    expect(inconsistentResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('09 last-success corrupto conserva LAST_SUCCESS_INVALID CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      lastSuccess: { body: { foo: 'bar' } },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings).toEqual([
      expect.objectContaining({ code: 'LAST_SUCCESS_INVALID', severity: 'critical' }),
    ]);
  });

  it('10 inventario incompleto no se usa para clasificar', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      inventory: { complete: false, collectedAt: NOW_AFTER_T35_ELIGIBILITY },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('11 inventario obsoleto no se usa para clasificar', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      inventory: { complete: true, collectedAt: '2026-12-17T08:45:00.000Z' },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('12 objeto ausente con manifiesto asociado conserva ambos CRITICAL', () => {
    const manifestKey = 'state/manifests/b0000000-0000-4000-8000-000000000009.json';
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      manifests: [{ key: manifestKey, body: legacyManifest() }],
      objects: [
        { key: manifestKey, size: 800 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.metrics.publishedManifests).toBe(1);
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['MANIFEST_OBJECT_MISSING', 'LAST_SUCCESS_OBJECT_MISSING']),
    );
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('no generaliza la clasificacion a respaldos modernos con manifiesto/capturedAt/backupId', () => {
    const modern = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      lastSuccess: {
        body: {
          ...T35_LAST_SUCCESS_BODY,
          backupId: 'b0000000-0000-4000-8000-000000000009',
          capturedAt: '2026-12-15T06:49:15.062Z',
          jobReference: 'scheduled:2026-12-15T06:00:00.000Z',
          manifestKey: 'state/manifests/b0000000-0000-4000-8000-000000000009.json',
          trigger: 'scheduled',
        },
      },
    });
    const result = evaluateMonitorSnapshot(modern);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('13 objeto presente que falla al descargarse conserva OBJECT_READ_FAILED UNKNOWN', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      objects: [
        { key: T35_KEY, size: 125688 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [{ key: T35_KEY, errorCode: 'R2_OPERATION_FAILED' }],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings).toEqual([
      expect.objectContaining({
        code: 'OBJECT_READ_FAILED',
        severity: 'unknown',
        observed: 'R2_OPERATION_FAILED',
      }),
    ]);
    expect(result.metrics.recoverableBackupKey).toBeNull();
    expect(result.metrics.lastSuccessState).toBe('UNKNOWN');
  });

  it.each([
    ['14 objeto eliminado entre listado y descarga', 'R2_OBJECT_NOT_FOUND'],
    ['15 HTTP 403', 'R2_ACCESS_DENIED'],
    ['16 HTTP 404', 'R2_OBJECT_NOT_FOUND'],
    ['17 HTTP 429', 'R2_RATE_LIMITED'],
    ['18 HTTP 5xx', 'R2_PROVIDER_UNAVAILABLE'],
    ['19 timeout', 'R2_TIMEOUT'],
    ['20 error de red', 'R2_NETWORK_ERROR'],
  ])('%s conserva OBJECT_READ_FAILED UNKNOWN y no clasifica historico', (_name, errorCode) => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      objects: [
        { key: T35_KEY, size: 125688 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [{ key: T35_KEY, errorCode }],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings).toEqual([
      expect.objectContaining({
        code: 'OBJECT_READ_FAILED',
        severity: 'unknown',
        observed: errorCode,
      }),
    ]);
    expect(result.metrics.historicalLastSuccessKey).toBe(T35_KEY);
    expect(result.metrics.recoverableBackupKey).toBeNull();
  });

  it('21 SHA-256 incorrecto conserva OBJECT_SHA_MISMATCH CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      objects: [
        { key: T35_KEY, size: 125688 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [{ key: T35_KEY, sha256Ok: false, ageHeaderOk: true }],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings).toEqual([
      expect.objectContaining({ code: 'OBJECT_SHA_MISMATCH', severity: 'critical' }),
    ]);
    expect(result.metrics.recoverableBackupKey).toBeNull();
  });

  it('22 tamano incorrecto conserva LAST_SUCCESS_OBJECT_SIZE_MISMATCH CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      objects: [
        { key: T35_KEY, size: 125687 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [{ key: T35_KEY, sha256Ok: true, ageHeaderOk: true }],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings).toEqual([
      expect.objectContaining({
        code: 'LAST_SUCCESS_OBJECT_SIZE_MISMATCH',
        severity: 'critical',
      }),
    ]);
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('23 respaldo activo ausente en OPERATIONAL mantiene LAST_SUCCESS_OBJECT_MISSING CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      expectBackups: 'true',
      heartbeat: { body: heartbeatBody(NOW_AFTER_T35_ELIGIBILITY, true) },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.mode).toBe('OPERATIONAL');
    expect(result.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'LAST_SUCCESS_OBJECT_MISSING', severity: 'critical' }),
      ]),
    );
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('24 manifiesto activo sin objeto conserva MANIFEST_OBJECT_MISSING CRITICAL en STANDBY', () => {
    const manifestKey = 'state/manifests/b0000000-0000-4000-8000-000000000009.json';
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      manifests: [{ key: manifestKey, body: legacyManifest() }],
      objects: [
        { key: manifestKey, size: 800 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MANIFEST_OBJECT_MISSING', severity: 'critical' }),
      ]),
    );
  });

  it('25 RPO incumplido en OPERATIONAL conserva BACKUP_FRESHNESS/RPO_GAP CRITICAL', () => {
    const healthy = JSON.parse(
      readFileSync(new URL('../scripts/fixtures/t37-monitor-status.json', import.meta.url), 'utf8'),
    ) as MonitorSnapshot;
    const snapshot = structuredClone(healthy);
    (snapshot.manifests![0]!.body as Record<string, unknown>).capturedAt =
      '2026-12-13T11:00:00.000Z';
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.rpoEvaluation).toBe('EVALUATED');
    expect(result.findings.map((item) => item.code)).toEqual(expect.arrayContaining(['RPO_GAP']));
  });

  it('26 heartbeat obsoleto conserva WORKER_HEARTBEAT_STALE y severidad CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY);
    (snapshot.heartbeat!.body as Record<string, unknown>).updatedAt = '2026-12-17T08:40:00.000Z';
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'WORKER_HEARTBEAT_STALE', severity: 'critical' }),
      ]),
    );
  });

  it('27 transicion STANDBY -> OPERATIONAL desactiva la clasificacion historica', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      expectBackups: 'true',
      heartbeat: { body: heartbeatBody(NOW_AFTER_T35_ELIGIBILITY, true) },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.mode).toBe('OPERATIONAL');
    expect(result.rpoEvaluation).toBe('EVALUATED');
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
    expect(result.metrics.lastSuccessState).toBe('MISSING');
    expect(result.metrics.recoverableBackupKey).toBeNull();
  });

  it('28 coexistencia WARNING historico + CRITICAL real mantiene CRITICAL', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY);
    (snapshot.heartbeat!.body as Record<string, unknown>).backlog = {
      pending: 0,
      failed: 6,
      oldestDue: null,
      processing: 0,
      expiredLeases: 0,
    };
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED', 'BACKLOG_FAILED']),
    );
    expect(monitorExitCode(result)).toBe(1);
  });

  it('29 coexistencia WARNING historico + UNKNOWN real mantiene UNKNOWN', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      downloadChecks: [
        {
          key: 'postgres/daily/otro-objeto-activo.dump.age',
          errorCode: 'R2_TIMEOUT',
        },
      ],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED', 'OBJECT_READ_FAILED']),
    );
    expect(monitorExitCode(result)).toBe(1);
  });

  it('scheduler ausente o no booleano no confirma STANDBY para clasificar', () => {
    const missingScheduler = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY);
    delete (missingScheduler.heartbeat!.body as Record<string, unknown>).scheduler;
    const missingResult = evaluateMonitorSnapshot(missingScheduler);
    expect(missingResult.status).toBe('CRITICAL');
    expect(missingResult.findings.map((item) => item.code)).toContain(
      'LAST_SUCCESS_OBJECT_MISSING',
    );
    expect(missingResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );

    const invalidScheduler = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY);
    const heartbeat = invalidScheduler.heartbeat!.body as Record<string, unknown>;
    heartbeat.scheduler = {
      enabled: false,
      scheduleEnabled: 'false',
    };
    const invalidResult = evaluateMonitorSnapshot(invalidScheduler);
    expect(invalidResult.status).toBe('CRITICAL');
    expect(invalidResult.findings.map((item) => item.code)).toContain(
      'LAST_SUCCESS_OBJECT_MISSING',
    );
    expect(invalidResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('ausencia observada antes del vencimiento no se clasifica aunque se evalue despues', () => {
    const snapshot = t35Snapshot('2026-12-17T06:50:00.000Z', {
      inventory: {
        complete: true,
        collectedAt: '2026-12-17T06:47:00.000Z',
        durationMs: 0,
      },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('metricas invalidas o futuras impiden clasificar la ausencia historica', () => {
    const negative = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      usage: { ...usage(NOW_AFTER_T35_ELIGIBILITY), bucketBytesNow: -1 },
    });
    const negativeResult = evaluateMonitorSnapshot(negative);
    expect(negativeResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
    expect(negativeResult.findings.map((item) => item.code)).toContain(
      'LAST_SUCCESS_OBJECT_MISSING',
    );

    const future = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      usage: { ...usage(NOW_AFTER_T35_ELIGIBILITY), measuredAt: '2026-12-17T09:30:00.000Z' },
    });
    const futureResult = evaluateMonitorSnapshot(future);
    expect(futureResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
    expect(futureResult.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');

    const overflow = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      usage: {
        provider: 'graphql',
        bucketBytesNow: Number.MAX_SAFE_INTEGER,
        accountRawBytes: Number.MAX_SAFE_INTEGER,
        safetyMarginPct: 20,
        measuredAt: NOW_AFTER_T35_ELIGIBILITY,
      },
    });
    const overflowResult = evaluateMonitorSnapshot(overflow);
    expect(overflowResult.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
    expect(overflowResult.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['LAST_SUCCESS_OBJECT_MISSING', 'STORAGE_METRICS_INVALID']),
    );
  });

  it('inventario con recoleccion demasiado prolongada no se considera reciente', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      inventory: {
        complete: true,
        collectedAt: NOW_AFTER_T35_ELIGIBILITY,
        durationMs: 5 * 60_000 + 1,
      },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('multiobjeto con segundo ausente nunca se contabiliza como recuperable', () => {
    const secondKey =
      'postgres/daily/2026-12-15T06-49-07-435Z-b0000000-0000-4000-8000-000000000009.dump.age';
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      lastSuccess: {
        body: {
          ...T35_LAST_SUCCESS_BODY,
          objects: [
            { key: T35_KEY, sizeBytes: 125688, sha256: T35_SHA },
            { key: secondKey, sizeBytes: 1000, sha256: 'a'.repeat(64) },
          ],
        },
      },
      objects: [
        { key: T35_KEY, size: 125688 },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      downloadChecks: [{ key: T35_KEY, sha256Ok: true, ageHeaderOk: true }],
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.metrics.lastSuccessState).toBe('MISSING');
    expect(result.metrics.recoverableBackupKey).toBeNull();
  });

  it('30 escenario sintetico equivalente al incidente T35 no emite error redundante de descarga', () => {
    const now = '2026-12-17T20:04:34.000Z';
    const snapshot = t35Snapshot(now);
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('WARNING');
    expect(result.mode).toBe('STANDBY');
    expect(result.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
    expect(result.findings.map((item) => item.code)).toEqual([
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    ]);
    expect(result.findings.map((item) => item.code)).not.toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain('OBJECT_READ_FAILED');
    expect(result.findings.map((item) => item.code)).not.toContain('LAST_SUCCESS_INVALID');
    expect(result.metrics.objects).toBe(2);
    expect(result.metrics.publishedManifests).toBe(0);
    expect(result.metrics.lastSuccessState).toBe('HISTORICAL_EXPIRATION_EXPECTED');
    expect(result.metrics.recoverableBackupKey).toBeNull();
    expect(result.metrics.removalCauseConfirmed).toBe(false);
  });

  it('errores de metricas impiden clasificar la ausencia historica', () => {
    const snapshot = t35Snapshot(NOW_AFTER_T35_ELIGIBILITY, {
      usage: {
        provider: 'graphql',
        errorCode: 'R2_METRICS_STALE',
        measuredAt: NOW_AFTER_T35_ELIGIBILITY,
      },
    });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['LAST_SUCCESS_OBJECT_MISSING', 'STORAGE_METRICS_ERROR']),
    );
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('la politica aprobada coincide con la retencion documentada de T34/T35', () => {
    expect(APPROVED_T37_RETENTION_POLICY).toEqual({
      version: 1,
      rules: {
        daily: { lockDays: 7, lifecycleDays: 8 },
        intraday: { lockDays: 1, lifecycleDays: 2 },
        weekly: { lockDays: 28, lifecycleDays: 35 },
        monthly: { lockDays: 90, lifecycleDays: 120 },
      },
    });
  });
});

describe('T37-C5-CORR-6B colector R2 y errores', () => {
  const baseEnv = {
    T37_MONITOR_LIVE_ENABLED: 'true',
    T37_MONITOR_EXPECT_BACKUPS: 'false',
    R2_BUCKET: 'coffees-pos-qa-backups',
    R2_ENDPOINT: 'https://example.invalid',
    R2_READONLY_ACCESS_KEY_ID: 'synthetic-access',
    R2_READONLY_SECRET_ACCESS_KEY: 'synthetic-secret',
    CLOUDFLARE_ACCOUNT_ID: 'synthetic-account',
    CLOUDFLARE_R2_METRICS_API_TOKEN: 'synthetic-metrics',
  };

  function stateObjects(now: string, lastSuccess = T35_LAST_SUCCESS_BODY) {
    return {
      'state/last-success.json': Buffer.from(JSON.stringify(lastSuccess)),
      'state/worker-status.json': Buffer.from(JSON.stringify(heartbeatBody(now))),
    };
  }

  function collectorDeps(
    objects: Array<{ key: string; size: number }>,
    files: Record<string, Buffer>,
    failures: Record<string, Error> = {},
  ) {
    const getCalls: string[] = [];
    const client: Pick<R2Client, 'listObjects' | 'getObject'> = {
      async listObjects() {
        return objects;
      },
      async getObject(key: string) {
        getCalls.push(key);
        const failure = failures[key];
        if (failure) throw failure;
        const file = files[key];
        if (!file) throw new Error('R2_OBJECT_NOT_FOUND');
        return file;
      },
    };
    const fetchUsage = async () => ({
      bytes: 1154,
      rawBytes: 961,
      measuredAt: NOW_AFTER_T35_ELIGIBILITY,
      provider: 'graphql' as const,
      hasBucketBreakdown: true,
      ownBucketRawBytes: 961,
      otherBucketsRawBytes: 0,
      safetyMarginPct: 20,
    });
    return { client, fetchUsage, getCalls, monotonicNow: () => 0 };
  }

  it('colector evita GET de la clave ausente y clasifica el incidente T35 sin OBJECT_READ_FAILED', async () => {
    const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
    const files = stateObjects(NOW_AFTER_T35_ELIGIBILITY);
    const deps = collectorDeps(
      [
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      files,
    );
    const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, deps);
    expect(deps.getCalls).toEqual(
      expect.arrayContaining(['state/last-success.json', 'state/worker-status.json']),
    );
    expect(deps.getCalls).toHaveLength(2);
    expect(deps.getCalls).not.toContain(T35_KEY);
    expect(snapshot.inventory).toEqual({
      complete: true,
      collectedAt: NOW_AFTER_T35_ELIGIBILITY,
      durationMs: 0,
    });
    expect(snapshot.retentionPolicy).toEqual(APPROVED_T37_RETENTION_POLICY);
    expect(snapshot.downloadChecks).toEqual([]);
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('WARNING');
    expect(result.findings.map((item) => item.code)).toEqual([
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    ]);
    expect(result.metrics.recoverableBackupKey).toBeNull();
  });

  it('colector mantiene OK y recuperabilidad cuando el objeto historico esta presente y valido', async () => {
    const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
    const body = Buffer.from('age-encryption.org/v1\nsynthetic-historical-ciphertext');
    const sha = createHash('sha256').update(body).digest('hex');
    const lastSuccess = {
      ...T35_LAST_SUCCESS_BODY,
      objects: [{ key: T35_KEY, sizeBytes: body.length, sha256: sha }],
      sizeBytes: body.length,
    };
    const files = { ...stateObjects(NOW_AFTER_T35_ELIGIBILITY, lastSuccess), [T35_KEY]: body };
    const deps = collectorDeps(
      [
        { key: T35_KEY, size: body.length },
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      files,
    );
    const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, deps);
    expect(deps.getCalls).toContain(T35_KEY);
    expect(snapshot.downloadChecks).toEqual([
      expect.objectContaining({ key: T35_KEY, sha256Ok: true, ageHeaderOk: true }),
    ]);
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('OK');
    expect(result.metrics.lastSuccessState).toBe('RECOVERABLE');
    expect(result.metrics.recoverableBackupKey).toBe(T35_KEY);
  });

  it.each([
    ['R2_ACCESS_DENIED'],
    ['R2_OBJECT_NOT_FOUND'],
    ['R2_RATE_LIMITED'],
    ['R2_PROVIDER_UNAVAILABLE'],
    ['R2_TIMEOUT'],
    ['R2_NETWORK_ERROR'],
    ['R2_OPERATION_FAILED'],
  ])(
    'colector conserva error de descarga %s como OBJECT_READ_FAILED UNKNOWN',
    async (errorCode) => {
      const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
      const files = stateObjects(NOW_AFTER_T35_ELIGIBILITY);
      const deps = collectorDeps(
        [
          { key: T35_KEY, size: 125688 },
          { key: 'state/last-success.json', size: 283 },
          { key: 'state/worker-status.json', size: 678 },
        ],
        files,
        { [T35_KEY]: new Error(errorCode) },
      );
      const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, deps);
      expect(deps.getCalls).toContain(T35_KEY);
      expect(snapshot.downloadChecks).toEqual([{ key: T35_KEY, errorCode }]);
      const result = evaluateMonitorSnapshot(snapshot);
      expect(result.status).toBe('UNKNOWN');
      expect(result.findings).toEqual([
        expect.objectContaining({
          code: 'OBJECT_READ_FAILED',
          severity: 'unknown',
          observed: errorCode,
        }),
      ]);
      expect(result.metrics.recoverableBackupKey).toBeNull();
    },
  );

  it('colector mantiene UNKNOWN ante inventario incompleto o inaccesible', async () => {
    const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
    const client: Pick<R2Client, 'listObjects' | 'getObject'> = {
      async listObjects() {
        throw new Error('R2_LISTING_INCOMPLETE');
      },
      async getObject() {
        throw new Error('should-not-be-called');
      },
    };
    const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, { client });
    expect(snapshot.r2ReadError).toBe('R2_LISTING_INCOMPLETE');
    expect(snapshot.inventory).toBeUndefined();
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings).toEqual([
      expect.objectContaining({ code: 'R2_INACCESSIBLE', observed: 'R2_LISTING_INCOMPLETE' }),
    ]);
  });

  it('reloj monotono que retrocede invalida la duracion y no clasifica historico', async () => {
    const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
    const files = stateObjects(NOW_AFTER_T35_ELIGIBILITY);
    const deps = collectorDeps(
      [
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      files,
    );
    const values = [1_000_000, 900_000, 900_000];
    deps.monotonicNow = () => values.shift() ?? 900_000;
    const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, deps);
    expect(snapshot.inventory?.durationMs).toBe(-1);
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toContain('LAST_SUCCESS_OBJECT_MISSING');
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('colector registra error de metricas sin clasificar la ausencia historica', async () => {
    const now = new Date(NOW_AFTER_T35_ELIGIBILITY);
    const files = stateObjects(NOW_AFTER_T35_ELIGIBILITY);
    const deps = collectorDeps(
      [
        { key: 'state/last-success.json', size: 283 },
        { key: 'state/worker-status.json', size: 678 },
      ],
      files,
    );
    deps.fetchUsage = async () => {
      throw new Error('R2_METRICS_STALE');
    };
    const snapshot = await collectLiveMonitorSnapshot(baseEnv, now, deps);
    expect(snapshot.usage).toMatchObject({ errorCode: 'R2_METRICS_STALE' });
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining(['LAST_SUCCESS_OBJECT_MISSING', 'STORAGE_METRICS_ERROR']),
    );
    expect(result.findings.map((item) => item.code)).not.toContain(
      'HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED',
    );
  });

  it('Healthchecks conserva contrato: WARNING historico completa evaluación con exit 0 y start/success', async () => {
    const evaluationResult = evaluateMonitorSnapshot(t35Snapshot(NOW_AFTER_T35_ELIGIBILITY));
    const signals: string[] = [];
    const logs: string[] = [];
    const code = await runLiveMonitor({
      env: { HEALTHCHECKS_PING_URL: 'https://hc-ping.com/11111111-2222-3333-4444-555555555555' },
      collect: async () => t35Snapshot(NOW_AFTER_T35_ELIGIBILITY),
      evaluate: () => evaluationResult,
      signal: async (signal) => {
        signals.push(signal);
        return { ok: true, code: 'HEALTHCHECKS_OK', attempts: 1, status: 200 };
      },
      log: (line) => logs.push(line),
    });
    expect(signals).toEqual(['start', 'success']);
    expect(code).toBe(0);
    expect(logs.join('\n')).toContain('MONITOR_STATUS=WARNING');
    expect(logs.join('\n')).toContain('MONITOR_MODE=STANDBY');
    expect(logs.join('\n')).toContain('HISTORICAL_LAST_SUCCESS_EXPIRATION_EXPECTED');
    expect(logs.join('\n')).not.toContain('hc-ping.com');
  });

  it('clasifica fallos de AWS CLI sin convertir genericos en expiracion', async () => {
    expect(classifyAwsCliFailure('An error occurred (AccessDenied) ...')).toBe('R2_ACCESS_DENIED');
    expect(classifyAwsCliFailure('An error occurred (NoSuchKey) ...')).toBe('R2_OBJECT_NOT_FOUND');
    expect(classifyAwsCliFailure('An error occurred (TooManyRequests) ...')).toBe(
      'R2_RATE_LIMITED',
    );
    expect(classifyAwsCliFailure('An error occurred (ServiceUnavailable) ...')).toBe(
      'R2_PROVIDER_UNAVAILABLE',
    );
    expect(classifyAwsCliFailure('unknown failure')).toBe('R2_OPERATION_FAILED');

    for (const [stderr, expected] of [
      ['An error occurred (AccessDenied)', 'R2_ACCESS_DENIED'],
      ['An error occurred (NoSuchKey)', 'R2_OBJECT_NOT_FOUND'],
      ['An error occurred (TooManyRequests)', 'R2_RATE_LIMITED'],
      ['An error occurred (InternalError)', 'R2_PROVIDER_UNAVAILABLE'],
      ['generic', 'R2_OPERATION_FAILED'],
    ] as const) {
      const client = new AwsCliR2Client({
        bucket: 'coffees-pos-qa-backups',
        endpoint: 'https://example.invalid',
        accessKeyId: 'synthetic',
        secretAccessKey: 'synthetic',
        execute: async () => ({ stdout: Buffer.alloc(0), stderr: Buffer.from(stderr), code: 1 }),
      });
      await expect(client.getObject('postgres/intraday/test.dump.age')).rejects.toThrow(expected);
    }
  });

  it('clasifica timeout/red del proceso R2 como errores distintos', async () => {
    const timeoutClient = new AwsCliR2Client({
      bucket: 'b',
      endpoint: 'https://example.invalid',
      accessKeyId: 'a',
      secretAccessKey: 's',
      execute: async () => {
        throw new Error('R2_TIMEOUT');
      },
    });
    await expect(timeoutClient.getObject('k')).rejects.toThrow('R2_TIMEOUT');
    const networkClient = new AwsCliR2Client({
      bucket: 'b',
      endpoint: 'https://example.invalid',
      accessKeyId: 'a',
      secretAccessKey: 's',
      execute: async () => {
        throw new Error('R2_NETWORK_ERROR');
      },
    });
    await expect(networkClient.getObject('k')).rejects.toThrow('R2_NETWORK_ERROR');
  });
});
