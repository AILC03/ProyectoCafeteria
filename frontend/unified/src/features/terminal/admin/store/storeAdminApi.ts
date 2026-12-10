import { apiFetch } from '../../../../shared/api/client';
import { parseTheme, type AppearanceTheme } from '../../../../shared/theme/theme';

export type AdminAppearance = { colors: AppearanceTheme; defaults: AppearanceTheme };

export type AdminStoreHour = {
  dayOfWeek: number;
  isOpen: boolean;
  opensAt: string;
  closesAt: string;
};

export type AdminStoreSettings = {
  isPaused: boolean;
  pausedAt: string | null;
  warningMinutes: 30;
  timeZone: 'America/Tijuana';
  hours: AdminStoreHour[];
};

export class UnverifiableStoreSettingsError extends Error {
  constructor() {
    super('La configuración del horario no se puede verificar.');
    this.name = 'UnverifiableStoreSettingsError';
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function keys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function clock(value: unknown): value is string {
  return typeof value === 'string' && /^(?:([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/.test(value);
}

function parseHour(value: unknown): AdminStoreHour {
  if (!record(value) || !keys(value, ['dayOfWeek', 'isOpen', 'opensAt', 'closesAt'])
    || !Number.isInteger(value.dayOfWeek) || Number(value.dayOfWeek) < 0 || Number(value.dayOfWeek) > 6
    || typeof value.isOpen !== 'boolean' || !clock(value.opensAt) || value.opensAt === '24:00'
    || !clock(value.closesAt)) throw new UnverifiableStoreSettingsError();
  return {
    dayOfWeek: Number(value.dayOfWeek),
    isOpen: value.isOpen,
    opensAt: value.opensAt,
    closesAt: value.closesAt,
  };
}

function parseSettings(value: unknown): AdminStoreSettings {
  if (!record(value) || !keys(value, ['data']) || !record(value.data)) throw new UnverifiableStoreSettingsError();
  const data = value.data;
  if (!keys(data, ['isPaused', 'pausedAt', 'warningMinutes', 'timeZone', 'hours'])
    || typeof data.isPaused !== 'boolean'
    || !(data.pausedAt === null || (typeof data.pausedAt === 'string' && !Number.isNaN(Date.parse(data.pausedAt))))
    || data.warningMinutes !== 30
    || data.timeZone !== 'America/Tijuana'
    || !Array.isArray(data.hours) || data.hours.length !== 7
    || new Set(data.hours.map((hour) => record(hour) ? hour.dayOfWeek : null)).size !== 7) {
    throw new UnverifiableStoreSettingsError();
  }
  return {
    isPaused: data.isPaused,
    pausedAt: data.pausedAt as string | null,
    warningMinutes: 30,
    timeZone: 'America/Tijuana',
    hours: data.hours.map(parseHour).sort((a, b) => a.dayOfWeek - b.dayOfWeek),
  };
}

export async function getAdminStore(signal?: AbortSignal): Promise<AdminStoreSettings> {
  return parseSettings(await apiFetch<unknown>('/admin/store', { signal }));
}

export async function putAdminStoreHours(hours: AdminStoreHour[]): Promise<void> {
  const result = await apiFetch<unknown>('/admin/store/hours', { method: 'PUT', body: { days: hours } });
  if (!record(result) || !keys(result, ['data']) || !record(result.data)
    || result.data.timeZone !== 'America/Tijuana' || !Array.isArray(result.data.hours)
    || result.data.hours.length !== 7) throw new UnverifiableStoreSettingsError();
  result.data.hours.forEach(parseHour);
}

export async function patchAdminStorePause(paused: boolean, reason?: string): Promise<void> {
  const result = await apiFetch<unknown>('/admin/store/pause', {
    method: 'PATCH',
    body: reason ? { paused, reason } : { paused },
  });
  if (!record(result) || !keys(result, ['data']) || !record(result.data)
    || typeof result.data.isPaused !== 'boolean'
    || !(result.data.pausedAt === null || typeof result.data.pausedAt === 'string')) {
    throw new UnverifiableStoreSettingsError();
  }
}

export function formatStoreAdminError(error: unknown): string {
  if (error instanceof UnverifiableStoreSettingsError) return error.message;
  return 'No fue posible consultar o guardar el horario. Inténtalo de nuevo.';
}

export async function getAdminAppearance(signal?: AbortSignal): Promise<AdminAppearance> {
  const result = await apiFetch<unknown>('/admin/store/appearance', { signal });
  if (!record(result) || !keys(result, ['data']) || !record(result.data)) {
    throw new UnverifiableStoreSettingsError();
  }
  return {
    colors: parseTheme(result.data.colors),
    defaults: parseTheme(result.data.defaults),
  };
}

export async function putAdminAppearance(theme: AppearanceTheme): Promise<AppearanceTheme> {
  const result = await apiFetch<unknown>('/admin/store/appearance', {
    method: 'PUT',
    body: theme,
  });
  return parseTheme(result);
}
