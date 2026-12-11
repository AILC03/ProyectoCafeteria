import { z } from 'zod';

const ageCondition = z.object({
  type: z.literal('Age'),
  maxAgeSeconds: z.number().int().positive(),
});

export const retentionPolicySchema = z
  .object({
    version: z.literal(1),
    description: z.string().optional(),
    gfs: z
      .object({
        cadenceHours: z.number().int().positive(),
        daily: z.number().int().positive(),
        intraday: z.number().int().nonnegative(),
        weekly: z.number().int().positive(),
        monthly: z.number().int().positive(),
        maxObjects: z.number().int().positive(),
      })
      .strict(),
    prefixes: z
      .object({
        daily: z.string().min(1),
        intraday: z.string().min(1),
        weekly: z.string().min(1),
        monthly: z.string().min(1),
      })
      .strict(),
    bucketLock: z
      .object({
        rules: z
          .array(
            z
              .object({
                id: z.string().min(1),
                enabled: z.boolean(),
                prefix: z.string().min(1),
                condition: ageCondition,
              })
              .strict(),
          )
          .min(1),
      })
      .strict(),
    lifecycle: z
      .object({
        rules: z
          .array(
            z
              .object({
                ID: z.string().min(1),
                Status: z.enum(['Enabled', 'Disabled']),
                Filter: z.object({ Prefix: z.string().min(1) }).strict(),
                Expiration: z.object({ Days: z.number().int().positive() }).strict(),
              })
              .strict(),
          )
          .min(1),
      })
      .strict(),
    alerts: z
      .object({
        warningAgeHours: z.number().int().positive(),
        criticalAgeHours: z.number().int().positive(),
        retryWindowMinutes: z.number().int().positive(),
      })
      .strict(),
  })
  .strict();

export type RetentionPolicy = z.infer<typeof retentionPolicySchema>;
export type BackupRun = { at: Date; key: string };
export type RetentionSelection = {
  daily: BackupRun[];
  intraday: BackupRun[];
  weekly: BackupRun[];
  monthly: BackupRun[];
  total: number;
};

const DAY_SECONDS = 86400;

function secondsToDays(seconds: number): number {
  return Math.ceil(seconds / DAY_SECONDS);
}

export function parseRetentionPolicy(raw: unknown): RetentionPolicy {
  const policy = retentionPolicySchema.parse(raw);
  if (policy.gfs.cadenceHours !== 12)
    throw new Error('La política aprobada exige cadencia de 12 h.');
  const { daily, intraday, weekly, monthly, maxObjects } = policy.gfs;
  if (daily !== 7 || intraday !== 1 || weekly !== 4 || monthly !== 3)
    throw new Error('La política aprobada es 7 diarios + 1 intradía + 4 semanales + 3 mensuales.');
  if (maxObjects !== daily + intraday + weekly + monthly)
    throw new Error('maxObjects no coincide con la suma GFS.');
  if (policy.alerts.warningAgeHours >= policy.alerts.criticalAgeHours)
    throw new Error('La alerta preventiva debe ser anterior a la crítica.');
  if (policy.alerts.criticalAgeHours > 24)
    throw new Error('La alerta crítica no puede superar el RPO de 24 h.');

  const lockByPrefix = new Map(
    policy.bucketLock.rules
      .filter((rule) => rule.enabled)
      .map((rule) => [rule.prefix, rule.condition.maxAgeSeconds]),
  );
  const lifecycleByPrefix = new Map(
    policy.lifecycle.rules
      .filter((rule) => rule.Status === 'Enabled')
      .map((rule) => [rule.Filter.Prefix, rule.Expiration.Days]),
  );
  const knownPrefixes = new Set(Object.values(policy.prefixes));
  const enabledLocks = policy.bucketLock.rules.filter((rule) => rule.enabled);
  const enabledLifecycle = policy.lifecycle.rules.filter((rule) => rule.Status === 'Enabled');
  if (
    enabledLocks.length !== knownPrefixes.size ||
    lockByPrefix.size !== knownPrefixes.size ||
    enabledLocks.some((rule) => !knownPrefixes.has(rule.prefix))
  )
    throw new Error('Los locks deben cubrir exactamente una vez cada prefijo GFS.');
  if (
    enabledLifecycle.length !== knownPrefixes.size ||
    lifecycleByPrefix.size !== knownPrefixes.size ||
    enabledLifecycle.some((rule) => !knownPrefixes.has(rule.Filter.Prefix))
  )
    throw new Error('El lifecycle debe cubrir exactamente una vez cada prefijo GFS.');
  for (const [slot, prefix] of Object.entries(policy.prefixes) as Array<
    [keyof RetentionPolicy['prefixes'], string]
  >) {
    const lockSeconds = lockByPrefix.get(prefix);
    const expireDays = lifecycleByPrefix.get(prefix);
    if (!lockSeconds) throw new Error(`Falta lock para el prefijo ${slot}.`);
    if (!expireDays) throw new Error(`Falta lifecycle para el prefijo ${slot}.`);
    // El lifecycle nunca debe borrar antes de vencer el lock.
    if (expireDays < secondsToDays(lockSeconds))
      throw new Error(`Lifecycle de ${slot} precede al lock.`);
  }
  return policy;
}

