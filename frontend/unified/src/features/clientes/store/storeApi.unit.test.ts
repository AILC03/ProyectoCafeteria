import { describe, expect, it } from 'vitest';
import {
  parseStoreStatus,
  storeStatusMessage,
  UnverifiableStoreStatusError,
} from './storeApi';

const open = {
  data: {
    state: 'OPEN',
    acceptingOrders: true,
    warningMinutes: 30,
    closesAt: '22:00',
    nextOpen: null,
    timeZone: 'America/Tijuana',
  },
};

describe('estado público del horario', () => {
  it('valida el contrato y produce mensajes útiles', () => {
    expect(parseStoreStatus(open)).toMatchObject({ state: 'OPEN', acceptingOrders: true });
    expect(storeStatusMessage(parseStoreStatus(open))).toBe('');
    expect(storeStatusMessage(parseStoreStatus({
      data: { ...open.data, state: 'CLOSING_SOON' },
    }))).toContain('cierra a las 22:00');
    expect(storeStatusMessage(parseStoreStatus({
      data: {
        ...open.data,
        state: 'CLOSED',
        acceptingOrders: false,
        closesAt: null,
        nextOpen: { dayOffset: 1, dayOfWeek: 5, opensAt: '08:00' },
      },
    }))).toContain('Abrimos mañana a las 08:00');
    expect(storeStatusMessage(parseStoreStatus({
      data: { ...open.data, state: 'PAUSED', acceptingOrders: false, closesAt: null },
    }))).toContain('pausó');
  });

  it('rechaza estados imposibles o campos extra', () => {
    for (const value of [
      { data: { ...open.data, state: 'OPEN', acceptingOrders: false } },
      { data: { ...open.data, state: 'PAUSED', acceptingOrders: true } },
      { data: { ...open.data, warningMinutes: 15 } },
      { data: { ...open.data, timeZone: 'UTC' } },
      { data: { ...open.data, extra: true } },
      { data: { ...open.data, closesAt: '25:00' } },
    ])
      expect(() => parseStoreStatus(value)).toThrow(UnverifiableStoreStatusError);
  });
});
