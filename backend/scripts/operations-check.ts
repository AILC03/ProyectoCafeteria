export type OperationsFixture = {
  apiReadyFailures?: number;
  workerHeartbeatAgeMinutes?: number;
  backlogOldestDueSeconds?: number;
  failedJobs?: number;
  backupLastSuccessAgeHours?: number;
  backupLastRunFailed?: boolean;
  dbStoragePct?: number;
  dbConnectionsPct?: number;
  r2StoragePct?: number;
  workerRequestsPct?: number;
  actionsCreditPct?: number;
  railwayCreditPct?: number;
};

export type Alert = {
  severity: 'warning' | 'critical';
  code: string;
  service: string;
  observed: number | boolean;
  threshold: number | boolean;
  message: string;
};

type Rule = {
  code: string;
  service: string;
  value: (fixture: OperationsFixture) => number | boolean | undefined;
  warning?: number | boolean;
  critical: number | boolean;
  message: string;
};

const rules: Rule[] = [
  {
    code: 'API_READINESS',
    service: 'api',
    value: (fixture) => fixture.apiReadyFailures,
    warning: 2,
    critical: 3,
    message: 'Fallos consecutivos de readiness.',
  },
  {
    code: 'WORKER_HEARTBEAT',
    service: 'worker',
    value: (fixture) => fixture.workerHeartbeatAgeMinutes,
    warning: 10,
    critical: 15,
    message: 'Minutos sin heartbeat del worker.',
  },
  {
    code: 'BACKLOG_OLDEST',
    service: 'worker',
    value: (fixture) => fixture.backlogOldestDueSeconds,
    warning: 60,
    critical: 300,
    message: 'Segundos de antigüedad del trabajo pendiente más viejo.',
  },
  {
    code: 'FAILED_JOBS',
    service: 'worker',
    value: (fixture) => fixture.failedJobs,
    warning: 1,
    critical: 5,
    message: 'Jobs/outbox en FAILED.',
  },
  {
    code: 'BACKUP_FRESHNESS',
    service: 'backup',
    value: (fixture) => fixture.backupLastSuccessAgeHours,
    warning: 20,
    critical: 24,
    message: 'Horas desde el último backup verificado.',
  },
  {
    code: 'BACKUP_LAST_RUN',
    service: 'backup',
    value: (fixture) => fixture.backupLastRunFailed,
    critical: true,
    message: 'El último intento de backup falló; last-success no avanzó.',
  },
  {
    code: 'DB_STORAGE',
    service: 'postgres',
    value: (fixture) => fixture.dbStoragePct,
    warning: 70,
    critical: 85,
    message: 'Porcentaje de almacenamiento PostgreSQL.',
  },
  {
    code: 'DB_CONNECTIONS',
    service: 'postgres',
    value: (fixture) => fixture.dbConnectionsPct,
    warning: 80,
    critical: 95,
    message: 'Porcentaje de conexiones PostgreSQL.',
  },
  {
    code: 'R2_STORAGE',
    service: 'r2',
    value: (fixture) => fixture.r2StoragePct,
    warning: 70,
    critical: 85,
    message: 'Porcentaje de almacenamiento R2.',
  },
  {
    code: 'WORKER_REQUESTS',
    service: 'cloudflare-worker',
    value: (fixture) => fixture.workerRequestsPct,
    warning: 70,
    critical: 85,
    message: 'Porcentaje de la cuota diaria del Worker.',
  },
  {
    code: 'ACTIONS_CREDIT',
    service: 'github-actions',
    value: (fixture) => fixture.actionsCreditPct,
    warning: 70,
    critical: 85,
    message: 'Porcentaje del crédito de GitHub Actions.',
  },
  {
    code: 'RAILWAY_CREDIT',
    service: 'railway',
    value: (fixture) => fixture.railwayCreditPct,
    warning: 70,
    critical: 85,
    message: 'Porcentaje del crédito de Railway.',
  },
];

function reached(value: number | boolean, threshold: number | boolean): boolean {
  if (typeof threshold === 'boolean') return value === threshold;
  if (typeof value === 'boolean') return false;
  return value >= threshold;
}

export function evaluateOperations(fixture: OperationsFixture): Alert[] {
  const alerts: Alert[] = [];
  for (const rule of rules) {
    const value = rule.value(fixture);
    if (value === undefined) continue;
    const critical = reached(value, rule.critical);
    const warning = rule.warning === undefined ? false : reached(value, rule.warning);
    if (!critical && !warning) continue;
    alerts.push({
      severity: critical ? 'critical' : 'warning',
      code: rule.code,
      service: rule.service,
      observed: value,
      threshold: critical ? rule.critical : rule.warning!,
      message: rule.message,
    });
  }
  return alerts;
}

export function sanitizedLine(alert: Alert): string {
  const level = alert.severity === 'critical' ? 'error' : 'warning';
  return `::${level}::${alert.service} ${alert.code} observed=${String(alert.observed)} threshold=${String(
    alert.threshold,
  )} ${alert.message}`;
}

if (process.argv[1] && process.argv[1].endsWith('operations-check.ts')) {
  const path = process.env.OPS_FIXTURE_PATH;
  if (!path) {
    console.error('::error::Falta OPS_FIXTURE_PATH; no se consultaron servicios.');
    process.exitCode = 1;
  } else {
    try {
      const { readFileSync } = await import('node:fs');
      const fixture = JSON.parse(readFileSync(path, 'utf8')) as OperationsFixture;
      const alerts = evaluateOperations(fixture);
      for (const alert of alerts) console.log(sanitizedLine(alert));
      if (alerts.some((alert) => alert.severity === 'critical')) process.exitCode = 1;
    } catch {
      console.error('::error::Fixture de operaciones inválido; no se muestran valores.');
      process.exitCode = 1;
    }
  }
}