export function simulateRuns(start: Date, end: Date, cadenceHours = 12): BackupRun[] {
  const runs: BackupRun[] = [];
  const step = cadenceHours * 3600000;
  for (let time = start.getTime(); time <= end.getTime(); time += step) {
    const at = new Date(time);
    runs.push({ at, key: `backup-${at.toISOString()}` });
  }
  return runs;
}

export function isoWeekKey(date: Date): string {
  const value = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = value.getUTCDay() || 7;
  value.setUTCDate(value.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((value.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${value.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function latestPerGroup(
  runs: BackupRun[],
  group: (date: Date) => string,
  limit: number,
): BackupRun[] {
  const latest = new Map<string, BackupRun>();
  for (const run of runs) {
    const key = group(run.at);
    const current = latest.get(key);
    if (
      !current ||
      run.at > current.at ||
      (run.at.getTime() === current.at.getTime() && run.key > current.key)
    )
      latest.set(key, run);
  }
  return [...latest.values()].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

export function selectRetention(
  runs: BackupRun[],
  now: Date,
  policy: Pick<RetentionPolicy, 'gfs'>,
): RetentionSelection {
  const eligible = runs
    .filter((run) => run.at.getTime() <= now.getTime())
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const daily = latestPerGroup(
    eligible,
    (date) => date.toISOString().slice(0, 10),
    policy.gfs.daily,
  );
  const weekly = latestPerGroup(eligible, isoWeekKey, policy.gfs.weekly);
  const monthly = latestPerGroup(
    eligible,
    (date) => date.toISOString().slice(0, 7),
    policy.gfs.monthly,
  );

  const latestDay = eligible[0]?.at.toISOString().slice(0, 10);
  const sameDay = eligible.filter((run) => run.at.toISOString().slice(0, 10) === latestDay);
  const dailyAt = daily[0]?.at.getTime() ?? 0;
  const intradayCandidate = sameDay.find((run) => run.at.getTime() < dailyAt);
  const intraday = intradayCandidate ? [intradayCandidate] : [];

  return {
    daily,
    intraday,
    weekly,
    monthly,
    total: daily.length + intraday.length + weekly.length + monthly.length,
  };
}

export type RetainedObject = { prefix: string; key: string; at: Date };

/**
 * Modela objetos reales por prefijo, no solo slots: agrega los ganadores de cada
 * categoria y elimina un objeto no seleccionado cuando su lock ya vencio. El
 * lifecycle queda como red de seguridad posterior (nunca antes del lock).
 */
export function simulateObjectRetention(
  runs: BackupRun[],
  now: Date,
  policy: RetentionPolicy,
): RetainedObject[] {
  const eligible = runs
    .filter((run) => run.at.getTime() <= now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const lockSeconds = new Map(
    policy.bucketLock.rules
      .filter((rule) => rule.enabled)
      .map((rule) => [rule.prefix, rule.condition.maxAgeSeconds]),
  );
  const objects = new Map<string, RetainedObject>();
  const categories = ['daily', 'intraday', 'weekly', 'monthly'] as const;
  const cadenceMs = policy.gfs.cadenceHours * 3600000;
  for (const run of eligible) {
    // El workflow promueve una copia por slot en la ejecución de las 12:00 UTC;
    // la ejecución de las 00:00 solo sirve como punto intradía.
    if (run.at.getUTCHours() !== 12) continue;
    const next = new Date(run.at.getTime() + cadenceMs);
    const currentWeek = isoWeekKey(run.at);
    const currentMonth = run.at.toISOString().slice(0, 7);
    const isWeeklySlot = currentWeek !== isoWeekKey(next);
    const isMonthlySlot = currentMonth !== next.toISOString().slice(0, 7);
    const window = eligible.filter((item) => item.at.getTime() <= run.at.getTime());
    const selection = selectRetention(window, run.at, policy);
    const weekly = latestPerGroup(
      window.filter((item) => isoWeekKey(item.at) !== currentWeek || isWeeklySlot),
      isoWeekKey,
      policy.gfs.weekly,
    );
    const monthly = latestPerGroup(
      window.filter((item) => item.at.toISOString().slice(0, 7) !== currentMonth || isMonthlySlot),
      (date) => date.toISOString().slice(0, 7),
      policy.gfs.monthly,
    );
    const selectedByCategory: Record<(typeof categories)[number], BackupRun[]> = {
      daily: selection.daily,
      intraday: selection.intraday,
      weekly,
      monthly,
    };
    for (const category of categories) {
      const prefix = policy.prefixes[category];
      const selected = selectedByCategory[category];
      const selectedKeys = new Set(selected.map((item) => `${prefix}${item.key}`));
      for (const item of selected) {
        objects.set(`${prefix}${item.key}`, { prefix, key: item.key, at: item.at });
      }
      const lockMs = (lockSeconds.get(prefix) ?? 0) * 1000;
      for (const [key, object] of objects) {
        if (object.prefix !== prefix || selectedKeys.has(key)) continue;
        if (run.at.getTime() - object.at.getTime() >= lockMs) objects.delete(key);
      }
    }
  }
  return [...objects.values()].sort((a, b) => b.at.getTime() - a.at.getTime());
}
