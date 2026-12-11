import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  parseRetentionPolicy,
  selectRetention,
  simulateObjectRetention,
  simulateRuns,
  type BackupRun,
  type RetentionPolicy,
} from '../scripts/retention-policy.js';

function policyRaw(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(
      new URL('../../specs/PRODUCTION-READINESS-SPEC/r2-retention-policy.json', import.meta.url),
      'utf8',
    ),
  ) as Record<string, unknown>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function clonePolicy(): Record<string, any> {
  return JSON.parse(JSON.stringify(policyRaw()));
}

describe('política GFS R2 7/4/3', () => {
  it('parsea la política aprobada y mantiene 15 objetos', () => {
    const policy = parseRetentionPolicy(policyRaw());
    expect(policy.gfs).toMatchObject({
      cadenceHours: 12,
      daily: 7,
      intraday: 1,
      weekly: 4,
      monthly: 3,
      maxObjects: 15,
    });
    expect(policy.bucketLock.rules).toHaveLength(4);
    expect(policy.lifecycle.rules).toHaveLength(4);
  });

  it('rechaza un lifecycle que borraría antes del lock', () => {
    const policy = clonePolicy();
    policy.lifecycle.rules[0].Expiration.Days = 6;
    expect(() => parseRetentionPolicy(policy)).toThrow('Lifecycle de daily precede al lock');
  });

  it('rechaza conteos GFS distintos de 7/1/4/3 y alertas fuera de RPO', () => {
    const wrongCounts = clonePolicy();
    wrongCounts.gfs.daily = 8;
    expect(() => parseRetentionPolicy(wrongCounts)).toThrow('7 diarios');

    const badAlert = clonePolicy();
    badAlert.alerts.criticalAgeHours = 25;
    expect(() => parseRetentionPolicy(badAlert)).toThrow('24 h');

    const duplicate = clonePolicy();
    duplicate.bucketLock.rules.push({ ...duplicate.bucketLock.rules[0] });
    expect(() => parseRetentionPolicy(duplicate)).toThrow('exactamente una vez');

    const unknown = clonePolicy();
    unknown.lifecycle.rules[0].Filter.Prefix = 'postgres/otro/';
    expect(() => parseRetentionPolicy(unknown)).toThrow('exactamente una vez');
  });

  it('simula seis meses con límites de 28/30/31 días y conserva 7/4/3', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    );
    const selected = selectRetention(runs, new Date('2026-06-30T12:00:00.000Z'), policy);

    expect(selected.daily).toHaveLength(7);
    expect(selected.intraday).toHaveLength(1);
    expect(selected.weekly).toHaveLength(4);
    expect(selected.monthly).toHaveLength(3);
    expect(selected.total).toBe(15);
    expect(new Set(selected.monthly.map((run) => run.at.toISOString().slice(0, 7)))).toEqual(
      new Set(['2026-04', '2026-05', '2026-06']),
    );
  });

  it('no deriva por usar 90 días: un periodo largo sigue conservando 3 mensuales', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2025-01-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    );
    const selected = selectRetention(runs, new Date('2026-06-30T12:00:00.000Z'), policy);
    expect(selected.monthly).toHaveLength(3);
    expect(selected.daily).toHaveLength(7);
    expect(selected.total).toBe(15);
  });

  it('una ejecución perdida no rompe los conteos 7/4/3', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    ).filter((run) => run.at.toISOString() !== '2026-06-29T12:00:00.000Z');
    const selected = selectRetention(runs, new Date('2026-06-30T12:00:00.000Z'), policy);

    expect(selected.daily).toHaveLength(7);
    expect(selected.weekly).toHaveLength(4);
    expect(selected.monthly).toHaveLength(3);
    expect(selected.intraday.length).toBeLessThanOrEqual(1);
  });

  it('duplicados o reintentos del mismo slot no aumentan los conteos', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    );
    const duplicated = [...runs, ...runs.slice(-4).map((run) => ({ ...run }))];
    const selected = selectRetention(duplicated, new Date('2026-06-30T12:00:00.000Z'), policy);
    expect(selected.daily).toHaveLength(7);
    expect(selected.weekly).toHaveLength(4);
    expect(selected.monthly).toHaveLength(3);
  });

  it('selecciona siempre los slots más recientes por día, semana y mes', () => {
    const policy: Pick<RetentionPolicy, 'gfs'> = {
      gfs: { cadenceHours: 12, daily: 7, intraday: 1, weekly: 4, monthly: 3, maxObjects: 15 },
    };
    const runs: BackupRun[] = [
      { at: new Date('2026-01-31T00:00:00.000Z'), key: 'jan-old' },
      { at: new Date('2026-02-01T00:00:00.000Z'), key: 'feb-1' },
      { at: new Date('2026-02-28T12:00:00.000Z'), key: 'feb-last' },
      { at: new Date('2026-03-31T12:00:00.000Z'), key: 'mar-last' },
    ];
    const selected = selectRetention(runs, new Date('2026-03-31T12:00:00.000Z'), policy);
    expect(selected.monthly.map((run) => run.key)).toEqual(['mar-last', 'feb-last', 'jan-old']);
    expect(selected.daily.map((run) => run.key)).toContain('mar-last');
  });

  it('modela objetos reales y converge a 7/1/4/3 tras vencer los locks', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    );
    const objects = simulateObjectRetention(runs, new Date('2026-06-30T12:00:00.000Z'), policy);
    const count = (prefix: string) => objects.filter((object) => object.prefix === prefix).length;
    expect(count(policy.prefixes.daily)).toBe(7);
    expect(count(policy.prefixes.intraday)).toBe(1);
    expect(count(policy.prefixes.weekly)).toBe(4);
    expect(count(policy.prefixes.monthly)).toBe(3);
    expect(objects).toHaveLength(15);
  });

  it('el lock mensual puede mantener un pico de 16 objetos, sin pérdida', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const peakRuns = simulateRuns(
      new Date('2025-01-01T00:00:00.000Z'),
      new Date('2026-04-30T12:00:00.000Z'),
    );
    const peak = simulateObjectRetention(peakRuns, new Date('2026-04-30T12:00:00.000Z'), policy);
    expect(peak).toHaveLength(16);
    expect(peak.filter((object) => object.prefix === policy.prefixes.monthly)).toHaveLength(4);
  });

  it('recupera un slot mensual o semanal cuando se pierde la frontera', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const monthlyRuns = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-04-02T12:00:00.000Z'),
    ).filter((run) => run.at.toISOString() !== '2026-03-31T12:00:00.000Z');
    const monthly = simulateObjectRetention(
      monthlyRuns,
      new Date('2026-04-02T12:00:00.000Z'),
      policy,
    ).filter((object) => object.prefix === policy.prefixes.monthly);
    expect(monthly.map((object) => object.key)).toContain('backup-2026-03-31T00:00:00.000Z');

    const weeklyRuns = simulateRuns(
      new Date('2026-05-01T00:00:00.000Z'),
      new Date('2026-06-30T12:00:00.000Z'),
    ).filter((run) => run.at.toISOString() !== '2026-06-28T12:00:00.000Z');
    const weekly = simulateObjectRetention(
      weeklyRuns,
      new Date('2026-06-30T12:00:00.000Z'),
      policy,
    ).filter((object) => object.prefix === policy.prefixes.weekly);
    expect(weekly.map((object) => object.key)).toContain('backup-2026-06-28T00:00:00.000Z');
  });

  it('el lock retrasa el borrado del slot viejo pero no pierde el slot vigente', () => {
    const policy = parseRetentionPolicy(policyRaw());
    const runs = simulateRuns(
      new Date('2026-01-01T00:00:00.000Z'),
      new Date('2026-04-02T00:00:00.000Z'),
    );
    const objects = simulateObjectRetention(runs, new Date('2026-04-02T00:00:00.000Z'), policy);
    const monthly = objects.filter((object) => object.prefix === policy.prefixes.monthly);
    // Al inicio de abril, marzo sigue protegido por lock; los tres meses vigentes existen.
    expect(monthly.map((object) => object.key)).toContain('backup-2026-03-31T12:00:00.000Z');
    expect(monthly.length).toBeGreaterThanOrEqual(3);
  });
});
