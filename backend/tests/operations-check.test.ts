/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  evaluateOperations,
  sanitizedLine,
  type OperationsFixture,
} from '../scripts/operations-check.js';

const healthy: OperationsFixture = {
  apiReadyFailures: 0,
  workerHeartbeatAgeMinutes: 3,
  backlogOldestDueSeconds: 12,
  failedJobs: 0,
  backupLastSuccessAgeHours: 6,
  backupLastRunFailed: false,
  dbStoragePct: 40,
  dbConnectionsPct: 30,
  r2StoragePct: 20,
  workerRequestsPct: 15,
  actionsCreditPct: 25,
  railwayCreditPct: 20,
};

function workflow(): { text: string; value: any } {
  const text = readFileSync(
    new URL('../../.github/workflows/operations-check.yml', import.meta.url),
    'utf8',
  );
  return { text, value: parse(text) };
}

describe('ops-check de operaciones', () => {
  it('no alerta un estado saludable', () => {
    expect(evaluateOperations(healthy)).toEqual([]);
  });

  it('alerta worker, backlog y jobs con warning/crítico', () => {
    expect(evaluateOperations({ ...healthy, workerHeartbeatAgeMinutes: 11 })[0]).toMatchObject({
      code: 'WORKER_HEARTBEAT',
      severity: 'warning',
    });
    expect(evaluateOperations({ ...healthy, workerHeartbeatAgeMinutes: 16 })[0]).toMatchObject({
      severity: 'critical',
    });
    expect(evaluateOperations({ ...healthy, backlogOldestDueSeconds: 61 })[0]).toMatchObject({
      code: 'BACKLOG_OLDEST',
      severity: 'warning',
    });
    expect(evaluateOperations({ ...healthy, failedJobs: 6 })[0]).toMatchObject({
      code: 'FAILED_JOBS',
      severity: 'critical',
    });
  });

  it('alerta frescura 20/24 h y último backup fallido', () => {
    expect(evaluateOperations({ ...healthy, backupLastSuccessAgeHours: 20 })[0]).toMatchObject({
      code: 'BACKUP_FRESHNESS',
      severity: 'warning',
    });
    expect(evaluateOperations({ ...healthy, backupLastSuccessAgeHours: 24 })[0]).toMatchObject({
      severity: 'critical',
    });
    expect(evaluateOperations({ ...healthy, backupLastRunFailed: true })[0]).toMatchObject({
      code: 'BACKUP_LAST_RUN',
      severity: 'critical',
    });
  });

  it('alerta readiness, almacenamiento, cuotas y crédito', () => {
    expect(evaluateOperations({ ...healthy, apiReadyFailures: 3 })[0]).toMatchObject({
      code: 'API_READINESS',
      severity: 'critical',
    });
    for (const [key, code, warning, critical] of [
      ['dbStoragePct', 'DB_STORAGE', 70, 85],
      ['dbConnectionsPct', 'DB_CONNECTIONS', 80, 95],
      ['r2StoragePct', 'R2_STORAGE', 70, 85],
      ['workerRequestsPct', 'WORKER_REQUESTS', 70, 85],
      ['actionsCreditPct', 'ACTIONS_CREDIT', 70, 85],
      ['railwayCreditPct', 'RAILWAY_CREDIT', 70, 85],
    ] as const) {
      expect(evaluateOperations({ ...healthy, [key]: warning })).toEqual(
        expect.arrayContaining([expect.objectContaining({ code, severity: 'warning' })]),
      );
      expect(evaluateOperations({ ...healthy, [key]: critical })).toEqual(
        expect.arrayContaining([expect.objectContaining({ code, severity: 'critical' })]),
      );
    }
  });

  it('genera líneas saneadas sin PII ni secretos', () => {
    const alerts = evaluateOperations({ ...healthy, failedJobs: 8 });
    const line = sanitizedLine(alerts[0]!);
    expect(line).toContain('::error::');
    expect(line).toContain('FAILED_JOBS');
    expect(line).not.toContain('@');
    expect(line).not.toMatch(/token|password|recipient|cookie/i);
  });

  it('workflow apagado por defecto, horario y sin secretos/PII', () => {
    const { text, value } = workflow();
    expect(value.on.schedule).toEqual([{ cron: '0 * * * *' }]);
    expect(value.on.workflow_dispatch).toBeDefined();
    expect(value.permissions).toEqual({ contents: 'read' });
    expect(value.jobs.check.if).toBe("vars.OPS_MONITORING_ENABLED == 'true'");
    expect(text).not.toContain('secrets.');
    expect(text).not.toContain('upload-artifact');
    expect(text).toContain('OPS_FIXTURE_PATH');
    expect(text).toContain('npm run ops:check');
  });
});
