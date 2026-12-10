import { describe, expect, it } from 'vitest';
import {
  evaluateStoreStatus,
  formatStoreMinute,
  parseStoreMinute,
  type StoreHourRow,
} from '../src/modules/store/store.schedule.js';

function week(
  overrides: Partial<StoreHourRow> & { dayOfWeek?: number } = {},
  all: Partial<StoreHourRow> = {},
): StoreHourRow[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: true,
    opensAtMinute: 8 * 60,
    closesAtMinute: 22 * 60,
    ...all,
    ...(overrides.dayOfWeek === dayOfWeek ? overrides : {}),
  }));
}

const status = (hours: StoreHourRow[], now: string, paused = false) =>
  evaluateStoreStatus({ hours, paused, now: new Date(now) });

describe('store schedule: ventana y aviso de cierre', () => {
  it('abre dentro del horario y cierra a la hora configurada', () => {
    expect(status(week(), '2026-12-10T18:00:00Z')).toMatchObject({
      state: 'OPEN',
      acceptingOrders: true,
      closesAt: '22:00',
      nextOpen: null,
      timeZone: 'America/Tijuana',
    });
  });

  it('avisa 30 minutos antes y deja de aceptar al llegar el cierre', () => {
    expect(status(week(), '2026-12-11T05:45:00Z')).toMatchObject({
      state: 'CLOSING_SOON',
      acceptingOrders: true,
      closesAt: '22:00',
    });
    expect(status(week(), '2026-12-11T06:00:00Z')).toMatchObject({
      state: 'CLOSED',
      acceptingOrders: false,
      closesAt: null,
      nextOpen: { dayOffset: 1, dayOfWeek: 5, opensAt: '08:00' },
    });
  });

  it('una pausa administrativa bloquea de inmediato sin aviso de cierre', () => {
    expect(status(week(), '2026-12-10T18:00:00Z', true)).toEqual({
      state: 'PAUSED',
      acceptingOrders: false,
      warningMinutes: 30,
      closesAt: null,
      nextOpen: null,
      timeZone: 'America/Tijuana',
    });
  });

  it('respeta turnos que cruzan la medianoche', () => {
    const overnight = week({}, { opensAtMinute: 18 * 60, closesAtMinute: 2 * 60 });
    expect(status(overnight, '2026-12-11T05:00:00Z')).toMatchObject({
      state: 'OPEN',
      closesAt: '02:00',
    });
    expect(status(overnight, '2026-12-11T09:45:00Z')).toMatchObject({
      state: 'CLOSING_SOON',
      closesAt: '02:00',
    });
    expect(status(overnight, '2026-12-11T10:00:00Z')).toMatchObject({
      state: 'CLOSED',
      nextOpen: { dayOffset: 0, dayOfWeek: 5, opensAt: '18:00' },
    });
  });

  it('busca la siguiente apertura cuando el día está cerrado', () => {
    const hours = week({ dayOfWeek: 4, isOpen: false });
    expect(status(hours, '2026-12-10T18:00:00Z')).toMatchObject({
      state: 'CLOSED',
      nextOpen: { dayOffset: 1, dayOfWeek: 5, opensAt: '08:00' },
    });
  });

  it('interpreta 24:00 como fin del día y conserva el formato', () => {
    expect(parseStoreMinute('24:00', true)).toBe(1440);
    expect(parseStoreMinute('24:00')).toBeNull();
    expect(formatStoreMinute(1440)).toBe('24:00');
    expect(formatStoreMinute(120)).toBe('02:00');
  });
});
