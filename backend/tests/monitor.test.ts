import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  collectLiveMonitorSnapshot,
  evaluateMonitorSnapshot,
  resolveExpectBackupsExpectation,
  runFixtureMonitor,
  sanitizedMonitorLine,
  type MonitorSnapshot,
} from '../scripts/monitor.js';

const healthy = JSON.parse(
  readFileSync(new URL('../scripts/fixtures/t37-monitor-status.json', import.meta.url), 'utf8'),
) as MonitorSnapshot;

function clone(): MonitorSnapshot {
  return structuredClone(healthy);
}

function codes(snapshot: MonitorSnapshot): string[] {
  return evaluateMonitorSnapshot(snapshot).findings.map((finding) => finding.code);
}

function setScheduler(snapshot: MonitorSnapshot, scheduler: Record<string, unknown>): void {
  const body = snapshot.heartbeat!.body as Record<string, unknown>;
  body.scheduler = scheduler;
}

function standbyBase(now: string): MonitorSnapshot {
  const snapshot = clone();
  snapshot.now = now;
  snapshot.expectBackups = false;
  const updatedAt = new Date(new Date(now).getTime() - 60_000).toISOString();
  const body = snapshot.heartbeat!.body as Record<string, unknown>;
  body.updatedAt = updatedAt;
  setScheduler(snapshot, {
    enabled: false,
    scheduleEnabled: false,
    windowStartAt: null,
    windowEndAt: null,
    cadenceHours: 12,
    lastSlot: null,
    lastTrigger: null,
    lastCapturedAt: null,
  });
  snapshot.lastSuccess = {
    body: {
      updatedAt,
      capturedAt: updatedAt,
      objects: [],
    },
  };
  snapshot.manifests = [];
  snapshot.objects = [];
  snapshot.usage = {
    provider: 'graphql',
    bucketBytesNow: 0,
    ownBucketGraphQLBytes: 0,
    otherBucketsRawBytes: 0,
    safetyMarginPct: 20,
    measuredAt: now,
  };
  snapshot.downloadChecks = [];
  return snapshot;
}

