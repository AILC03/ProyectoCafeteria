/** Reglas puras del horario del establecimiento; no acceden a base de datos. */

export const STORE_TIME_ZONE = 'America/Tijuana';
export const STORE_WARNING_MINUTES = 30;

export type StoreOrderState = 'OPEN' | 'CLOSING_SOON' | 'CLOSED' | 'PAUSED';

export type StoreHourRow = {
  dayOfWeek: number;
  isOpen: boolean;
  opensAtMinute: number;
  closesAtMinute: number;
};

export type StoreNextOpen = {
  dayOffset: number;
  dayOfWeek: number;
  opensAt: string;
};

export type StoreStatus = {
  state: StoreOrderState;
  acceptingOrders: boolean;
  warningMinutes: number;
  closesAt: string | null;
  nextOpen: StoreNextOpen | null;
  timeZone: string;
};

export function formatStoreMinute(minute: number): string {
  if (minute === 1440) return '24:00';
  const normalized = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

/** Convierte `HH:mm` a minutos; `closesAt` también acepta `24:00`. */
export function parseStoreMinute(value: string, allowEndOfDay = false): number | null {
  const match = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(value);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  if (allowEndOfDay && value === '24:00') return 1440;
  return null;
}

function localClock(now: Date, timeZone: string): { dayOfWeek: number; minuteOfDay: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const year = value('year');
  const month = value('month');
  const day = value('day');
  const hour = value('hour');
  const minute = value('minute');
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { dayOfWeek, minuteOfDay: hour * 60 + minute };
}

/**
 * Evalúa el estado público. Una pausa administrativa cierra de inmediato y no
 * muestra aviso de cierre. Si no hay pausa, respeta el horario local de Tijuana,
 * incluyendo turnos que cruzan la medianoche.
 */
export function evaluateStoreStatus(input: {
  paused: boolean;
  hours: readonly StoreHourRow[];
  now: Date;
  timeZone?: string;
  warningMinutes?: number;
}): StoreStatus {
  const timeZone = input.timeZone ?? STORE_TIME_ZONE;
  const warningMinutes = input.warningMinutes ?? STORE_WARNING_MINUTES;
  const { dayOfWeek, minuteOfDay } = localClock(input.now, timeZone);
  const base: Omit<StoreStatus, 'state' | 'acceptingOrders' | 'closesAt' | 'nextOpen'> = {
    warningMinutes,
    timeZone,
  };

  if (input.paused) {
    return { ...base, state: 'PAUSED', acceptingOrders: false, closesAt: null, nextOpen: null };
  }

  const byDay = new Map(input.hours.map((hour) => [hour.dayOfWeek, hour]));
  const today = byDay.get(dayOfWeek);
  const yesterday = byDay.get((dayOfWeek + 6) % 7);
  let closingMinute: number | null = null;

  if (today?.isOpen) {
    if (today.closesAtMinute > today.opensAtMinute) {
      if (minuteOfDay >= today.opensAtMinute && minuteOfDay < today.closesAtMinute)
        closingMinute = today.closesAtMinute;
    } else if (minuteOfDay >= today.opensAtMinute) {
      // Turno que termina después de medianoche.
      closingMinute = today.closesAtMinute + 1440;
    }
  }
  if (
    closingMinute === null &&
    yesterday?.isOpen &&
    yesterday.closesAtMinute < yesterday.opensAtMinute &&
    minuteOfDay < yesterday.closesAtMinute
  ) {
    closingMinute = yesterday.closesAtMinute;
  }

  if (closingMinute !== null) {
    const soon = closingMinute - minuteOfDay <= warningMinutes;
    return {
      ...base,
      state: soon ? 'CLOSING_SOON' : 'OPEN',
      acceptingOrders: true,
      closesAt: formatStoreMinute(closingMinute),
      nextOpen: null,
    };
  }

  let nextOpen: StoreNextOpen | null = null;
  for (let offset = 0; offset <= 7; offset += 1) {
    const day = (dayOfWeek + offset) % 7;
    const candidate = byDay.get(day);
    if (!candidate?.isOpen) continue;
    if (offset === 0 && minuteOfDay >= candidate.opensAtMinute) continue;
    nextOpen = {
      dayOffset: offset,
      dayOfWeek: day,
      opensAt: formatStoreMinute(candidate.opensAtMinute),
    };
    break;
  }

  return {
    ...base,
    state: 'CLOSED',
    acceptingOrders: false,
    closesAt: null,
    nextOpen,
  };
}
