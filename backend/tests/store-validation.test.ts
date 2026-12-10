import { describe, expect, it } from 'vitest';
import { storeHoursInput, storePauseInput } from '../src/modules/store/store.validation.js';

const days = () =>
  Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: true,
    opensAt: '08:00',
    closesAt: '22:00',
  }));

describe('store validation', () => {
  it('acepta exactamente siete días con horas válidas y 24:00', () => {
    expect(storeHoursInput.safeParse({ days: days() }).success).toBe(true);
    const allDay = days().map((day) => ({ ...day, opensAt: '00:00', closesAt: '24:00' }));
    expect(storeHoursInput.safeParse({ days: allDay }).success).toBe(true);
  });

  it('rechaza días faltantes o repetidos, horas inválidas e iguales', () => {
    for (const value of [
      { days: [] },
      { days: days().slice(0, 6) },
      { days: [...days().slice(1), { ...days()[0], dayOfWeek: 1 }] },
      { days: [{ ...days()[0], opensAt: '8:00' }, ...days().slice(1)] },
      { days: [{ ...days()[0], closesAt: '24:30' }, ...days().slice(1)] },
      { days: [{ ...days()[0], opensAt: '10:00', closesAt: '10:00' }, ...days().slice(1)] },
      { days: [{ ...days()[0], extra: true }, ...days().slice(1)] },
    ])
      expect(storeHoursInput.safeParse(value).success).toBe(false);
  });

  it('la pausa exige un booleano y motivo opcional acotado', () => {
    expect(storePauseInput.safeParse({ paused: true }).success).toBe(true);
    expect(storePauseInput.safeParse({ paused: false, reason: 'Sin pedidos' }).success).toBe(true);
    expect(storePauseInput.safeParse({ paused: 'true' }).success).toBe(false);
    expect(storePauseInput.safeParse({ paused: true, reason: 'x'.repeat(501) }).success).toBe(
      false,
    );
  });
});