describe('T37-C evaluador de monitor externo', () => {
  it('fixture sana produce OK sin hallazgos', async () => {
    const evaluation = await runFixtureMonitor(
      new URL('../scripts/fixtures/t37-monitor-status.json', import.meta.url).pathname.replace(
        /^\/([A-Za-z]:)/,
        '$1',
      ),
    );
    expect(evaluation.status).toBe('OK');
    expect(evaluation.findings).toEqual([]);
    expect(evaluation.metrics).toMatchObject({
      expectedSlots: 4,
      omittedSlots: [],
      publishedManifests: 3,
    });
    expect(evaluation.metrics.lastBackupAgeHours).toBeCloseTo(12.16, 1);
  });

  it('diferencia R2 inaccesible (UNKNOWN) de heartbeat ausente o vencido', () => {
    const inaccessible = clone();
    inaccessible.r2ReadError = 'R2_OPERATION_FAILED';
    const result = evaluateMonitorSnapshot(inaccessible);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings.map((item) => item.code)).toEqual(['R2_INACCESSIBLE']);

    const staleWarning = clone();
    staleWarning.heartbeat!.body = {
      ...(staleWarning.heartbeat!.body as Record<string, unknown>),
      updatedAt: '2026-12-15T11:59:00.000Z',
    };
    expect(evaluateMonitorSnapshot(staleWarning).status).toBe('WARNING');
    expect(codes(staleWarning)).toContain('WORKER_HEARTBEAT_STALE');

    const staleCritical = clone();
    staleCritical.heartbeat!.body = {
      ...(staleCritical.heartbeat!.body as Record<string, unknown>),
      updatedAt: '2026-12-15T11:53:00.000Z',
    };
    expect(evaluateMonitorSnapshot(staleCritical).status).toBe('CRITICAL');

    const missing = clone();
    missing.heartbeat = { body: null, readError: 'not_found' };
    expect(evaluateMonitorSnapshot(missing).status).toBe('CRITICAL');
    expect(codes(missing)).toContain('WORKER_STATUS_MISSING');

    const readFailed = clone();
    readFailed.heartbeat = { body: null, readError: 'R2_OPERATION_FAILED' };
    expect(evaluateMonitorSnapshot(readFailed).status).toBe('UNKNOWN');
    expect(codes(readFailed)).toContain('WORKER_STATUS_READ_FAILED');
  });

  it('detecta slots aun dentro de gracia (warning) y omitidos (critical)', () => {
    const missingOne = clone();
    missingOne.manifests = missingOne.manifests!.slice(0, 2);
    const critical = evaluateMonitorSnapshot(missingOne);
    expect(critical.status).toBe('CRITICAL');
    expect(critical.findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'SLOT_OMITTED' })]),
    );
    expect(critical.metrics.omittedSlots).toEqual(['2026-12-15T00:00:00.000Z']);

    const withinGrace = clone();
    withinGrace.now = '2026-12-15T00:20:00.000Z';
    withinGrace.heartbeat!.body = {
      ...(withinGrace.heartbeat!.body as Record<string, unknown>),
      updatedAt: '2026-12-15T00:18:00.000Z',
    };
    withinGrace.manifests = withinGrace.manifests!.slice(0, 2);
    const warning = evaluateMonitorSnapshot(withinGrace);
    expect(warning.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SLOT_MISSING', severity: 'warning' }),
      ]),
    );
  });

  it('detecta manifiestos no publicados, objetos faltantes y posibles huerfanos sin confundir historicos', () => {
    const failed = clone();
    (failed.manifests![0]!.body as Record<string, unknown>).status = 'state_publish_failed';
    expect(evaluateMonitorSnapshot(failed).findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MANIFEST_STATE_PUBLISH_FAILED', severity: 'critical' }),
      ]),
    );

    const missingObject = clone();
    missingObject.objects = missingObject.objects!.filter(
      (object) =>
        object.key !==
          'postgres/daily/2026-12-15T00-00-20-000Z-b0000000-0000-4000-8000-000000000003.dump.age' &&
        object.key !== 'state/manifests/b0000000-0000-4000-8000-000000000003.json',
    );
    const missingResult = evaluateMonitorSnapshot(missingObject);
    expect(missingResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MANIFEST_OBJECT_MISSING', severity: 'critical' }),
        expect.objectContaining({ code: 'LAST_SUCCESS_OBJECT_MISSING', severity: 'critical' }),
      ]),
    );

    const orphan = clone();
    orphan.objects!.push({ key: 'postgres/daily/huerfano.dump.age', size: 10 });
    const orphanResult = evaluateMonitorSnapshot(orphan);
    expect(orphanResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'UNREFERENCED_BACKUP_OBJECT', severity: 'warning' }),
      ]),
    );
    expect(orphanResult.findings.some((item) => String(item.observed).includes('2026-12-14'))).toBe(
      false,
    );
  });

  it('verifica last-success, frescura/RPO capturado, job y errores de publicacion', () => {
    const old = clone();
    old.lastSuccess!.body = {
      ...(old.lastSuccess!.body as Record<string, unknown>),
      capturedAt: '2026-12-14T11:00:00.000Z',
    };
    old.manifests = old.manifests!.slice(0, 1);
    old.heartbeat!.body = {
      ...(old.heartbeat!.body as Record<string, unknown>),
      scheduler: {
        ...((old.heartbeat!.body as Record<string, unknown>).scheduler as Record<string, unknown>),
        scheduleEnabled: false,
      },
    };
    expect(codes(old)).toContain('BACKUP_FRESHNESS');
    expect(evaluateMonitorSnapshot(old).findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ severity: 'critical' })]),
    );

    const jobMismatch = clone();
    jobMismatch.jobStatusByReference = {
      'scheduled:2026-12-15T00:00:00.000Z': 'FAILED',
    };
    expect(codes(jobMismatch)).toContain('LAST_SUCCESS_JOB_NOT_SUCCEEDED');

    const lastReadFailed = clone();
    lastReadFailed.lastSuccess = { body: null, readError: 'R2_OPERATION_FAILED' };
    expect(evaluateMonitorSnapshot(lastReadFailed).status).toBe('UNKNOWN');
    expect(codes(lastReadFailed)).toContain('LAST_SUCCESS_READ_FAILED');
  });

  it('aplica umbrales 5/7/8 GB y fallos GraphQL como unknown', () => {
    for (const [bytes, expectedStatus, expectedCode] of [
      [5_000_000_000, 'WARNING', 'STORAGE_WARNING'],
      [7_000_000_000, 'CRITICAL', 'STORAGE_CRITICAL'],
      [8_000_000_000, 'CRITICAL', 'STORAGE_BLOCKED'],
    ] as const) {
      const snapshot = clone();
      snapshot.usage = {
        provider: 'graphql',
        bucketBytesNow: 0,
        ownBucketGraphQLBytes: 0,
        otherBucketsRawBytes: bytes,
        safetyMarginPct: 0,
        measuredAt: snapshot.now,
      };
      const result = evaluateMonitorSnapshot(snapshot);
      expect(result.status).toBe(expectedStatus);
      expect(result.findings.map((item) => item.code)).toContain(expectedCode);
    }
    const graphql = clone();
    graphql.usage = {
      provider: 'graphql',
      errorCode: 'R2_METRICS_STALE',
      measuredAt: graphql.now,
    };
    const result = evaluateMonitorSnapshot(graphql);
    expect(result.status).toBe('UNKNOWN');
    expect(result.findings.map((item) => item.code)).toContain('STORAGE_METRICS_ERROR');
  });

  it('verifica SHA-256/cabecera age y backlog/leases/backup fallido', () => {
    const badHash = clone();
    badHash.downloadChecks![0]!.sha256Ok = false;
    expect(evaluateMonitorSnapshot(badHash).status).toBe('CRITICAL');
    expect(codes(badHash)).toContain('OBJECT_SHA_MISMATCH');

    const badAge = clone();
    badAge.downloadChecks![0]!.ageHeaderOk = false;
    expect(codes(badAge)).toContain('OBJECT_AGE_HEADER_INVALID');

    const downloadError = clone();
    downloadError.downloadChecks = [
      {
        key: 'postgres/daily/x.dump.age',
        errorCode: 'R2_OPERATION_FAILED',
      },
    ];
    expect(evaluateMonitorSnapshot(downloadError).status).toBe('UNKNOWN');

    const backlog = clone();
    (backlog.heartbeat!.body as Record<string, unknown>).backlog = {
      pending: 2,
      failed: 6,
      oldestDue: '2026-12-15T12:00:00.000Z',
      processing: 1,
      expiredLeases: 1,
    };
    (backlog.heartbeat!.body as Record<string, unknown>).lastBackup = {
      event: 'backup_failed',
      code: 'R2_METRICS_STALE',
    };
    const result = evaluateMonitorSnapshot(backlog);
    expect(result.status).toBe('CRITICAL');
    expect(result.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        'BACKLOG_FAILED',
        'BACKLOG_OLDEST',
        'BACKLOG_EXPIRED_LEASES',
        'BACKUP_LAST_FAILED',
      ]),
    );
  });

  it('STANDBY con respaldo histórico T35: OK, edad informativa y RPO no evaluado', () => {
    const snapshot = standbyBase('2026-12-16T12:00:00.000Z');
    snapshot.lastSuccess!.body = {
      updatedAt: '2026-12-15T06:49:15.062Z',
      objects: [],
    };
    const result = evaluateMonitorSnapshot(snapshot);
    expect(result.status).toBe('OK');
    expect(result.mode).toBe('STANDBY');
    expect(result.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
    expect(result.findings).toEqual([]);
    expect(result.metrics.lastBackupAgeHours).toBeCloseTo(29.18, 1);
    expect(result.metrics.rpoMaxGapHours).toBeNull();
    expect(result.metrics.expectedSlots).toBe(0);
    expect(result.metrics.omittedSlots).toEqual([]);
  });

  it('STANDBY sin capturedAt y con respaldo antiguo no emite falsos positivos', () => {
    const sinCapturedAt = standbyBase('2026-12-16T12:00:00.000Z');
    sinCapturedAt.lastSuccess!.body = {
      updatedAt: '2026-12-16T10:00:00.000Z',
      objects: [],
    };
    const missingResult = evaluateMonitorSnapshot(sinCapturedAt);
    expect(missingResult.status).toBe('OK');
    expect(missingResult.findings).toEqual([]);
    expect(missingResult.metrics.lastBackupAgeHours).toBeCloseTo(2, 1);

    const old = standbyBase('2026-12-16T12:00:00.000Z');
    old.lastSuccess!.body = {
      updatedAt: '2026-12-13T00:00:00.000Z',
      capturedAt: '2026-12-13T00:00:00.000Z',
      objects: [],
    };
    const oldResult = evaluateMonitorSnapshot(old);
    expect(oldResult.status).toBe('OK');
    expect(oldResult.findings).toEqual([]);
    expect(oldResult.metrics.lastBackupAgeHours).toBeCloseTo(84, 1);
    expect(oldResult.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
  });

  it('STANDBY conserva incidencias reales: heartbeat, corrupción y almacenamiento crítico', () => {
    const stale = standbyBase('2026-12-16T12:00:00.000Z');
    (stale.heartbeat!.body as Record<string, unknown>).updatedAt = '2026-12-16T11:40:00.000Z';
    const staleResult = evaluateMonitorSnapshot(stale);
    expect(staleResult.status).toBe('CRITICAL');
    expect(staleResult.mode).toBe('STANDBY');
    expect(staleResult.findings.map((item) => item.code)).toContain('WORKER_HEARTBEAT_STALE');

    const corrupted = clone();
    corrupted.expectBackups = false;
    setScheduler(corrupted, {
      enabled: false,
      scheduleEnabled: false,
      windowStartAt: null,
      windowEndAt: null,
      cadenceHours: 12,
    });
    corrupted.downloadChecks![0]!.sha256Ok = false;
    const corruptedResult = evaluateMonitorSnapshot(corrupted);
    expect(corruptedResult.status).toBe('CRITICAL');
    expect(corruptedResult.mode).toBe('STANDBY');
    expect(corruptedResult.findings.map((item) => item.code)).toContain('OBJECT_SHA_MISMATCH');

    const storage = clone();
    storage.expectBackups = false;
    setScheduler(storage, {
      enabled: false,
      scheduleEnabled: false,
      windowStartAt: null,
      windowEndAt: null,
      cadenceHours: 12,
    });
    storage.usage = {
      provider: 'graphql',
      bucketBytesNow: 0,
      ownBucketGraphQLBytes: 0,
      otherBucketsRawBytes: 7_000_000_000,
      safetyMarginPct: 0,
      measuredAt: storage.now,
    };
    const storageResult = evaluateMonitorSnapshot(storage);
    expect(storageResult.status).toBe('CRITICAL');
    expect(storageResult.mode).toBe('STANDBY');
    expect(storageResult.findings.map((item) => item.code)).toContain('STORAGE_CRITICAL');

    const backlog = standbyBase('2026-12-16T12:00:00.000Z');
    (backlog.heartbeat!.body as Record<string, unknown>).backlog = {
      pending: 2,
      failed: 6,
      oldestDue: '2026-12-16T11:00:00.000Z',
      processing: 1,
      expiredLeases: 2,
    };
    (backlog.heartbeat!.body as Record<string, unknown>).lastBackup = {
      event: 'backup_failed',
      code: 'BACKUP_TLS_CONFIG_INVALID',
    };
    const backlogResult = evaluateMonitorSnapshot(backlog);
    expect(backlogResult.status).toBe('CRITICAL');
    expect(backlogResult.mode).toBe('STANDBY');
    expect(backlogResult.findings.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        'BACKLOG_FAILED',
        'BACKLOG_OLDEST',
        'BACKLOG_EXPIRED_LEASES',
        'BACKUP_LAST_FAILED',
      ]),
    );
  });

  it('resuelve T37_MONITOR_EXPECT_BACKUPS: ausente/false, true e inválido', () => {
    expect(resolveExpectBackupsExpectation(undefined)).toBe(false);
    expect(resolveExpectBackupsExpectation('')).toBe(false);
    expect(resolveExpectBackupsExpectation(' false ')).toBe(false);
    expect(resolveExpectBackupsExpectation('TRUE')).toBe(true);
    expect(resolveExpectBackupsExpectation('yes')).toBe('invalid');
  });

  it('detecta discrepancias de scheduler frente a la expectativa', () => {
    const enabledUnexpected = clone();
    enabledUnexpected.expectBackups = false;
    const enabledResult = evaluateMonitorSnapshot(enabledUnexpected);
    expect(enabledResult.status).toBe('CRITICAL');
    expect(enabledResult.mode).toBe('OPERATIONAL');
    expect(enabledResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SCHEDULER_UNEXPECTEDLY_ENABLED', severity: 'critical' }),
      ]),
    );

    const disabledExpected = clone();
    disabledExpected.expectBackups = true;
    setScheduler(disabledExpected, {
      enabled: false,
      scheduleEnabled: false,
      windowStartAt: null,
      windowEndAt: null,
      cadenceHours: 12,
    });
    const disabledResult = evaluateMonitorSnapshot(disabledExpected);
    expect(disabledResult.status).toBe('CRITICAL');
    expect(disabledResult.mode).toBe('OPERATIONAL');
    expect(disabledResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SCHEDULER_DISABLED_UNEXPECTED', severity: 'critical' }),
      ]),
    );
  });

  it('ventana activa detecta RPO excedido y slots omitidos', () => {
    const rpo = clone();
    (rpo.manifests![0]!.body as Record<string, unknown>).capturedAt = '2026-12-13T11:00:00.000Z';
    const rpoResult = evaluateMonitorSnapshot(rpo);
    expect(rpoResult.status).toBe('CRITICAL');
    expect(rpoResult.rpoEvaluation).toBe('EVALUATED');
    expect(rpoResult.findings).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'RPO_GAP', severity: 'critical' })]),
    );

    const slots = clone();
    slots.manifests = slots.manifests!.slice(0, 2);
    const slotsResult = evaluateMonitorSnapshot(slots);
    expect(slotsResult.status).toBe('CRITICAL');
    expect(slotsResult.metrics.omittedSlots).toEqual(['2026-12-15T00:00:00.000Z']);
    expect(slotsResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'SLOT_OMITTED', severity: 'critical' }),
      ]),
    );
  });

  it('transiciones controladas de inicio pre-ventana y cierre post-ventana', () => {
    const preWindow = standbyBase('2026-12-14T12:00:00.000Z');
    preWindow.expectBackups = true;
    setScheduler(preWindow, {
      enabled: true,
      scheduleEnabled: true,
      windowStartAt: '2026-12-15T00:00:00.000Z',
      windowEndAt: '2026-12-21T00:00:00.000Z',
      cadenceHours: 12,
    });
    preWindow.lastSuccess!.body = {
      updatedAt: '2026-12-13T00:00:00.000Z',
      objects: [],
    };
    const preResult = evaluateMonitorSnapshot(preWindow);
    expect(preResult.status).toBe('OK');
    expect(preResult.mode).toBe('OPERATIONAL');
    expect(preResult.rpoEvaluation).toBe('NOT_EVALUATED_PRE_WINDOW');
    expect(preResult.findings).toEqual([]);
    expect(preResult.metrics.expectedSlots).toBe(0);

    const postWindow = standbyBase('2026-12-18T00:00:00.000Z');
    postWindow.expectBackups = true;
    setScheduler(postWindow, {
      enabled: true,
      scheduleEnabled: true,
      windowStartAt: '2026-12-15T23:00:00.000Z',
      windowEndAt: '2026-12-16T00:00:00.000Z',
      cadenceHours: 12,
    });
    postWindow.lastSuccess!.body = {
      updatedAt: '2026-12-15T23:30:00.000Z',
      capturedAt: '2026-12-15T23:30:00.000Z',
      objects: [],
    };
    const postResult = evaluateMonitorSnapshot(postWindow);
    expect(postResult.status).toBe('OK');
    expect(postResult.rpoEvaluation).toBe('EVALUATED');
    expect(postResult.findings).toEqual([]);
    expect(postResult.metrics.lastBackupAgeHours).toBeCloseTo(0.5, 2);
    expect(postResult.metrics.expectedSlots).toBe(0);

    const closedStandby = standbyBase('2026-12-18T00:00:00.000Z');
    closedStandby.lastSuccess!.body = {
      updatedAt: '2026-12-15T23:30:00.000Z',
      capturedAt: '2026-12-15T23:30:00.000Z',
      objects: [],
    };
    const closedResult = evaluateMonitorSnapshot(closedStandby);
    expect(closedResult.status).toBe('OK');
    expect(closedResult.mode).toBe('STANDBY');
    expect(closedResult.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');
    expect(closedResult.findings).toEqual([]);
  });

  it('expectativa ausente equivale a false e inválida falla en modo estricto UNKNOWN', () => {
    const absent = standbyBase('2026-12-16T12:00:00.000Z');
    delete absent.expectBackups;
    const absentResult = evaluateMonitorSnapshot(absent);
    expect(absentResult.status).toBe('OK');
    expect(absentResult.mode).toBe('STANDBY');
    expect(absentResult.rpoEvaluation).toBe('NOT_EVALUATED_STANDBY');

    const invalid = standbyBase('2026-12-16T12:00:00.000Z');
    invalid.expectBackups = 'yes';
    invalid.lastSuccess!.body = {
      updatedAt: '2026-12-13T00:00:00.000Z',
      objects: [],
    };
    const invalidResult = evaluateMonitorSnapshot(invalid);
    expect(invalidResult.status).toBe('UNKNOWN');
    expect(invalidResult.mode).toBe('OPERATIONAL');
    expect(invalidResult.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'MONITOR_EXPECT_BACKUPS_INVALID',
          severity: 'unknown',
        }),
        expect.objectContaining({ code: 'SCHEDULER_DISABLED_UNEXPECTED', severity: 'critical' }),
        expect.objectContaining({ code: 'BACKUP_FRESHNESS', severity: 'critical' }),
      ]),
    );
  });

  it('linea saneada no expone secretos/URLs/PII', () => {
    const line = sanitizedMonitorLine({
      severity: 'critical',
      code: 'OBJECT_SHA_MISMATCH',
      message: 'SHA-256 descargado no coincide.',
      observed: 'abc',
    });
    expect(line).toContain('::error::CRITICAL OBJECT_SHA_MISMATCH');
    expect(line).not.toMatch(/token|secret|@|postgresql:/i);
  });

  it('modo live permanece deshabilitado por defecto y no requiere credenciales', async () => {
    await expect(collectLiveMonitorSnapshot({})).rejects.toThrow('MONITOR_LIVE_DISABLED');
    await expect(collectLiveMonitorSnapshot({ T37_MONITOR_LIVE_ENABLED: 'true' })).rejects.toThrow(
      'MONITOR_LIVE_CONFIG_INVALID',
    );
  });
});
