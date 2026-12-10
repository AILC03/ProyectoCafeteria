import { apiFetch } from '../../../shared/api/client';

export type StoreOrderState = 'OPEN' | 'CLOSING_SOON' | 'CLOSED' | 'PAUSED';

export type StoreStatus = {
  state: StoreOrderState;
  acceptingOrders: boolean;
  warningMinutes: number;
  closesAt: string | null;
  nextOpen: { dayOffset: number; dayOfWeek: number; opensAt: string } | null;
  timeZone: string;
};

export class UnverifiableStoreStatusError extends Error {
  constructor() {
    super('El estado del establecimiento no se puede verificar.');
    this.name = 'UnverifiableStoreStatusError';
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

function parseNextOpen(value: unknown): StoreStatus['nextOpen'] {
  if (value === null) return null;
  if (!record(value) || !keys(value, ['dayOffset', 'dayOfWeek', 'opensAt'])
    || !Number.isInteger(value.dayOffset) || Number(value.dayOffset) < 0 || Number(value.dayOffset) > 7
    || !Number.isInteger(value.dayOfWeek) || Number(value.dayOfWeek) < 0 || Number(value.dayOfWeek) > 6
    || !clock(value.opensAt) || value.opensAt === '24:00') throw new UnverifiableStoreStatusError();
  return {
    dayOffset: Number(value.dayOffset),
    dayOfWeek: Number(value.dayOfWeek),
    opensAt: value.opensAt,
  };
}

export function parseStoreStatus(value: unknown): StoreStatus {
  if (!record(value) || !keys(value, ['data']) || !record(value.data)) throw new UnverifiableStoreStatusError();
  const data = value.data;
  if (!keys(data, ['state', 'acceptingOrders', 'warningMinutes', 'closesAt', 'nextOpen', 'timeZone'])
    || !['OPEN', 'CLOSING_SOON', 'CLOSED', 'PAUSED'].includes(String(data.state))
    || typeof data.acceptingOrders !== 'boolean'
    || data.warningMinutes !== 30
    || !(data.closesAt === null || clock(data.closesAt))
    || data.timeZone !== 'America/Tijuana') throw new UnverifiableStoreStatusError();
  const status: StoreStatus = {
    state: data.state as StoreOrderState,
    acceptingOrders: data.acceptingOrders,
    warningMinutes: 30,
    closesAt: data.closesAt,
    nextOpen: parseNextOpen(data.nextOpen),
    timeZone: 'America/Tijuana',
  };
  if (status.state === 'CLOSED' && status.acceptingOrders) throw new UnverifiableStoreStatusError();
  if ((status.state === 'OPEN' || status.state === 'CLOSING_SOON')
    && (!status.acceptingOrders || status.closesAt === null)) throw new UnverifiableStoreStatusError();
  if (status.state === 'CLOSED' && status.closesAt !== null) throw new UnverifiableStoreStatusError();
  if (status.state === 'PAUSED' && (status.acceptingOrders || status.closesAt !== null)) throw new UnverifiableStoreStatusError();
  return status;
}

export async function fetchStoreStatus(signal?: AbortSignal): Promise<StoreStatus> {
  return parseStoreStatus(await apiFetch<unknown>('/store/status', { signal }));
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function storeStatusMessage(status: StoreStatus): string {
  if (status.state === 'PAUSED') {
    return 'La cafetería pausó la recepción de pedidos por ahora. Inténtalo más tarde.';
  }
  if (status.state === 'CLOSED') {
    if (status.nextOpen === null) return 'La cafetería está cerrada. Vuelve más tarde.';
    const when = status.nextOpen.dayOffset === 0
      ? 'hoy'
      : status.nextOpen.dayOffset === 1
        ? 'mañana'
        : `el ${DAYS[status.nextOpen.dayOfWeek]}`;
    return `La cafetería está cerrada. Abrimos ${when} a las ${status.nextOpen.opensAt}.`;
  }
  if (status.state === 'CLOSING_SOON') {
    return `La cafetería cierra a las ${status.closesAt}. Aún puedes pedir y pagar en caja dentro del plazo de tu QR.`;
  }
  return '';
}
